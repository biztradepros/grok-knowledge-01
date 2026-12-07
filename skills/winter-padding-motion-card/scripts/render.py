#!/usr/bin/env python3
"""Winter padding motion card, revision 3 (V0.3, R162).

Static drafts A/B/C -> human gate (hash-bound) -> silent 3-5 s 1080x1920 MP4.
Engine: Pillow frames piped to FFmpeg (libx264, no audio), the approved R46/R47/R45 family.

Rev2 motion (R159-A, checked against the sources, see SOURCES.md):
  * springs, not linear or cubic curves. Port of Remotion spring() with its documented
    defaults (stiffness 100, damping 10, mass 1) and durationInFrames stretching.
  * text rises out of a mask line, no fade-in (motion-director references/motion.md).
  * staggered entry: badge, name, price, 0.15 s apart (R159-A proposal, not in a source).
  * background plate drifts 1.00 -> 1.05; the product photo is never scaled with it.
  * relative timeline (R160-D): 0-25 % product, 25-70 % text, 70-100 % hold.
  * every frame is a pure function of the frame index.

Rev3 (R162 V0.3, C07 iart-ai/motion-design-skills MIT: shot-composition, motion-art-direction):
  * 9:16 title-safe zone: top ~13 %, bottom ~19 %, sides ~8 %. All boxes on an 8 px grid.
  * Premium motion personality: 0 % overshoot everywhere, text entries 0.5 s (350-600 ms),
    product travel <= 24 px and scale 0.96 -> 1.00, hold >= 0.3 s.
  * Korean names wrap by word (eojeol) into at most 2 lines; a name that cannot fit its box
    fails the precheck instead of overlapping the product (R161-D long-name C defect).
  * approvals are 'production' (human only) or 'test'; only production makes a card production-ready.

Usage:
  render.py drafts INPUT.json OUT_DIR
  render.py render INPUT.json OUT_DIR --approval APPROVAL.json
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import random
import re
import subprocess
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
import recipes  # noqa: E402  (R163 recipes; v03 default never touches it)

REVISION = 5
RECIPE_DEFAULT = "v03"   # V0.3 motion; R163 recipes live in scripts/recipes.py
W, H = 1080, 1920
# 9:16 title-safe zone (C07 shot-composition: top 12-14 %, bottom 18-20 %, sides ~6 %), widened
# from rev2's 330 px bottom (R45/R47) to 368 px = 19.2 %. Every value is a multiple of 8.
SAFE = {"left": 88, "top": 248, "right": W - 88, "bottom": H - 368}
GRID = 8
THIRDS = (H // 3, 2 * H // 3)          # 640, 1280: one text line per variant sits near one of these
DEFAULTS = {"background": "#EEF3F8", "accent": "#1F3A5F", "text": "#111111"}
PHASE = {"product_end": 0.25, "text_start": 0.25, "text_end": 0.70}   # R160-D relative timeline
BG_DRIFT = 1.05
REMOTION_DEFAULT = {"stiffness": 100.0, "damping": 10.0, "mass": 1.0}
# Premium = 0 % overshoot. Clamping an underdamped spring still dips back below 1 after the clamp,
# so use critical damping (damping = 2*sqrt(stiffness*mass)): monotonic, no bounce.
PREMIUM = {"stiffness": 100.0, "damping": 20.0, "mass": 1.0}
TEXT_ENTRY_SEC = 0.5          # Premium personality: 350-600 ms per entrance (C07 motion-art-direction)
PRODUCT_SCALE_FROM, PRODUCT_TRAVEL = 0.96, 24   # Premium intensity budget: scale 0.96->1.0, travel <= 24 px
NAME_MAX_LINES, LINE_GAP = 2, 1.25
AI_NAMES = re.compile(r"claude|gpt|gemini|grok|copilot|bot|auto|agent|ai\b", re.I)
# R165 S09: synthetic material can never become a production render. The bundled fixture is
# deterministic (make_fixture.py writes the same bytes), so its hash identifies it.
FIXTURE_SHA256 = {"e0d4b379aaa626a7bc84e3a2510aa76263c14ae5f1184adfa072291d51982295"}
DECODED_MAE_MAX = 2.0     # mean abs error (0-255) of the decoded 90 % QA frame vs the approved still
HERE = Path(__file__).resolve().parent.parent


# ---------------------------------------------------------------- utilities
def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def hex_rgb(s: str) -> tuple[int, int, int]:
    return tuple(int(s[i:i + 2], 16) for i in (1, 3, 5))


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
    data["motion"] = {"stagger_sec": 0.15, **data.get("motion", {})}
    photo = Path(data["product"]["photo_path"])
    if not photo.is_absolute():
        photo = (Path(path).resolve().parent / photo).resolve()
    data["product"]["photo_path"] = str(photo)
    return data


def input_sha256(data: dict) -> str:
    """Hash of everything that decides the picture: the input values plus the photo bytes."""
    d = json.loads(json.dumps(data))
    d["product"]["photo_path"] = sha256(Path(data["product"]["photo_path"])) if Path(
        data["product"]["photo_path"]).is_file() else "MISSING"
    d.pop("attempt", None)
    return hashlib.sha256(json.dumps(d, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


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


@lru_cache(maxsize=64)
def _font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


def fit_font(font_path: str, text: str, max_w: int, start: int, floor: int = 28):
    size = start
    while size > floor:
        f = _font(font_path, size)
        if f.getbbox(text)[2] <= max_w:
            return f
        size -= 2
    return _font(font_path, floor)


# ---------------------------------------------------------------- springs
def spring_raw(t: float, stiffness: float, damping: float, mass: float) -> float:
    """Damped spring from 0 to 1, starting at rest. Closed form of the ODE that Remotion's
    spring() integrates (same constants; frame 14 at 30 fps with defaults gives 1.104)."""
    if t <= 0:
        return 0.0
    w0 = math.sqrt(stiffness / mass)
    z = damping / (2 * math.sqrt(stiffness * mass))
    if z < 1:
        w1 = w0 * math.sqrt(1 - z * z)
        return 1 - math.exp(-z * w0 * t) * (math.cos(w1 * t) + (z * w0 / w1) * math.sin(w1 * t))
    if z == 1:
        return 1 - math.exp(-w0 * t) * (1 + w0 * t)
    r1 = -w0 * (z - math.sqrt(z * z - 1))
    r2 = -w0 * (z + math.sqrt(z * z - 1))
    return 1 - (r2 * math.exp(r1 * t) - r1 * math.exp(r2 * t)) / (r2 - r1)


@lru_cache(maxsize=32)
def natural_frames(fps: int, stiffness: float, damping: float, mass: float, threshold: float = 0.005) -> int:
    """Frames until the spring stays within threshold of 1 (like Remotion measureSpring)."""
    last_out = 0
    for f in range(0, fps * 30):
        if abs(1 - spring_raw(f / fps, stiffness, damping, mass)) > threshold:
            last_out = f
    return last_out + 1


def spring(frame: float, fps: int, delay: float, duration: float, clamp: bool = False,
           cfg: dict = REMOTION_DEFAULT) -> float:
    """Remotion-style spring stretched to `duration` frames after `delay` frames.
    Snaps to exactly 1 once the window ends, so the hold phase is pixel-stable."""
    local = frame - delay
    if local <= 0:
        return 0.0
    if local >= duration:
        return 1.0
    nat = natural_frames(fps, cfg["stiffness"], cfg["damping"], cfg["mass"])
    v = spring_raw(local * nat / duration / fps, cfg["stiffness"], cfg["damping"], cfg["mass"])
    return min(v, 1.0) if clamp else v


def timeline(n_frames: int, fps: int, stagger_sec: float) -> dict:
    """(start_frame, duration_frames) for every element. 0-based frames 0..n_frames-1."""
    last = n_frames - 1
    p_end = PHASE["product_end"] * last
    t0, t_end = PHASE["text_start"] * last, PHASE["text_end"] * last
    step = round(stagger_sec * fps)
    dur = float(round(TEXT_ENTRY_SEC * fps))
    tl = {"product": (0.0, p_end), "background": (0.0, t_end)}   # start 0, so duration == end
    for i, key in enumerate(("badge", "name", "price")):
        tl[key] = (t0 + i * step, dur)
    return tl


def timeline_ok(n_frames: int, fps: int, stagger_sec: float) -> bool:
    """Every text entry finishes by the 70 % mark, leaving the hold (>= 0.3 s) untouched."""
    tl = timeline(n_frames, fps, stagger_sec)
    end70 = PHASE["text_end"] * (n_frames - 1)
    hold_sec = (n_frames - 1 - end70) / fps
    return all(tl[k][0] + tl[k][1] <= end70 + 1e-9 for k in ("badge", "name", "price")) and hold_sec >= 0.3


# ---------------------------------------------------------------- layout
def layout(variant: str) -> dict:
    """Static layouts. Boxes are (x0, y0, x1, y1). Text boxes stay inside SAFE."""
    if variant == "A":  # hero product centred, name on the lower third line, price below
        return {"photo": (136, 336, 944, 1232), "name": (88, 1264, 992, 1408),
                "price": (88, 1424, 992, 1544), "badge": (88, 248, 400, 312)}
    if variant == "B":  # product top, price bar on the lower third line
        return {"photo": (88, 336, 992, 1096), "name": (88, 1112, 992, 1256),
                "price": (88, 1272, 992, 1416), "badge": (688, 248, 992, 312)}
    if variant == "C":  # product right, text column left, name on the upper third line
        return {"photo": (496, 416, 1048, 1424), "name": (88, 616, 472, 824),
                "price": (88, 840, 472, 952), "badge": (88, 536, 376, 600)}
    raise ValueError(variant)


def on_grid(variant: str) -> bool:
    return all(v % GRID == 0 for box in layout(variant).values() for v in box)


def overlaps(a, b) -> bool:
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def product_unobstructed(variant: str) -> bool:
    """No text or badge box may cover the product photo box."""
    L = layout(variant)
    return not any(overlaps(L[k], L["photo"]) for k in ("name", "price", "badge"))


def text_boxes_in_safe(variant: str) -> bool:
    L = layout(variant)
    return all(L[k][0] >= SAFE["left"] and L[k][1] >= SAFE["top"] and
               L[k][2] <= SAFE["right"] and L[k][3] <= SAFE["bottom"]
               for k in ("name", "price", "badge"))


def on_thirds(variant: str, tol: int = 40) -> bool:
    """At least one text box edge lies within tol px of a third line."""
    L = layout(variant)
    return any(abs(L[k][j] - line) <= tol for k in ("name", "price") for j in (1, 3) for line in THIRDS)


# ---------------------------------------------------------------- drawing
@lru_cache(maxsize=8)
def background_plate(bg_hex: str, accent_hex: str, seed: int = 159) -> Image.Image:
    """Oversized plate (1.05x) with a soft vertical gradient and seeded snow dots.
    Only this layer drifts; it never touches the product photo."""
    pw, ph = round(W * BG_DRIFT), round(H * BG_DRIFT)
    top, acc = hex_rgb(bg_hex), hex_rgb(accent_hex)
    bot = tuple(round(c * 0.9 + a * 0.1) for c, a in zip(top, acc))
    grad = Image.new("RGB", (1, ph))
    for y in range(ph):
        k = y / (ph - 1)
        grad.putpixel((0, y), tuple(round(a + (b - a) * k) for a, b in zip(top, bot)))
    plate = grad.resize((pw, ph))
    d = ImageDraw.Draw(plate)
    rng = random.Random(seed)
    for _ in range(140):
        x, y, r = rng.uniform(0, pw), rng.uniform(0, ph), rng.uniform(2, 7)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 255, 255))
    return plate


def background_at(theme: dict, s: float) -> Image.Image:
    """s in [0, 1]: 0 shows the whole plate (scale 1.00), 1 shows the centre crop (scale 1.05)."""
    plate = background_plate(theme["background"], theme["accent"])
    scale = 1.0 + (BG_DRIFT - 1.0) * s
    cw, ch = plate.width / scale, plate.height / scale
    cx, cy = plate.width / 2, plate.height / 2
    box = (cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2)
    if s >= 1.0:
        x0, y0 = (plate.width - W) // 2, (plate.height - H) // 2
        return plate.crop((x0, y0, x0 + W, y0 + H))
    return plate.resize((W, H), Image.BICUBIC, box=box)


@lru_cache(maxsize=4)
def _photo(path: str) -> Image.Image:
    im = Image.open(path)
    return im.convert("RGBA") if im.mode in ("RGBA", "LA", "P") else im.convert("RGB")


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


def rise(canvas: Image.Image, box, progress: float, paint) -> None:
    """Text rises out of the box's bottom edge (mask line). No alpha fade."""
    if progress <= 0:
        return
    x0, y0, x1, y1 = box
    layer = Image.new("RGBA", (x1 - x0, y1 - y0), (0, 0, 0, 0))
    off = round((y1 - y0) * (1 - progress))
    paint(ImageDraw.Draw(layer), off)
    canvas.paste(layer, (x0, y0), layer)


