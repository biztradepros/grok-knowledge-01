"""R163 advanced motion recipes on the existing Pillow + FFmpeg engine (revision 4).

Source: Gemini NATIVE-A1 RESULT.json (sha256 dc2678b4...) SKILL_BRIEF, labelled DESIGN_PROPOSAL there.
  FASHION-R163-01  editorial_mask    hairline rule, vertical soft clip on the product, inset badge,
                                     baseline-clip text with a 3-frame stagger
  FASHION-R163-02  spotlight_sweep   radial backdrop glow, diagonal product reveal, horizontal sweep
                                     on badge + name, price ribbon wipe
  FASHION-R163-03  runway_cutout     inset frame opening around the product, editorial frame line,
                                     text column stagger, price with a damped cubic settle

Only the reveal changes. Every guard of V0.3 stays:
  * the product photo is pasted at its rest size and place; it is revealed only through an alpha
    mask (no scale, move, recolour, crop or filter);
  * the background plate is the only layer that scales (<= recipe max, never above 1.05);
  * the same A/B/C layouts and text boxes, the same wrap / FAIL rule for long names;
  * every element is settled by 70 % of the timeline, so 70-100 % equals the approved still;
  * frames are pure functions of the frame index.

Deviation from the brief, on purpose: the notebook value spring(damping 14, stiffness 120)
overshoots by about 7 %. V0.3's premium guard forbids overshoot, so stiffness 120 is kept and
damping is raised to critical (2*sqrt(120) = 21.9). Test: test_recipe_spring_has_no_overshoot.
"""
from __future__ import annotations

import math
from functools import lru_cache

import numpy as np
from PIL import Image, ImageDraw

STAGGER_FRAMES = 3            # brief: 3-frame offset (0.1 s at 30 fps, 0.125 s at 24 fps)
SOFT = 48                     # soft mask edge in px
RECIPE_SPRING = {"stiffness": 120.0, "damping": 2 * math.sqrt(120.0), "mass": 1.0}
NOTEBOOK_SPRING = {"stiffness": 120.0, "damping": 14.0, "mass": 1.0}   # kept for the record / test

# fractions of the last frame index. bg_max <= 1.05.
RECIPES = {
    "editorial_mask": {
        "id": "FASHION-R163-01", "suggest": "3.5-4.0s / 30fps", "bg_max": 1.03,
        "bg": (0.00, 0.38), "product": (0.00, 0.38), "decor": (0.20, 0.48), "badge": (0.20, 0.48),
        "text": (0.32, 0.70), "price": None,
    },
    "spotlight_sweep": {
        "id": "FASHION-R163-02", "suggest": "4.0-5.0s / 30fps", "bg_max": 1.05,
        "bg": (0.00, 0.42), "product": (0.00, 0.42), "decor": (0.42, 0.70), "badge": (0.25, 0.55),
        "text": (0.25, 0.55), "price": (0.42, 0.70),
    },
    "runway_cutout": {
        "id": "FASHION-R163-03", "suggest": "3.0-4.0s / 24fps", "bg_max": 1.04,
        "bg": (0.00, 0.36), "product": (0.00, 0.36), "decor": (0.00, 0.36), "badge": (0.28, 0.56),
        "text": (0.28, 0.56), "price": (0.45, 0.70),
    },
}


def ease_out_cubic(p: float) -> float:
    p = min(max(p, 0.0), 1.0)
    return 1 - (1 - p) ** 3


# ---------------------------------------------------------------- timing
def windows(R, data: dict, variant: str, n: int) -> dict:
    """(start_frame, duration_frames) per element; text lines get the 3-frame stagger inside
    the text window, and the last line ends exactly at the window end."""
    spec, last = RECIPES[data["motion"]["recipe"]], n - 1
    w = {k: (spec[k][0] * last, (spec[k][1] - spec[k][0]) * last)
         for k in ("bg", "product", "decor", "badge") if spec[k]}
    lines = [f"name{i}" for i in range(len(R.text_specs(data, variant)["name"][0]))]
    if spec["price"] is None:
        lines.append("price")
    else:
        w["price"] = (spec["price"][0] * last, (spec["price"][1] - spec["price"][0]) * last)
    t0, t1 = spec["text"][0] * last, spec["text"][1] * last
    dur = t1 - t0 - STAGGER_FRAMES * (len(lines) - 1)
    for i, key in enumerate(lines):
        w[key] = (t0 + i * STAGGER_FRAMES, dur)
    return w


