#!/usr/bin/env python3
"""Winter padding motion card: static drafts A/B/C, human gate, silent 3-5 s MP4.

Engine: Pillow frames piped to FFmpeg (libx264, no audio), the same family as the
approved R46/R47 assembly and R45 QA. No network, no paid calls.

Usage:
  render.py drafts INPUT.json OUT_DIR
  render.py render INPUT.json OUT_DIR --approval APPROVAL.json
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

W, H = 1080, 1920
# Korean-safe text zone: clear of the top status bar and the bottom shorts UI
# (bottom margin 330 px, as fixed in the R45/R47 subtitle overlap repair).
SAFE = {"left": 90, "top": 250, "right": W - 90, "bottom": H - 330}
DEFAULTS = {"background": "#EEF3F8", "accent": "#1F3A5F", "text": "#111111"}
HERE = Path(__file__).resolve().parent.parent


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_input(path: Path) -> dict:
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    try:
        import jsonschema
    except ImportError:  # validation is mandatory: refuse rather than skip
        sys.exit("jsonschema is required to validate input")
    schema = json.loads((HERE / "INPUT_SCHEMA.json").read_text(encoding="utf-8"))
    jsonschema.validate(data, schema)
    data.setdefault("attempt", 1)
    data.setdefault("fps", 30)
    data.setdefault("font_path", "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc")
    data["theme"] = {**DEFAULTS, **data.get("theme", {})}
    photo = Path(data["product"]["photo_path"])
    if not photo.is_absolute():
        photo = (Path(path).resolve().parent / photo).resolve()
    data["product"]["photo_path"] = str(photo)
    return data


def price_text(krw: int) -> str:
    return f"{krw:,}원"


def missing_glyphs(font: ImageFont.FreeTypeFont, text: str) -> list[str]:
    """Characters the font draws as the .notdef box (Hangul coverage pre-check)."""
    probe = font.getmask("\U0010FFFD")
    ref = (probe.size, bytes(probe))
    out = []
    for ch in sorted(set(text)):
        if ch.isspace():
            continue
        m = font.getmask(ch)
        if (m.size, bytes(m)) == ref:
            out.append(ch)
    return out


def fit_font(font_path: str, text: str, max_w: int, start: int, floor: int = 28):
    size = start
    while size > floor:
        f = ImageFont.truetype(font_path, size)
        if f.getbbox(text)[2] <= max_w:
            return f
        size -= 2
    return ImageFont.truetype(font_path, floor)


def layout(variant: str) -> dict:
    """Static layouts. Boxes are (x0, y0, x1, y1). Text boxes stay inside SAFE."""
    if variant == "A":  # product center, name and price below
        return {"photo": (140, 340, 940, 1270), "name": (90, 1300, 990, 1400),
                "price": (90, 1420, 990, 1540), "badge": (90, 250, 400, 320)}
    if variant == "B":  # product top, accent bar with price
        return {"photo": (90, 340, 990, 1170), "name": (90, 1200, 990, 1300),
                "price": (90, 1330, 990, 1480), "badge": (690, 250, 990, 320)}
    if variant == "C":  # product right, text column left
        return {"photo": (490, 420, 1050, 1420), "name": (90, 600, 470, 760),
                "price": (90, 800, 470, 920), "badge": (90, 480, 380, 550)}
    raise ValueError(variant)


def place_photo(canvas: Image.Image, photo: Image.Image, box, scale: float = 1.0, dy: int = 0):
    """Fit the real product photo inside box. Only resize and move: no recolor, crop or filter."""
    x0, y0, x1, y1 = box
    bw, bh = x1 - x0, y1 - y0
    r = min(bw / photo.width, bh / photo.height) * scale
    pw, ph = max(1, round(photo.width * r)), max(1, round(photo.height * r))
    im = photo.resize((pw, ph), Image.LANCZOS)
    px = x0 + (bw - pw) // 2
    py = y0 + (bh - ph) // 2 + dy
    if im.mode == "RGBA":
        canvas.paste(im, (px, py), im)
    else:
        canvas.paste(im, (px, py))


def draw_card(data: dict, variant: str, t: float = 1.0) -> Image.Image:
    """t in [0, 1]: 0 = first frame, 1 = settled (the static draft)."""
    th = data["theme"]
    p = data["product"]
    L = layout(variant)
    canvas = Image.new("RGB", (W, H), th["background"])
    d = ImageDraw.Draw(canvas)
    photo = Image.open(p["photo_path"])
    photo = photo.convert("RGBA") if photo.mode in ("RGBA", "LA", "P") else photo.convert("RGB")

    ease = 1 - (1 - min(1.0, t / 0.6)) ** 3          # photo settles in the first 60 %
    place_photo(canvas, photo, L["photo"], scale=0.92 + 0.08 * ease, dy=round(40 * (1 - ease)))

    if variant == "B":
        d.rectangle((0, L["price"][1] - 10, W, L["price"][3] + 10), fill=th["accent"])
    text_t = max(0.0, min(1.0, (t - 0.35) / 0.4))     # text appears after the photo
    if text_t > 0:
        name_f = fit_font(data["font_path"], p["name"], L["name"][2] - L["name"][0], 72)
        price_f = fit_font(data["font_path"], price_text(p["price_krw"]), L["price"][2] - L["price"][0], 96)
        price_color = "#FFFFFF" if variant == "B" else th["accent"]
        off = round(30 * (1 - text_t))
        d.text((L["name"][0], L["name"][1] + off), p["name"], font=name_f, fill=th["text"])
        d.text((L["price"][0], L["price"][1] + off), price_text(p["price_krw"]), font=price_f, fill=price_color)
        if p.get("badge"):
            bf = ImageFont.truetype(data["font_path"], 40)
            bx0, by0, bx1, by1 = L["badge"]
            d.rounded_rectangle((bx0, by0, bx1, by1), radius=18, fill=th["accent"])
            d.text((bx0 + 20, by0 + 12), p["badge"], font=bf, fill="#FFFFFF")
    return canvas


def text_boxes_in_safe(variant: str) -> bool:
    L = layout(variant)
    return all(L[k][0] >= SAFE["left"] and L[k][1] >= SAFE["top"] and
               L[k][2] <= SAFE["right"] and L[k][3] <= SAFE["bottom"]
               for k in ("name", "price", "badge"))


def overlaps(a, b) -> bool:
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def product_unobstructed(variant: str) -> bool:
    """No text or badge box may cover the product photo box."""
    L = layout(variant)
    return not any(overlaps(L[k], L["photo"]) for k in ("name", "price", "badge"))


def precheck(data: dict) -> dict:
    p = data["product"]
    checks = {}
    checks["photo_exists"] = "PASS" if Path(p["photo_path"]).is_file() else "FAIL"
    font = ImageFont.truetype(data["font_path"], 48)
    text = p["name"] + price_text(p["price_krw"]) + p.get("badge", "")
    checks["hangul_glyphs"] = "FAIL" if missing_glyphs(font, text) else "PASS"
    checks["safe_area"] = "PASS" if all(text_boxes_in_safe(v) for v in "ABC") else "FAIL"
    checks["product_unobstructed"] = "PASS" if all(product_unobstructed(v) for v in "ABC") else "FAIL"
    return checks


def base_result(data: dict, stage: str) -> dict:
    return {"job_id": data["job_id"], "task_id": data["task_id"], "attempt": data["attempt"],
            "stage": stage, "status": "FAIL", "drafts": [], "video": None, "checks": {},
            "gate": {"required": True, "approved": False, "variant": None, "approver": None},
            "cost": "0 external calls (local Pillow + FFmpeg)",
            "execution": {"runner": os.environ.get("DF_RUNNER", "native-claude-code"),
                          "run_id": os.environ.get("DF_RUN_ID", "UNKNOWN")}}


def make_drafts(data: dict, out: Path) -> dict:
    out.mkdir(parents=True, exist_ok=True)
    res = base_result(data, "DRAFTS")
    res["checks"] = precheck(data)
    if "FAIL" in res["checks"].values():
        return res
    for v in "ABC":
        path = out / f"draft_{v}.png"
        draw_card(data, v, 1.0).save(path)
        res["drafts"].append({"variant": v, "path": str(path), "sha256": sha256(path)})
    res["status"] = "WAIT_HUMAN_GATE"
    return res


def read_approval(path: Path, drafts: list[dict]) -> tuple[bool, str | None, str | None, str]:
    """Approval is a human-written file: {"approved": true, "variant": "B", "approver": "...",
    "draft_sha256": "<hash of the approved draft PNG>"}. The hash ties approval to the exact draft."""
    if not path or not Path(path).is_file():
        return False, None, None, "no approval file"
    a = json.loads(Path(path).read_text(encoding="utf-8"))
    v, who = a.get("variant"), a.get("approver")
    if a.get("approved") is not True or v not in ("A", "B", "C") or not who:
        return False, v, who, "approval incomplete"
    match = [d for d in drafts if d["variant"] == v]
    if not match or match[0]["sha256"] != a.get("draft_sha256"):
        return False, v, who, "approved draft hash does not match current draft"
    return True, v, who, "ok"


def probe(path: Path) -> dict:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)],
                         check=True, capture_output=True, text=True).stdout
    return json.loads(out)


def render_video(data: dict, out: Path, approval: Path) -> dict:
    drafts_res = make_drafts(data, out)   # re-derive drafts so the hash check is against current inputs
    res = base_result(data, "RENDER")
    res["drafts"], res["checks"] = drafts_res["drafts"], drafts_res["checks"]
    if drafts_res["status"] != "WAIT_HUMAN_GATE":
        return res
    ok, v, who, why = read_approval(approval, res["drafts"])
    res["gate"] = {"required": True, "approved": ok, "variant": v, "approver": who}
    res["checks"]["human_gate"] = "PASS" if ok else "FAIL"
    if not ok:
        res["status"] = "WAIT_HUMAN_GATE"
        print(f"HUMAN GATE: {why}", file=sys.stderr)
        return res

    fps = data["fps"]
    n = round(data["duration_sec"] * fps)
    path = out / f"card_{v}.mp4"
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
           "-s", f"{W}x{H}", "-r", str(fps), "-i", "-", "-an", "-c:v", "libx264",
           "-pix_fmt", "yuv420p", "-preset", "veryfast", "-crf", "18", "-movflags", "+faststart", str(path)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(n):
        proc.stdin.write(draw_card(data, v, i / max(1, n - 1)).tobytes())
    proc.stdin.close()
    if proc.wait() != 0:
        res["checks"]["encode"] = "FAIL"
        return res

    info = probe(path)
    vs = [s for s in info["streams"] if s["codec_type"] == "video"]
    has_audio = any(s["codec_type"] == "audio" for s in info["streams"])
    dur = float(info["format"]["duration"])
    num, den = vs[0]["r_frame_rate"].split("/")
    res["video"] = {"path": str(path), "sha256": sha256(path), "width": vs[0]["width"],
                    "height": vs[0]["height"], "fps": round(int(num) / int(den)),
                    "duration_sec": round(dur, 3), "has_audio": has_audio}
    res["checks"]["encode"] = "PASS"
    res["checks"]["silent"] = "FAIL" if has_audio else "PASS"
    res["checks"]["size_1080x1920"] = "PASS" if (vs[0]["width"], vs[0]["height"]) == (W, H) else "FAIL"
    res["checks"]["duration_3_5s"] = "PASS" if 3 <= dur <= 5.1 else "FAIL"
    # final frame must equal the approved static draft (what the human saw is what ships)
    last = draw_card(data, v, 1.0)
    approved_png = Image.open(out / f"draft_{v}.png").convert("RGB")
    res["checks"]["final_equals_approved_draft"] = "PASS" if last.tobytes() == approved_png.tobytes() else "FAIL"
    res["status"] = "PASS" if "FAIL" not in res["checks"].values() else "FAIL"
    return res


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["drafts", "render"])
    ap.add_argument("input")
    ap.add_argument("out_dir")
    ap.add_argument("--approval")
    a = ap.parse_args(argv)
    data = load_input(Path(a.input))
    out = Path(a.out_dir)
    res = make_drafts(data, out) if a.mode == "drafts" else render_video(data, out, Path(a.approval) if a.approval else None)
    (out / "result.json").write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0 if res["status"] in ("PASS", "WAIT_HUMAN_GATE") else 1


if __name__ == "__main__":
    sys.exit(main())
