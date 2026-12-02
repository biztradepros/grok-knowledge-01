"""R17 offline acceptance fixture for the atomic claim + usage reservation contract.
SQLite stands in for Postgres (same PRIMARY KEY / CHECK / ON CONFLICT semantics). No network, no AI.
Run: python3 -I claim_fixture.py
"""
import sqlite3, threading, tempfile, os

DDL = """
CREATE TABLE nex_job_claim (job_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL, star TEXT NOT NULL,
  route TEXT NOT NULL, request_sha256 TEXT NOT NULL, state TEXT NOT NULL);
CREATE TABLE nex_usage_budget (day TEXT NOT NULL, star TEXT NOT NULL, cap INTEGER NOT NULL,
  reserved INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day, star), CHECK (reserved <= cap));
"""

def claim(db, job_id, attempt_id, star="AI03-GPT", day="2026-12-02"):
    con = sqlite3.connect(db, timeout=30, isolation_level=None)
    try:
        con.execute("BEGIN IMMEDIATE")
        r = con.execute("UPDATE nex_usage_budget SET reserved=reserved+1 WHERE day=? AND star=? AND reserved<cap",
                        (day, star))
        if r.rowcount == 0:
            con.execute("ROLLBACK"); return "HOLD_QUOTA"
        r = con.execute("INSERT INTO nex_job_claim VALUES (?,?,?,?,?,'CLAIMED') ON CONFLICT(job_id) DO NOTHING",
                        (job_id, attempt_id, star, "activepieces", "sha"))
        if r.rowcount == 0:
            con.execute("ROLLBACK"); return "HOLD_DUPLICATE"
        con.execute("COMMIT"); return "CLAIMED"
    finally:
        con.close()

def run():
    results = {}
    with tempfile.TemporaryDirectory() as d:
        db = os.path.join(d, "t.db")
        con = sqlite3.connect(db); con.executescript(DDL)
        con.execute("INSERT INTO nex_usage_budget VALUES ('2026-12-02','AI03-GPT',3,0)"); con.commit(); con.close()

        # F1: 20 concurrent claims of the SAME job_id -> exactly 1 CLAIMED, budget used once
        out = []
        ts = [threading.Thread(target=lambda i=i: out.append(claim(db, "DF-R17-JOB-A", f"att{i}"))) for i in range(20)]
        [t.start() for t in ts]; [t.join() for t in ts]
        results["F1_concurrent_same_job"] = (out.count("CLAIMED") == 1 and out.count("HOLD_DUPLICATE") == 19, out.count("CLAIMED"))

        # F2: re-input of a finished job_id -> HOLD_DUPLICATE, no extra reservation
        results["F2_reinput_duplicate"] = (claim(db, "DF-R17-JOB-A", "late") == "HOLD_DUPLICATE", None)

        # F3: distinct jobs up to cap (3): 2 more succeed, 4th -> HOLD_QUOTA
        r = [claim(db, f"DF-R17-JOB-{x}", "a") for x in "BCD"]
        results["F3_quota_cap"] = (r == ["CLAIMED", "CLAIMED", "HOLD_QUOTA"], r)

        con = sqlite3.connect(db)
        reserved = con.execute("SELECT reserved FROM nex_usage_budget").fetchone()[0]
        claims = con.execute("SELECT COUNT(*) FROM nex_job_claim").fetchone()[0]
        results["F4_ledger_consistent"] = (reserved == claims == 3, {"reserved": reserved, "claims": claims})
    ok = all(v[0] for v in results.values())
    for k, v in results.items(): print(k, "PASS" if v[0] else "FAIL", v[1])
    print("STATE", "PASS" if ok else "FAIL")

if __name__ == "__main__":
    run()