def timeline_ok(R, data: dict, variant: str, n: int) -> bool:
    end70 = 0.70 * (n - 1)
    w = windows(R, data, variant, n)
    return all(s + d <= end70 + 1e-9 and d >= STAGGER_FRAMES for s, d in w.values()) \
        and RECIPES[data["motion"]["recipe"]]["bg_max"] <= R.BG_DRIFT + 1e-9


def _p(R, w, key, frame, fps, cubic=False):
    s, d = w[key]
    if cubic:
        return 1.0 if frame >= s + d else ease_out_cubic((frame - s) / d) if frame > s else 0.0
    return R.spring(frame, fps, s, d, clamp=True, cfg=RECIPE_SPRING)


# ---------------------------------------------------------------- geometry
def photo_rect(R, data: dict, variant: str):
    """Where the photo sits at rest (same arithmetic as render.place_photo with scale 1, dy 0)."""
    ph = R._photo(data["product"]["photo_path"])
    x0, y0, x1, y1 = R.layout(variant)["photo"]
    bw, bh = x1 - x0, y1 - y0
    r = min(bw / ph.width, bh / ph.height)
    pw, phh = max(1, round(ph.width * r)), max(1, round(ph.height * r))
    px, py = x0 + (bw - pw) // 2, y0 + (bh - phh) // 2
    return (px, py, px + pw, py + phh)


def decor_rect(R, data: dict, variant: str):
    """The one decorative element a recipe adds, as a box (for the no-overlap precheck)."""
    rec, L = data["motion"]["recipe"], R.layout(variant)
    if rec == "editorial_mask":                       # hairline rule in a gap, never on the product
        if variant == "A":
            return (L["name"][0], 1248, L["name"][2], 1250)
        if variant == "B":
            return (L["name"][0], 1104, L["name"][2], 1106)
        return (L["price"][0], L["price"][3] + 16, L["price"][2], L["price"][3] + 18)
    if rec == "spotlight_sweep":                      # price ribbon
        if variant == "B":
            return (0, L["price"][1] - 10, R.W, L["price"][3] + 10)
        x0, y0, x1, y1 = L["price"]                   # inner padding so the price never touches the edge
        return (max(0, x0 - 16), y0 - 6, x1 + 16, y1 + 6)
    x0, y0, x1, y1 = photo_rect(R, data, variant)     # runway: editorial frame around the product
    return (max(0, x0 - 16), max(0, y0 - 16), min(R.W, x1 + 16), min(R.H, y1 + 16))


def decor_clear(R, data: dict, variant: str) -> bool:
    """Decoration stays off the text boxes; rule and frame stay off the product itself."""
    L, d = R.layout(variant), decor_rect(R, data, variant)
    rec = data["motion"]["recipe"]
    others = [L["name"], L["badge"]] + ([] if rec == "spotlight_sweep" else [L["price"]])
    if any(R.overlaps(d, b) for b in others):
        return False
    if rec == "editorial_mask" and R.overlaps(d, photo_rect(R, data, variant)):
        return False
    if rec == "runway_cutout":                        # the frame line itself (2 px) must not touch the photo
        p = photo_rect(R, data, variant)
        return d[0] < p[0] and d[1] < p[1] and d[2] > p[2] and d[3] > p[3]
    return True


# ---------------------------------------------------------------- masks (numpy, float 0..1)
def _wipe(size, box, p, axis):
    """Soft-edge wipe inside box. axis: 'down', 'right', 'diag'. p=1 -> fully open."""
    x0, y0, x1, y1 = box
    yy, xx = np.mgrid[0:size[1], 0:size[0]].astype(np.float32)
    if axis == "down":
        u, length = yy - y0, y1 - y0
    elif axis == "right":
        u, length = xx - x0, x1 - x0
    else:
        u, length = (xx - x0) + (yy - y0), (x1 - x0) + (y1 - y0)
    edge = -SOFT + p * (length + 2 * SOFT)
    return np.clip((edge - u) / SOFT, 0.0, 1.0)


