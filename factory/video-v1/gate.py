#!/usr/bin/env python3
"""VIDEO FACTORY V1 pre-execution gate (R165).

One request in, one verdict out. It runs BEFORE any render and never renders, publishes or
approves anything. A READY verdict only says "every precondition holds"; a person or the
operator still decides to run it.

It is the 10-case GPT reference table from the R165 page (pure JS, not wired to anything),
rebuilt on the real code: the library router (library/motion-skills/route.py) decides what may
be lent, the skill's own approval reader (render.read_approval) decides whether an approval is
valid, and the skill's fixture list decides what counts as synthetic material.

Order (first failing check wins):
  HOLD_ID         job_id / task_id / attempt (int >= 1) missing
  HOLD_DUPLICATE  (job_id, task_id, attempt) already claimed by an earlier READY
  HOLD_EVIDENCE   no parent evidence (sha256 of the upstream result), or the given file does not
                  hash to it
  HOLD_SOURCE     the skill named (or picked) has an unverified licence / no use / no pinned commit
  HOLD_ROUTE      the skill is not lendable in this mode (status / licence use below the mode rule),
                  or the router finds no skill for the render stage
  HOLD_FIXTURE    production on fixture bytes or without rights_ref
  HOLD_APPROVAL   production without a valid human production approval for the current drafts
  READY_FOR_SYNTHETIC_QA        draft mode, all above clear
  READY_FOR_APPROVED_EXECUTION  production mode, all above clear

Duplicate claims use stdlib SQLite with UNIQUE(job_id, task_id, attempt) inside BEGIN IMMEDIATE,
so concurrent callers on one machine get exactly one READY. It is a local ledger, not a
distributed lock.

usage: gate.py REQUEST.json [--db CLAIMS.sqlite]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "library" / "motion-skills"))
sys.path.insert(0, str(ROOT / "skills" / "winter-padding-motion-card" / "scripts"))
import route  # noqa: E402
import render  # noqa: E402

DEFAULT_DB = Path(__file__).resolve().parent / "claims.sqlite"   # git-ignored local ledger
READY = ("READY_FOR_SYNTHETIC_QA", "READY_FOR_APPROVED_EXECUTION")


def _sha(path: Path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def _db(path: Path) -> sqlite3.Connection:
    con = sqlite3.connect(str(path), timeout=30, isolation_level=None)
    con.execute("CREATE TABLE IF NOT EXISTS claim (job_id TEXT, task_id TEXT, attempt INTEGER, "
                "verdict TEXT, request_sha256 TEXT, UNIQUE(job_id, task_id, attempt))")
    return con


def _card(cat: dict, key: str):
    return next((c for c in cat["cards"] if key in (c["id"], c["call_no"])), None)


def _source_problem(card: dict) -> str | None:
    lic = card["license"]
    if card["status"] == "HOLD_SOURCE" or lic["use"] in ("none", "unknown") \
            or lic["spdx"] == "UNKNOWN" or lic["verified_by"] == "UNKNOWN":
        return f"{card['id']}: licence not cleared ({lic['spdx']}, use={lic['use']})"
    if card["source"]["commit"] in ("", "UNKNOWN"):
        return f"{card['id']}: no pinned commit"
    return None


def decide(req: dict, cat: dict | None = None, db: Path = DEFAULT_DB) -> dict:
    cat = cat or route.load()
    mode = req.get("mode", "draft")
    key = (req.get("job_id"), req.get("task_id"), req.get("attempt"))
    out = {"job_id": key[0], "task_id": key[1], "attempt": key[2], "mode": mode,
           "executes": False, "note": "verdict only; READY does not run anything or approve anything"}

    def verdict(v, why, **kw):
        return {**out, "verdict": v, "reason": why, **kw}

    if not key[0] or not key[1] or not isinstance(key[2], int) or key[2] < 1 or mode not in route.MODES:
        return verdict("HOLD_ID", "job_id, task_id, attempt>=1 and a known mode are required")

    con = _db(db)
    try:
        if con.execute("SELECT 1 FROM claim WHERE job_id=? AND task_id=? AND attempt=?", key).fetchone():
            return verdict("HOLD_DUPLICATE", "this job/task/attempt was already cleared once; use a new attempt")

        parent = req.get("parent_result") or {}
        if not parent.get("sha256"):
            return verdict("HOLD_EVIDENCE", "parent_result.sha256 (upstream evidence) is missing")
        if parent.get("path") and _sha(Path(parent["path"])) != parent["sha256"]:
            return verdict("HOLD_EVIDENCE", "parent_result file does not match its sha256")

        if req.get("skill"):
            card = _card(cat, req["skill"])
            if card is None:
                return verdict("HOLD_ROUTE", f"no card {req['skill']}")
        else:
            r = route.route(req.get("text", ""), mode=mode, cat=cat)
            pick = next((p for p in r["plan"] if p["stage"] == "render" and p["call_no"]), None)
            if pick is None:
                return verdict("HOLD_ROUTE", f"router: no lendable render skill in {mode} ({r['next']})")
            card = _card(cat, pick["call_no"])
        why = _source_problem(card)
        if why:
            return verdict("HOLD_SOURCE", why, skill=card["id"])
        ok, why = route.eligible(card, mode)
        if not ok:
            return verdict("HOLD_ROUTE", f"{card['id']}: {why}", skill=card["id"])
        if card["evidence"].get("tests", "NONE") == "NONE":
            return verdict("HOLD_EVIDENCE", f"{card['id']}: no test evidence", skill=card["id"])

        if mode == "production":
            data = render.load_input(Path(req["input"]))
            if not data.get("rights_ref") or _sha(Path(data["product"]["photo_path"])) in render.FIXTURE_SHA256:
                return verdict("HOLD_FIXTURE", "production needs real material: rights_ref and non-fixture photo",
                               skill=card["id"])
            drafts = render.make_drafts(data, Path(req["out"]))
            if drafts["status"] != "WAIT_HUMAN_GATE":
                return verdict("HOLD_APPROVAL", f"drafts did not pass precheck: {drafts['checks']}", skill=card["id"])
            ok, _, _, why = render.read_approval(req.get("approval"), data, drafts["drafts"])
            if not ok:
                return verdict("HOLD_APPROVAL", why, skill=card["id"])
            if json.loads(Path(req["approval"]).read_text(encoding="utf-8")).get("approval_kind", "production") != "production":
                return verdict("HOLD_APPROVAL", "a test approval cannot clear production", skill=card["id"])

        v = READY[1] if mode == "production" else READY[0]
        rsha = hashlib.sha256(json.dumps(req, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
        con.execute("BEGIN IMMEDIATE")
        try:
            con.execute("INSERT INTO claim VALUES (?,?,?,?,?)", (*key, v, rsha))
            con.execute("COMMIT")
        except sqlite3.IntegrityError:
            con.execute("ROLLBACK")
            return verdict("HOLD_DUPLICATE", "claimed concurrently by another caller", skill=card["id"])
        return verdict(v, "all preconditions hold", skill=card["id"], request_sha256=rsha)
    finally:
        con.close()


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("request")
    ap.add_argument("--db", default=str(DEFAULT_DB))
    a = ap.parse_args(argv)
    res = decide(json.loads(Path(a.request).read_text(encoding="utf-8")), db=Path(a.db))
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0 if res["verdict"] in READY else 2


if __name__ == "__main__":
    sys.exit(main())
