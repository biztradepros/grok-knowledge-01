#!/usr/bin/env python3
"""VIDEO FACTORY V1 — one command that re-proves the frozen V1 (synthetic only).

  python3 factory/video-v1/reproduce.py OUT_DIR [--workers 4]

1. tests: skill (render + recipes), library (router + intake gate), factory gate
2. library intake gate: route.py validate == no errors
3. recipe matrix: 3 recipes x A/B/C x short/long name, test approvals only (verify_matrix --recipes)
4. V0.3 regression: 2 representative renders must equal the R162 video hashes (no 18+2 re-production)
5. delivery: one synthetic MP4 per recipe (variant B, short name, suggested timing) with its three
   drafts and QA receipt, a contact sheet, MANIFEST.json (sha256 of every file) and a ZIP

Nothing is published, approved or uploaded. MP4s stay in OUT_DIR. Exit 0 only if everything passed.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import time
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SKILL = ROOT / "skills" / "winter-padding-motion-card"
LIB = ROOT / "library" / "motion-skills"
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(SKILL / "scripts"))
import render  # noqa: E402
import verify_matrix as vm  # noqa: E402

V03_EXPECT = {c["case"]: c["video_sha256"] for c in json.loads(
    (SKILL / "evidence/R162/parallel_verification.json").read_text(encoding="utf-8"))["rows"]
    if c["case"] in ("4s30_B_short", "3s24_C_long")}


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def pytest(path: Path) -> dict:
    t = time.perf_counter()
    r = subprocess.run([sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", str(path)],
                       capture_output=True, text=True, cwd=ROOT)
    last = (r.stdout.strip().splitlines() or [""])[-1]
    return {"suite": str(path.relative_to(ROOT)), "ok": r.returncode == 0, "summary": last,
            "sec": round(time.perf_counter() - t, 1)}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("--workers", type=int, default=4)
    a = ap.parse_args(argv)
    out = Path(a.out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    t0 = time.perf_counter()
    rep = {"factory": "VIDEO FACTORY V1", "skill_revision": render.REVISION, "synthetic_only": True}

    rep["tests"] = [pytest(SKILL / "tests"), pytest(LIB / "tests"), pytest(HERE / "tests")]
    v = subprocess.run([sys.executable, str(LIB / "route.py"), "validate"], capture_output=True, text=True)
    rep["library_validate"] = json.loads(v.stdout)

    t = time.perf_counter()
    rc = vm.main([str(SKILL / "examples/input.example.json"), str(out / "matrix"), str(out / "recipe_matrix.json"),
                  str(out / "recipe_qa90_sheet.png"), "--workers", str(a.workers), "--recipes"])
    m = json.loads((out / "recipe_matrix.json").read_text(encoding="utf-8"))
    rep["recipe_matrix"] = {k: m[k] for k in ("cases", "pass", "wall_sec", "production_ready_any")} | {
        "decoded_hold_mae_max": max(r["checks"].get("decoded_hold_matches_draft") == "PASS" and
                                    json.loads((out / "matrix" / r["case"] / "qa_receipt.json").read_text())["decoded_hold_mae"]
                                    for r in m["rows"]),
        "ok": rc == 0, "sec": round(time.perf_counter() - t, 1)}

    base = render.load_input(SKILL / "examples/input.example.json")
    reg = {}
    for c in [(4, 30, "B", "short"), (3, 24, "C", "long")]:
        r = vm.one((base, str(out / "v03_regression"), *c, None))
        reg[r["case"]] = {"video_sha256": r["video_sha256"], "equals_r162": r["video_sha256"] == V03_EXPECT[r["case"]]}
    rep["v03_regression"] = reg

    deliv = out / "delivery"
    if deliv.exists():
        shutil.rmtree(deliv)
    for rec, (d, f) in vm.RECIPE_TIMINGS.items():
        src = out / "matrix" / f"{rec}_{d}s{f}_B_short"
        dst = deliv / rec
        dst.mkdir(parents=True)
        for name in ("card_B.mp4", "draft_A.png", "draft_B.png", "draft_C.png", "qa_receipt.json"):
            shutil.copy2(src / name, dst / name)
    shutil.copy2(out / "recipe_qa90_sheet.png", deliv / "recipe_qa90_sheet.png")
    files = sorted(p for p in deliv.rglob("*") if p.is_file())
    manifest = {"job_id": "DF-NEX-VIDEO-FACTORY-V1-R165-20261208", "task_id": "R163-NATIVE-B1", "attempt": 1,
                "synthetic_only": True, "production_ready": False,
                "files": {str(p.relative_to(deliv)): {"sha256": sha(p), "bytes": p.stat().st_size} for p in files}}
    (deliv / "MANIFEST.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    zpath = out / "DF-NEX-VIDEO-FACTORY-V1-R165-20261208_R163-NATIVE-B1_RESULT.zip"
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for p in sorted(deliv.rglob("*")):
            if p.is_file():
                z.write(p, p.relative_to(deliv))
    rep["delivery"] = {"zip": zpath.name, "zip_sha256": sha(zpath), "zip_bytes": zpath.stat().st_size,
                       "mp4": {r: manifest["files"][f"{r}/card_B.mp4"]["sha256"] for r in vm.RECIPE_TIMINGS}}

    rep["wall_sec"] = round(time.perf_counter() - t0, 1)
    rep["cost"] = "local CPU only; no paid call, no install, no upload"
    rep["ok"] = (all(x["ok"] for x in rep["tests"]) and not rep["library_validate"]["errors"]
                 and rep["recipe_matrix"]["ok"] and all(x["equals_r162"] for x in reg.values()))
    (out / "v1_run.json").write_text(json.dumps(rep, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(rep, ensure_ascii=False, indent=2))
    return 0 if rep["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