def _inset(size, box, p, horizontal_only=False):
    x0, y0, x1, y1 = box
    cx, cy, hw, hh = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2
    yy, xx = np.mgrid[0:size[1], 0:size[0]].astype(np.float32)
    dx = (hw + SOFT) * p - np.abs(xx - cx)
    dy = np.full_like(dx, SOFT) if horizontal_only else (hh + SOFT) * p - np.abs(yy - cy)
    return np.clip(np.minimum(dx, dy) / SOFT, 0.0, 1.0)


def _reveal(canvas: Image.Image, layer: Image.Image, box, p: float, kind: str, **kw):
    """Composite an RGBA rest layer through a reveal mask limited to box. p>=1 pastes it plainly,
    so the settled frame is exactly the rest layer (no mask arithmetic left in the still)."""
    if p <= 0:
        return
    x0, y0, x1, y1 = [int(v) for v in box]
    x0, y0, x1, y1 = max(0, x0 - SOFT), max(0, y0 - SOFT), min(canvas.width, x1 + SOFT), min(canvas.height, y1 + SOFT)
    tile = layer.crop((x0, y0, x1, y1))
    if p >= 1:
        canvas.paste(tile, (x0, y0), tile)
        return
    local = (box[0] - x0, box[1] - y0, box[2] - x0, box[3] - y0)
    size = (x1 - x0, y1 - y0)
    m = _inset(size, local, p, **kw) if kind.startswith("inset") else _wipe(size, local, p, kind)
    a = np.asarray(tile.getchannel("A"), dtype=np.float32) * m
    tile.putalpha(Image.fromarray(np.round(a).astype(np.uint8)))
    canvas.paste(tile, (x0, y0), tile)


# ---------------------------------------------------------------- rest layers (cached)
@lru_cache(maxsize=16)
def _product_layer(R_id, photo_path: str, box: tuple):
    R = _MODS[R_id]
    layer = Image.new("RGBA", (R.W, R.H), (0, 0, 0, 0))
    R.place_photo(layer, R._photo(photo_path), box)
    return layer