def wrap_words(text: str, font, max_w: int) -> list[str]:
    """Greedy wrap on spaces (Korean keep-all: never split inside an eojeol).
    A single word wider than the box is broken by characters as a last resort."""
    lines, cur = [], ""
    for word in text.split():
        trial = f"{cur} {word}".strip()
        if font.getlength(trial) <= max_w:
            cur = trial
            continue
        if cur:
            lines.append(cur)
        if font.getlength(word) <= max_w:
            cur = word
        else:                                   # break an over-long word by characters
            cur = ""
            for ch in word:
                if font.getlength(cur + ch) > max_w and cur:
                    lines.append(cur)
                    cur = ch
                else:
                    cur += ch
    if cur:
        lines.append(cur)
    return lines


def block_height(font, n_lines: int) -> int:
    asc, desc = font.getmetrics()
    return round((asc + desc) * (1 + (n_lines - 1) * LINE_GAP))


def fit_block(font_path: str, text: str, box, start: int, max_lines: int, floor: int = 32):
    """Largest size (step 2) whose wrapped lines fit the box. Prefers fewer lines at equal size.
    Returns (font, lines) or (None, []) when even `floor` does not fit."""
    bw, bh = box[2] - box[0], box[3] - box[1]
    for size in range(start, floor - 1, -2):
        f = _font(font_path, size)
        lines = wrap_words(text, f, bw)
        if len(lines) <= max_lines and block_height(f, len(lines)) <= bh and \
                all(f.getlength(l) <= bw for l in lines):
            return f, lines
    return None, []


