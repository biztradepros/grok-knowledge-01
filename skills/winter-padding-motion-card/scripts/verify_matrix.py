#!/usr/bin/env python3
"""R162 parallel production verification (rev3 / V0.3).

Renders a matrix {3s/24, 4s/30, 5s/30} x {A,B,C} x {short, long name} in parallel.
Every render goes through the real HUMAN GATE code path with a *test* approval
(approver_type "machine", approval_kind "test"), so no receipt can ever be
production_ready. MP4s stay in the scratch OUT dir; only the JSON report and a
small contact sheet of the decoded 90% QA frames are meant to be kept as evidence.

R163 (rev4): --recipes renders only the advanced recipes, each at its suggested timing:
{editorial_mask 4s/30, spotlight_sweep 5s/30, runway_cutout 3s/24} x {A,B,C} x {short, long}.
The V0.3 matrix above is not repeated (its evidence is evidence/R162).

usage: verify_matrix.py INPUT OUT_DIR REPORT_JSON SHEET_PNG [--workers N] [--recipes]
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import render  # noqa: E402

TIMINGS = [(3, 24), (4, 30), (5, 30)]
RECIPE_TIMINGS = {"editorial_mask": (4, 30), "spotlight_sweep": (5, 30), "runway_cutout": (3, 24)}
NAMES = {"short": None, "long": "여성 롱 덕다운 후드 패딩 점퍼 프리미엄"}


def one(args):
    base, out, dur, fps, variant, name_key, recipe = args
    data = copy.deepcopy(base)
    data["duration_sec"], data["fps"] = dur, fps
    if recipe:
        data["motion"]["recipe"] = recipe
    if NAMES[name_key]:
        data["product"]["name"] = NAMES[name_key]
    tag = f"{recipe}_" if recipe else ""
    data["task_id"] = f"{base['task_id']}-M-{tag}{dur}s{fps}-{variant}-{name_key}"
    case = Path(out) / f"{tag}{dur}s{fps}_{variant}_{name_key}"
    t0 = time.perf_counter()
    drafts = render.make_drafts(data, case)
    if drafts["status"] != "WAIT_HUMAN_GATE":
        return {"case": case.name, "status": "PRECHECK_FAIL", "checks": drafts["checks"]}
    sha = [d["sha256"] for d in drafts["drafts"] if d["variant"] == variant][0]
    appr = case / "approval.test.json"
    appr.write_text(json.dumps({
        "approved": True, "approver": "matrix-harness", "approver_type": "machine",
        "approval_kind": "test", "job_id": data["job_id"], "task_id": data["task_id"],
        "variant": variant, "draft_sha256": sha, "input_sha256": render.input_sha256(data)}), encoding="utf-8")
    res = render.render_video(data, case, appr)
    sec = round(time.perf_counter() - t0, 2)
    rec = json.loads((case / "qa_receipt.json").read_text(encoding="utf-8")) if (case / "qa_receipt.json").exists() else {}
    return {"case": case.name, "recipe": recipe or "v03", "duration_sec": dur, "fps": fps, "variant": variant, "name": name_key,
            "status": res["status"], "render_sec": sec, "n_frames": rec.get("n_frames"),
            "frame_indices": rec.get("frame_indices"), "production_ready": rec.get("production_ready"),
            "approval_kind": rec.get("approval_ref", {}).get("approval_kind"),
            "input_sha256": rec.get("input_sha256"), "preview_sha256": rec.get("preview_sha256"),
            "video_sha256": rec.get("sha256"), "checks": rec.get("checks", res["checks"]),
            "qa90": rec.get("qa_frames", [{}])[-1].get("path")}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("input"); ap.add_argument("out"); ap.add_argument("report"); ap.add_argument("sheet")
    ap.add_argument("--workers", type=int, default=os.cpu_count() or 2)
    ap.add_argument("--recipes", action="store_true", help="R163 recipes only")
    a = ap.parse_args(argv)
    base = render.load_input(Path(a.input))
    if a.recipes:
        jobs = [(base, a.out, d, f, v, n, r) for r, (d, f) in RECIPE_TIMINGS.items() for v in "ABC" for n in NAMES]
    else:
        jobs = [(base, a.out, d, f, v, n, None) for d, f in TIMINGS for v in "ABC" for n in NAMES]
    t0 = time.perf_counter()
    with ProcessPoolExecutor(max_workers=a.workers) as ex:
        rows = list(ex.map(one, jobs))
    wall = round(time.perf_counter() - t0, 2)

    from PIL import Image
    tw, th = 135, 240
    sheet = Image.new("RGB", (tw * 6, th * 3), "white")
    for i, r in enumerate(rows):
        if r.get("qa90"):
            sheet.paste(Image.open(r["qa90"]).resize((tw, th)), ((i % 6) * tw, (i // 6) * th))
    Path(a.sheet).parent.mkdir(parents=True, exist_ok=True)
    sheet.save(a.sheet, optimize=True)

    for r in rows:
        r.pop("qa90", None)
    summary = {
        "revision": render.REVISION, "cases": len(rows), "workers": a.workers, "wall_sec": wall,
        "sum_render_sec": round(sum(r.get("render_sec", 0) for r in rows), 2),
        "pass": sum(r["status"] == "PASS" for r in rows),
        "production_ready_any": any(r.get("production_ready") for r in rows),
        "approval": "test-kind machine approvals only; human production approval remains HOLD",
        "contact_sheet": "QA frame at 90% of each case, row-major in case order",
        "cost": "local CPU only; no paid call",
        "rows": rows,
    }
    Path(a.report).write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({k: v for k, v in summary.items() if k != "rows"}, ensure_ascii=False))
    return 0 if summary["pass"] == len(rows) and not summary["production_ready_any"] else 1


if __name__ == "__main__":
    sys.exit(main())