@lru_cache(maxsize=8)
def _glow(R_id, rect: tuple):
    """Soft radial light behind the product (background only, so the product is never tinted)."""
    R = _MODS[R_id]
    cx, cy = (rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2
    rad = 0.75 * math.hypot(rect[2] - rect[0], rect[3] - rect[1]) / 2
    yy, xx = np.mgrid[0:R.H, 0:R.W].astype(np.float32)
    k = np.clip(1 - np.hypot(xx - cx, yy - cy) / rad, 0, 1) ** 2
    layer = Image.new("RGBA", (R.W, R.H), (255, 255, 255, 0))
    layer.putalpha(Image.fromarray(np.round(110 * k).astype(np.uint8)))
    return layer


_MODS: dict = {}


# ---------------------------------------------------------------- frame
def draw(R, data: dict, variant: str, frame: int, n: int) -> Image.Image:
    _MODS[id(R)] = R
    rec, th, p, fps = data["motion"]["recipe"], data["theme"], data["product"], data["fps"]
    spec, L = RECIPES[rec], R.layout(variant)
    w = windows(R, data, variant, n)

    pb = _p(R, w, "bg", frame, fps)
    canvas = R.background_at(th, pb * (spec["bg_max"] - 1) / (R.BG_DRIFT - 1))
    prect = photo_rect(R, data, variant)
    if rec == "spotlight_sweep":
        glow = _glow(id(R), prect)
        canvas.paste(glow, (0, 0), glow)

    # product: rest layer through a mask only
    pp = _p(R, w, "product", frame, fps)
    kind = {"editorial_mask": "down", "spotlight_sweep": "diag", "runway_cutout": "inset"}[rec]
    _reveal(canvas, _product_layer(id(R), p["photo_path"], tuple(L["photo"])), prect, pp, kind)

    d = ImageDraw.Draw(canvas)
    dec = decor_rect(R, data, variant)
    pd = _p(R, w, "decor", frame, fps)
    if rec == "editorial_mask" and round((dec[2] - dec[0]) * pd) >= 1:     # rule draws left to right
        d.rectangle((dec[0], dec[1], dec[0] + round((dec[2] - dec[0]) * pd) - 1, dec[3] - 1), fill=th["accent"])
    if rec == "runway_cutout":                                  # frame grows from the centre
        cx, cy = (dec[0] + dec[2]) / 2, (dec[1] + dec[3]) / 2
        hw, hh = (dec[2] - dec[0]) / 2 * pd, (dec[3] - dec[1]) / 2 * pd
        box = (round(cx - hw), round(cy - hh), round(cx + hw) - 1, round(cy + hh) - 1)
        if box[2] - box[0] >= 4 and box[3] - box[1] >= 4:      # PIL needs x1>=x0; 2 px outline
            d.rectangle(box, outline=th["accent"], width=2)
    ribbon = rec == "spotlight_sweep" or variant == "B"
    if ribbon:                                                  # price ribbon / B price bar wipes in
        rb = decor_rect(R, dict(data, motion={**data["motion"], "recipe": "spotlight_sweep"}), variant)
        pr = _p(R, w, "decor" if rec == "spotlight_sweep" else "price", frame, fps)
        wpx = round((rb[2] - rb[0]) * pr)
        if wpx >= 1:
            d.rectangle((rb[0], rb[1], rb[0] + wpx - 1, rb[3] - 1), fill=th["accent"])

    specs = R.text_specs(data, variant)
    if p.get("badge"):
        bx0, by0, bx1, by1 = L["badge"]
        bf = R._font(data["font_path"], 40)
        layer = Image.new("RGBA", (R.W, R.H), (0, 0, 0, 0))
        g = ImageDraw.Draw(layer)
        g.rounded_rectangle((bx0, by0, bx1 - 1, by1 - 1), radius=18, fill=th["accent"])
        g.text((bx0 + 20, by0 + 12), p["badge"], font=bf, fill="#FFFFFF")
        pbd = _p(R, w, "badge", frame, fps)
        if rec == "editorial_mask":
            _reveal(canvas, layer, L["badge"], pbd, "inset", horizontal_only=True)
        elif rec == "spotlight_sweep":
            _reveal(canvas, layer, L["badge"], pbd, "right")
        else:
            R.rise(canvas, L["badge"], pbd, lambda g2, off: (
                g2.rounded_rectangle((0, off, bx1 - bx0 - 1, off + by1 - by0 - 1), radius=18, fill=th["accent"]),
                g2.text((20, off + 12), p["badge"], font=bf, fill="#FFFFFF")))

    name_lines, nf = specs["name"]
    asc, desc = nf.getmetrics()
    step = round((asc + desc) * R.LINE_GAP)
    nx0, ny0, nx1, ny1 = L["name"]
    for i, line in enumerate(name_lines):
        lb = (nx0, ny0 + i * step, nx1, min(ny1, ny0 + i * step + asc + desc))
        pl = _p(R, w, f"name{i}", frame, fps)
        if rec == "spotlight_sweep":
            layer = Image.new("RGBA", (R.W, R.H), (0, 0, 0, 0))
            ImageDraw.Draw(layer).text((lb[0], lb[1]), line, font=nf, fill=th["text"])
            _reveal(canvas, layer, lb, pl, "right")
        else:
            R.rise(canvas, lb, pl, lambda g2, off, s=line: g2.text((0, off), s, font=nf, fill=th["text"]))

    price_lines, pf = specs["price"]
    pc = "#FFFFFF" if ribbon else th["accent"]
    pp2 = _p(R, w, "price", frame, fps, cubic=rec != "editorial_mask")
    R.rise(canvas, L["price"], pp2, lambda g2, off: R.draw_lines(g2, price_lines, pf, off, pc))
    return canvas