@lru_cache(maxsize=64)
def _specs(font_path: str, name: str, price: str, variant: str):
    L = layout(variant)
    nf, nl = fit_block(font_path, name, L["name"], 72, NAME_MAX_LINES)
    pf, pl = fit_block(font_path, price, L["price"], 96, 1, floor=48)
    return {"name": (nl, nf), "price": (pl, pf)}


def text_specs(data: dict, variant: str) -> dict:
    p = data["product"]
    return _specs(data["font_path"], p["name"], price_text(p["price_krw"]), variant)


def text_fits_boxes(data: dict, variant: str) -> bool:
    """Name (<= 2 lines) and price (1 line) must fit their mask boxes at rest; else FAIL, never overlap."""
    return all(f is not None for _, f in text_specs(data, variant).values())


def draw_lines(g, lines, font, off, fill):
    asc, desc = font.getmetrics()
    step = round((asc + desc) * LINE_GAP)
    for i, line in enumerate(lines):
        g.text((0, off + i * step), line, font=font, fill=fill)


def draw_frame(data: dict, variant: str, frame: int, n_frames: int) -> Image.Image:
    """Pure function of the frame index. frame = n_frames - 1 is the settled still (the draft)."""
    if data["motion"].get("recipe", RECIPE_DEFAULT) != RECIPE_DEFAULT:
        return recipes.draw(sys.modules[__name__], data, variant, frame, n_frames)
    th, p, fps = data["theme"], data["product"], data["fps"]
    L = layout(variant)
    tl = timeline(n_frames, fps, data["motion"]["stagger_sec"])

    def prog(key, clamp=False):
        start, dur = tl[key]
        return spring(frame, fps, start, dur, clamp=clamp, cfg=PREMIUM)

    canvas = background_at(th, prog("background", clamp=True))
    d = ImageDraw.Draw(canvas)

    pe = prog("product", clamp=True)            # product: hero, solid, no overshoot
    place_photo(canvas, _photo(p["photo_path"]), L["photo"],
                scale=PRODUCT_SCALE_FROM + (1 - PRODUCT_SCALE_FROM) * pe, dy=round(PRODUCT_TRAVEL * (1 - pe)))

    if variant == "B":
        d.rectangle((0, L["price"][1] - 10, W, L["price"][3] + 10), fill=th["accent"])

    specs = text_specs(data, variant)
    if p.get("badge"):
        bf = _font(data["font_path"], 40)
        bw, bh = L["badge"][2] - L["badge"][0], L["badge"][3] - L["badge"][1]
        rise(canvas, L["badge"], prog("badge", clamp=True), lambda g, off: (
            g.rounded_rectangle((0, off, bw - 1, off + bh - 1), radius=18, fill=th["accent"]),
            g.text((20, off + 12), p["badge"], font=bf, fill="#FFFFFF")))
    name_lines, nf = specs["name"]
    rise(canvas, L["name"], prog("name", clamp=True),
         lambda g, off: draw_lines(g, name_lines, nf, off, th["text"]))
    price_lines, pf = specs["price"]
    pc = "#FFFFFF" if variant == "B" else th["accent"]
    rise(canvas, L["price"], prog("price", clamp=True),
         lambda g, off: draw_lines(g, price_lines, pf, off, pc))
    return canvas


