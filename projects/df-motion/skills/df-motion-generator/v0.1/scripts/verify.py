#!/usr/bin/env python3
"""DF Motion v0.1 output gate: ffprobe each MP4 and assert 1080x1920, 30fps, H.264, yuv420p, expected duration.
Usage: python3 scripts/verify.py [--duration SEC] out/*.mp4   (exit 1 on any failure; prints a JSON report)"""
import json, subprocess, sys

EXPECTED = {"width": 1080, "height": 1920, "fps": 30.0, "codec": "h264", "pix_fmt": "yuv420p"}
DURATIONS = {"metric_counter": 10.0, "kinetic_typography": 12.0}

def probe(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_frames",
         "-show_entries", "stream=codec_name,profile,width,height,r_frame_rate,avg_frame_rate,pix_fmt,nb_read_frames:format=duration,size",
         "-of", "json", path], capture_output=True, text=True, check=True).stdout
    d = json.loads(out); s = d["streams"][0]; f = d["format"]
    num, den = map(int, s["r_frame_rate"].split("/"))
    return {"file": path, "codec": s["codec_name"], "profile": s.get("profile"), "width": s["width"], "height": s["height"],
            "fps": round(num / den, 3), "pix_fmt": s["pix_fmt"], "frames": int(s["nb_read_frames"]),
            "duration_sec": round(float(f["duration"]), 3), "size_mb": round(int(f["size"]) / 1e6, 2)}

args = sys.argv[1:]
forced = None
if args[:1] == ["--duration"]:
    forced = float(args[1]); args = args[2:]

ok_all, report = True, []
for path in args:
    r = probe(path); errs = [f"{k}={r[k]} (want {v})" for k, v in EXPECTED.items() if r[k] != v]
    exp = forced if forced is not None else next((v for k, v in DURATIONS.items() if k in path), None)
    if exp is not None and abs(r["duration_sec"] - exp) > 0.1: errs.append(f"duration={r['duration_sec']} (want {exp})")
    if exp is not None and r["frames"] != int(exp * 30): errs.append(f"frames={r['frames']} (want {int(exp*30)})")
    r["status"] = "PASS" if not errs else "FAIL"; r["errors"] = errs; ok_all &= not errs; report.append(r)
print(json.dumps(report, ensure_ascii=False, indent=2))
sys.exit(0 if ok_all else 1)