def n_frames_of(data: dict) -> int:
    return round(data["duration_sec"] * data["fps"])


def draw_still(data: dict, variant: str) -> Image.Image:
    n = n_frames_of(data)
    return draw_frame(data, variant, n - 1, n)


# ---------------------------------------------------------------- pipeline
def precheck(data: dict) -> dict:
    p = data["product"]
    checks = {}
    checks["photo_exists"] = "PASS" if Path(p["photo_path"]).is_file() else "FAIL"
    font = _font(data["font_path"], 48)
    text = p["name"] + price_text(p["price_krw"]) + p.get("badge", "")
    checks["hangul_glyphs"] = "FAIL" if missing_glyphs(font, text) else "PASS"
    checks["safe_area"] = "PASS" if all(text_boxes_in_safe(v) for v in "ABC") else "FAIL"
    checks["product_unobstructed"] = "PASS" if all(product_unobstructed(v) for v in "ABC") else "FAIL"
    checks["thirds_alignment"] = "PASS" if all(on_thirds(v) for v in "ABC") else "FAIL"
    checks["text_fits_mask"] = "PASS" if all(text_fits_boxes(data, v) for v in "ABC") else "FAIL"
    checks["grid_8px"] = "PASS" if all(on_grid(v) for v in "ABC") else "FAIL"
    checks["stagger_inside_text_phase"] = "PASS" if timeline_ok(
        n_frames_of(data), data["fps"], data["motion"]["stagger_sec"]) else "FAIL"
    rec = data["motion"].get("recipe", RECIPE_DEFAULT)
    if rec != RECIPE_DEFAULT and checks["photo_exists"] == "PASS" and checks["text_fits_mask"] == "PASS":
        n = n_frames_of(data)
        checks["recipe_settles_by_70pct"] = "PASS" if all(
            recipes.timeline_ok(sys.modules[__name__], data, v, n) for v in "ABC") else "FAIL"
        checks["recipe_decor_clear"] = "PASS" if all(
            recipes.decor_clear(sys.modules[__name__], data, v) for v in "ABC") else "FAIL"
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
        draw_still(data, v).save(path)
        res["drafts"].append({"variant": v, "path": str(path), "sha256": sha256(path)})
    res["status"] = "WAIT_HUMAN_GATE"
    (out / "input_sha256.txt").write_text(input_sha256(data) + "\n", encoding="utf-8")
    return res


def read_approval(path, data: dict, drafts: list[dict]) -> tuple[bool, str | None, str | None, str]:
    """A person writes approval.json:
    {"approved": true, "approver": "<person>", "approver_type": "human",
     "job_id": "...", "task_id": "...", "variant": "B",
     "draft_sha256": "<sha of that draft PNG>", "input_sha256": "<OUT/input_sha256.txt>"}
    Everything must match the current run. approver_type is a declaration, not authentication."""
    if not path or not Path(path).is_file():
        return False, None, None, "no approval file"
    a = json.loads(Path(path).read_text(encoding="utf-8"))
    v, who = a.get("variant"), a.get("approver")
    if a.get("approved") is not True or v not in ("A", "B", "C") or not who:
        return False, v, who, "approval incomplete"
    kind = a.get("approval_kind", "production")
    if kind not in ("production", "test"):
        return False, v, who, "unknown approval_kind"
    if kind == "production" and (a.get("approver_type") != "human" or AI_NAMES.search(str(who))):
        return False, v, who, "production approval is not declared by a human"
    if kind == "production" and not data.get("rights_ref"):
        return False, v, who, "production needs rights_ref (real material rights)"
    if kind == "production" and sha256(Path(data["product"]["photo_path"])) in FIXTURE_SHA256:
        return False, v, who, "production on fixture/synthetic material is refused"
    if a.get("job_id") != data["job_id"] or a.get("task_id") != data["task_id"]:
        return False, v, who, "approval is for another JOB/TASK"
    match = [d for d in drafts if d["variant"] == v]
    if not match or match[0]["sha256"] != a.get("draft_sha256"):
        return False, v, who, "approved draft hash does not match current draft"
    if a.get("input_sha256") != input_sha256(data):
        return False, v, who, "input changed since approval"
    return True, v, who, "ok"


def probe(path: Path) -> dict:
    out = subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-show_streams", "-show_format",
                          "-of", "json", str(path)], check=True, capture_output=True, text=True).stdout
    return json.loads(out)


def qa_indices(n: int) -> list[int]:
    return [math.floor((n - 1) * k) for k in (0.1, 0.5, 0.9)]


def extract_frame(video: Path, index: int, fps: int, dest: Path) -> Path:
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(video), "-vf",
                    f"select=eq(n\\,{index})", "-vframes", "1", str(dest)], check=True)
    return dest


def render_video(data: dict, out: Path, approval) -> dict:
    drafts_res = make_drafts(data, out)   # re-derive drafts so the hash check is against current inputs
    res = base_result(data, "RENDER")
    res["drafts"], res["checks"] = drafts_res["drafts"], drafts_res["checks"]
    if drafts_res["status"] != "WAIT_HUMAN_GATE":
        return res
    ok, v, who, why = read_approval(approval, data, res["drafts"])
    res["gate"] = {"required": True, "approved": ok, "variant": v, "approver": who}
    res["checks"]["human_gate"] = "PASS" if ok else "FAIL"
    kind = json.loads(Path(approval).read_text(encoding="utf-8")).get("approval_kind", "production") if ok else None
    if not ok:
        res["status"] = "WAIT_HUMAN_GATE"
        print(f"HUMAN GATE: {why}", file=sys.stderr)
        return res

    fps, n = data["fps"], n_frames_of(data)
    path = out / f"card_{v}.mp4"
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
           "-s", f"{W}x{H}", "-r", str(fps), "-i", "-", "-an", "-c:v", "libx264",
           "-pix_fmt", "yuv420p", "-preset", "veryfast", "-crf", "18", "-movflags", "+faststart", str(path)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(n):
        proc.stdin.write(draw_frame(data, v, i, n).tobytes())
    proc.stdin.close()
    if proc.wait() != 0:
        res["checks"]["encode"] = "FAIL"
        return res

    info = probe(path)
    vs = [s for s in info["streams"] if s["codec_type"] == "video"][0]
    has_audio = any(s["codec_type"] == "audio" for s in info["streams"])
    dur = float(info["format"]["duration"])
    num, den = vs["r_frame_rate"].split("/")
    frames = int(vs.get("nb_read_frames", -1))
    res["video"] = {"path": str(path), "sha256": sha256(path), "width": vs["width"],
                    "height": vs["height"], "fps": round(int(num) / int(den)),
                    "duration_sec": round(dur, 3), "has_audio": has_audio}
    c = res["checks"]
    c["encode"] = "PASS"
    c["silent"] = "FAIL" if has_audio else "PASS"
    c["size_1080x1920"] = "PASS" if (vs["width"], vs["height"]) == (W, H) else "FAIL"
    c["duration_3_5s"] = "PASS" if 3 - 1e-3 <= dur <= 5 + 1e-3 else "FAIL"   # strict, not the schema's 5.1
    c["frame_count"] = "PASS" if frames == n else "FAIL"
    # what the human saw is what ships: settled frame == approved still, and the 70-100 % hold is frozen
    still = Image.open(out / f"draft_{v}.png").convert("RGB").tobytes()
    c["final_equals_approved_draft"] = "PASS" if draw_frame(data, v, n - 1, n).tobytes() == still else "FAIL"
    hold0 = math.ceil(PHASE["text_end"] * (n - 1))
    c["hold_phase_frozen"] = "PASS" if draw_frame(data, v, hold0, n).tobytes() == still else "FAIL"

    qa = []
    for idx in qa_indices(n):
        f = extract_frame(path, idx, fps, out / f"qa_frame_{idx:04d}.png")
        qa.append({"index": idx, "path": str(f), "sha256": sha256(f)})
    c["qa_frames_decoded"] = "PASS" if len(qa) == 3 else "FAIL"
    # the 90 % frame sits in the frozen hold, so after H.264 it must still look like the approved still
    dec = np.asarray(Image.open(qa[-1]["path"]).convert("RGB"), dtype=np.int16)
    mae = float(np.abs(dec - np.asarray(Image.open(out / f"draft_{v}.png").convert("RGB"), dtype=np.int16)).mean())
    c["decoded_hold_matches_draft"] = "PASS" if mae <= DECODED_MAE_MAX else "FAIL"
    c["production_approval"] = "PASS" if kind == "production" else "SKIP"   # test approvals never ship
    res["status"] = "PASS" if "FAIL" not in c.values() else "FAIL"

    receipt = {
        "revision": REVISION, "job_id": data["job_id"], "task_id": data["task_id"], "attempt": data["attempt"],
        "approval_ref": {"path": str(approval), "sha256": sha256(Path(approval)), "approver": who,
                         "variant": v, "approval_kind": kind},
        "production_ready": kind == "production" and res["status"] == "PASS",
        "input_sha256": input_sha256(data),
        "preview_sha256": [d["sha256"] for d in res["drafts"] if d["variant"] == v][0],
        "frame_indices": [q["index"] for q in qa], "qa_frames": qa, "n_frames": n, "fps": fps,
        "decoded_hold_mae": round(mae, 4), "decoded_mae_max": DECODED_MAE_MAX,
        "material": {"rights_ref": data.get("rights_ref"),
                     "photo_sha256": sha256(Path(data["product"]["photo_path"])),
                     "fixture": sha256(Path(data["product"]["photo_path"])) in FIXTURE_SHA256},
        "recipe": data["motion"].get("recipe", RECIPE_DEFAULT),
        "timeline_start_duration_frames": {k: [round(x, 2) for x in w] for k, w in (
            timeline(n, fps, data["motion"]["stagger_sec"])
            if data["motion"].get("recipe", RECIPE_DEFAULT) == RECIPE_DEFAULT
            else recipes.windows(sys.modules[__name__], data, v, n)).items()},
        "checks": c, "test_scope": "local render of the given input; no publication, no paid call",
        "run_id": res["execution"]["run_id"], "result_uri": str(path), "sha256": res["video"]["sha256"],
        "cost_basis": res["cost"], "status": res["status"],
    }
    (out / "qa_receipt.json").write_text(json.dumps(receipt, ensure_ascii=False, indent=2), encoding="utf-8")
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
