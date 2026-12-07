"""Run: python3 -m pytest -q tests   (needs Pillow, jsonschema, ffmpeg/ffprobe)."""
import json
import math
import shutil
import sys
from pathlib import Path

import jsonschema
import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import make_fixture  # noqa: E402
import render  # noqa: E402

OUT_SCHEMA = json.loads((ROOT / "OUTPUT_SCHEMA.json").read_text(encoding="utf-8"))


@pytest.fixture
def job(tmp_path):
    make_fixture.make(tmp_path / "p.png")
    data = json.loads((ROOT / "examples/input.example.json").read_text(encoding="utf-8"))
    data["product"]["photo_path"] = "p.png"
    inp = tmp_path / "in.json"
    inp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return inp, tmp_path / "out"


def approve(tmp_path, res, data, variant="B", **over):
    sha = [d for d in res["drafts"] if d["variant"] == variant][0]["sha256"]
    variant = over.pop("approved_variant", variant)   # B's hash under another variant name
    a = {"approved": True, "approver": "test-person", "approver_type": "human",
         "job_id": data["job_id"], "task_id": data["task_id"], "variant": variant,
         "draft_sha256": sha, "input_sha256": render.input_sha256(data), **over}
    p = tmp_path / "approval.json"
    p.write_text(json.dumps(a), encoding="utf-8")
    return p


def test_input_schema_rejects_bad_duration(job, tmp_path):
    inp, _ = job
    d = json.loads(inp.read_text(encoding="utf-8"))
    d["duration_sec"] = 6
    inp.write_text(json.dumps(d), encoding="utf-8")
    with pytest.raises(jsonschema.ValidationError):
        render.load_input(inp)


def test_drafts_three_variants_wait_gate(job):
    inp, out = job
    res = render.make_drafts(render.load_input(inp), out)
    jsonschema.validate(res, OUT_SCHEMA)
    assert res["status"] == "WAIT_HUMAN_GATE"
    assert [d["variant"] for d in res["drafts"]] == ["A", "B", "C"]
    assert res["video"] is None
    assert set(res["checks"].values()) == {"PASS"}


def test_missing_hangul_glyph_fails(job):
    inp, out = job
    data = render.load_input(inp)
    data["product"]["name"] = "패딩 \U0001F9E5͸"  # emoji + unassigned code point
    res = render.make_drafts(data, out)
    assert res["checks"]["hangul_glyphs"] == "FAIL" and res["status"] == "FAIL"


def test_render_blocked_without_approval(job):
    inp, out = job
    res = render.render_video(render.load_input(inp), out, None)
    jsonschema.validate(res, OUT_SCHEMA)
    assert res["status"] == "WAIT_HUMAN_GATE" and res["video"] is None
    assert not (out / "card_B.mp4").exists()


def test_render_blocked_on_stale_draft_hash(job, tmp_path):
    inp, out = job
    data = render.load_input(inp)
    res = render.make_drafts(data, out)
    appr = approve(tmp_path, res, data, draft_sha256="0" * 64)
    res2 = render.render_video(data, out, appr)
    assert res2["status"] == "WAIT_HUMAN_GATE" and res2["video"] is None


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg missing")
def as_real_material(data, tmp_path):
    """Stand-in for a rights-cleared product photo: not the fixture bytes, with a rights_ref.
    (Still synthetic in fact; only the gate path is exercised.)"""
    from PIL import Image
    im = Image.open(data["product"]["photo_path"]).convert("RGBA")
    im.putpixel((0, 0), (1, 2, 3, 255))
    p = tmp_path / "real.png"
    im.save(p)
    data["product"]["photo_path"] = str(p)
    data["rights_ref"] = "test-only rights document id"
    return data


def test_render_after_approval_silent_4s(job, tmp_path):
    inp, out = job
    data = as_real_material(render.load_input(inp), tmp_path)
    appr = approve(tmp_path, render.make_drafts(data, out), data, "B")
    res = render.render_video(data, out, appr)
    jsonschema.validate(res, OUT_SCHEMA)
    assert res["status"] == "PASS", res["checks"]
    v = res["video"]
    assert (v["width"], v["height"]) == (1080, 1920)
    assert v["has_audio"] is False
    assert 3.9 <= v["duration_sec"] <= 4.1
    for k in ("final_equals_approved_draft", "hold_phase_frozen", "frame_count", "qa_frames_decoded"):
        assert res["checks"][k] == "PASS", k
    rc = json.loads((out / "qa_receipt.json").read_text(encoding="utf-8"))
    assert rc["frame_indices"] == [11, 59, 107]          # floor(119 * [0.1, 0.5, 0.9])
    assert rc["sha256"] == v["sha256"] and rc["input_sha256"] == render.input_sha256(data)
    assert rc["production_ready"] is True and res["checks"]["production_approval"] == "PASS"


def test_product_pixels_not_recolored(job):
    """The photo is only resized: its mean colour must survive in the settled draft."""
    from PIL import Image, ImageStat
    inp, out = job
    data = render.load_input(inp)
    render.make_drafts(data, out)
    src = Image.open(data["product"]["photo_path"]).convert("RGB")
    body = src.crop((300, 400, 500, 700))                       # inside the jacket body
    card = Image.open(out / "draft_A.png").convert("RGB")  # settled still
    x0, y0, x1, y1 = render.layout("A")["photo"]
    r = min((x1 - x0) / src.width, (y1 - y0) / src.height)
    pw, ph = round(src.width * r), round(src.height * r)
    ox, oy = x0 + ((x1 - x0) - pw) // 2, y0 + ((y1 - y0) - ph) // 2
    crop = card.crop((ox + round(300 * r), oy + round(400 * r), ox + round(500 * r), oy + round(700 * r)))
    a, b = ImageStat.Stat(body).mean, ImageStat.Stat(crop).mean
    assert all(abs(x - y) < 6 for x, y in zip(a, b)), (a, b)


# ---------------------------------------------------------------- rev2
@pytest.mark.parametrize("over,why", [
    ({"approver_type": "machine"}, "not human"),
    ({"approval_kind": "maybe"}, "unknown kind"),
    ({"approver": "claude-auto"}, "ai name"),
    ({"task_id": "R159-X"}, "other task"),
    ({"approved_variant": "A"}, "variant/hash mismatch"),
])
def test_bad_approvals_refused(job, tmp_path, over, why):
    inp, out = job
    data = render.load_input(inp)
    appr = approve(tmp_path, render.make_drafts(data, out), data, "B", **over)
    res = render.render_video(data, out, appr)
    assert res["status"] == "WAIT_HUMAN_GATE" and res["video"] is None, why


def test_input_change_invalidates_approval(job, tmp_path):
    inp, out = job
    data = render.load_input(inp)
    appr = approve(tmp_path, render.make_drafts(data, out), data, "B")
    data["duration_sec"] = 5            # still B is identical, only the input hash changes
    res = render.render_video(data, out, appr)
    assert res["drafts"][1]["sha256"] == json.loads(appr.read_text())["draft_sha256"]
    assert res["status"] == "WAIT_HUMAN_GATE" and res["video"] is None


def test_spring_matches_remotion_default():
    # remotion.dev/docs/spring shows 1.104 at frame 14 with the default config (fps 30)
    assert abs(render.spring_raw(14 / 30, 100, 10, 1) - 1.104) < 0.001
    assert render.spring(5, 30, 10, 20) == 0.0                 # before delay
    assert render.spring(40, 30, 10, 20) == 1.0                # snapped after its window
    assert render.spring(25, 30, 10, 20, clamp=True) <= 1.0


def test_timeline_order_and_phases():
    tl = render.timeline(120, 30, 0.15)
    starts = [tl[k][0] for k in ("badge", "name", "price")]
    assert starts == sorted(starts) and starts[1] - starts[0] == 4 and starts[2] - starts[1] == 4  # 0.15 s @30fps
    for k in ("badge", "name", "price"):
        assert 0.35 * 30 <= tl[k][1] <= 0.6 * 30                       # Premium 350-600 ms entries
        assert tl[k][0] + tl[k][1] <= 0.70 * 119                        # done before the hold
    assert tl["product"][1] == pytest.approx(0.25 * 119)
    assert render.timeline_ok(72, 24, 0.15) and render.timeline_ok(150, 30, 0.3)


@pytest.mark.parametrize("dur,fps", [(3, 24), (5, 30)])
def test_edges_hold_and_entry(job, dur, fps):
    inp, out = job
    data = render.load_input(inp)
    data["duration_sec"], data["fps"] = dur, fps
    n = render.n_frames_of(data)
    still = render.draw_still(data, "A").tobytes()
    hold0 = math.ceil(0.70 * (n - 1))
    assert render.draw_frame(data, "A", hold0, n).tobytes() == still
    assert render.draw_frame(data, "A", 0, n).tobytes() != still          # it does move
    # nothing of the text is on screen at frame 0 (it rises from a mask, no fade)
    first = render.draw_frame(data, "A", 0, n)
    nb = render.layout("A")["name"]
    plain = render.background_at(data["theme"], 0.0).crop(nb)
    assert first.crop(nb).tobytes() == plain.tobytes()


def test_background_drift_only_background(job):
    inp, out = job
    data = render.load_input(inp)
    a, b = render.background_at(data["theme"], 0.0), render.background_at(data["theme"], 1.0)
    assert a.size == b.size == (1080, 1920) and a.tobytes() != b.tobytes()


def test_frames_are_pure(job):
    inp, _ = job
    data = render.load_input(inp)
    assert render.draw_frame(data, "C", 37, 120).tobytes() == render.draw_frame(data, "C", 37, 120).tobytes()


# ---------------------------------------------------------------- rev3 (R162 V0.3)
LONG = "여성 롱 덕다운 후드 패딩 점퍼 프리미엄"          # 21 chars, R161-D long-name C case


def test_long_name_c_wraps_without_overlap(job):
    inp, out = job
    data = render.load_input(inp)
    data["product"]["name"] = LONG
    res = render.make_drafts(data, out)
    assert res["status"] == "WAIT_HUMAN_GATE", res["checks"]
    for v in "ABC":
        lines, f = render.text_specs(data, v)["name"]
        assert f is not None and 1 <= len(lines) <= 2
        assert " ".join(lines) == LONG                     # wrapped on spaces only, nothing lost
        L = render.layout(v)
        assert all(f.getlength(l) <= L["name"][2] - L["name"][0] for l in lines)
        assert render.block_height(f, len(lines)) <= L["name"][3] - L["name"][1]
    # pixels: nothing drawn by text into the photo box of C beyond what the photo itself draws
    still = render.draw_still(data, "C")
    data2 = json.loads(json.dumps(data)); data2["product"]["name"] = "가"
    render._specs.cache_clear()
    assert still.crop(render.layout("C")["photo"]).tobytes() == \
        render.draw_still(data2, "C").crop(render.layout("C")["photo"]).tobytes()


def test_name_that_cannot_fit_fails_not_overlaps(job):
    inp, out = job
    data = render.load_input(inp)
    data["product"]["name"] = "가" * 24                  # one 24-char word, no space to wrap on
    data["font_path"] = data["font_path"]
    render._specs.cache_clear()
    res = render.make_drafts(data, out)
    # either it fits by character breaking within 2 lines, or the precheck fails; never overlap
    ok = all(render.text_fits_boxes(data, v) for v in "ABC")
    assert (res["status"] == "WAIT_HUMAN_GATE") == ok


def test_grid_and_safe_zone_percentages():
    assert all(render.on_grid(v) for v in "ABC")
    s = render.SAFE
    assert 0.12 <= s["top"] / 1920 <= 0.14
    assert 0.18 <= (1920 - s["bottom"]) / 1920 <= 0.20
    assert s["left"] / 1080 >= 0.06


def test_premium_no_overshoot(job):
    inp, _ = job
    data = render.load_input(inp)
    n = render.n_frames_of(data)
    tl = render.timeline(n, data["fps"], 0.15)
    for k in ("product", "background", "badge", "name", "price"):
        st, du = tl[k]
        vals = [render.spring(f, data["fps"], st, du, cfg=render.PREMIUM) for f in range(n)]
        assert max(vals) <= 1.0 + 1e-12, k                                 # 0 % overshoot
        assert all(b >= a - 1e-12 for a, b in zip(vals, vals[1:])), k      # never reverses


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg missing")
def test_test_approval_never_production_ready(job, tmp_path):
    inp, out = job
    data = render.load_input(inp)
    appr = approve(tmp_path, render.make_drafts(data, out), data, "A",
                   approval_kind="test", approver="claude-test-run", approver_type="test")
    res = render.render_video(data, out, appr)
    assert res["status"] == "PASS" and res["checks"]["production_approval"] == "SKIP"
    rc = json.loads((out / "qa_receipt.json").read_text(encoding="utf-8"))
    assert rc["production_ready"] is False and rc["approval_ref"]["approval_kind"] == "test"


def test_production_needs_human(job, tmp_path):
    inp, out = job
    data = render.load_input(inp)
    appr = approve(tmp_path, render.make_drafts(data, out), data, "A",
                   approval_kind="production", approver="claude-test-run", approver_type="test")
    assert render.render_video(data, out, appr)["status"] == "WAIT_HUMAN_GATE"


# ---------------------------------------------------------------- rev4 (R163 recipes)
import numpy as np  # noqa: E402
import recipes  # noqa: E402

RECIPES = {"editorial_mask": (4, 30), "spotlight_sweep": (5, 30), "runway_cutout": (3, 24)}


def _recipe(inp, rec, name=None):
    data = render.load_input(inp)
    data["motion"]["recipe"] = rec
    data["duration_sec"], data["fps"] = RECIPES[rec]
    if name:
        data["product"]["name"] = name
    return data


def test_recipe_spring_has_no_overshoot():
    def peak(cfg):
        return max(render.spring_raw(f / 30, cfg["stiffness"], cfg["damping"], cfg["mass"])
                   for f in range(120))
    assert peak(recipes.RECIPE_SPRING) <= 1.0 + 1e-9               # what the recipes use
    assert 1.05 < peak(recipes.NOTEBOOK_SPRING) < 1.10             # brief's 14/120 overshoots ~7 %


def test_default_path_is_v03(job):
    inp, _ = job
    data = render.load_input(inp)
    assert "recipe" not in data["motion"]                        # no default injected: V0.3 hashes hold
    h = render.input_sha256(data)
    explicit = json.loads(json.dumps(data)); explicit["motion"]["recipe"] = "v03"
    n = render.n_frames_of(data)
    for f in (0, n // 3, n - 1):
        assert render.draw_frame(data, "B", f, n).tobytes() == render.draw_frame(explicit, "B", f, n).tobytes()
    assert render.input_sha256(data) == h


@pytest.mark.parametrize("rec", list(RECIPES))
def test_recipe_drafts_pass_and_hold_frozen(job, rec):
    inp, out = job
    data = _recipe(inp, rec)
    res = render.make_drafts(data, out)
    assert res["status"] == "WAIT_HUMAN_GATE", res["checks"]
    assert res["checks"]["recipe_settles_by_70pct"] == res["checks"]["recipe_decor_clear"] == "PASS"
    assert recipes.RECIPES[rec]["bg_max"] <= render.BG_DRIFT
    n = render.n_frames_of(data)
    hold0 = math.ceil(0.70 * (n - 1))
    for v in "ABC":
        still = render.draw_still(data, v).tobytes()
        assert render.draw_frame(data, v, hold0, n).tobytes() == still
        assert render.draw_frame(data, v, 0, n).tobytes() != still


@pytest.mark.parametrize("rec", list(RECIPES))
def test_recipe_product_never_moves_or_recolours(job, rec):
    """Every opaque product pixel is either hidden or exactly its rest value; the revealed set
    only grows, and the still shows all of it unchanged."""
    inp, _ = job
    data = _recipe(inp, rec)
    n = render.n_frames_of(data)
    L = render.layout("A")
    rest = recipes._product_layer(id(render), data["product"]["photo_path"], tuple(L["photo"]))
    opaque = np.asarray(rest.getchannel("A")) == 255
    ref = np.asarray(rest.convert("RGB"))
    prev = None
    for f in range(0, math.ceil(0.70 * (n - 1)) + 1, 2):
        img = np.asarray(render.draw_frame(data, "A", f, n).convert("RGB"))
        shown = np.all(img == ref, axis=2) & opaque
        if prev is not None:
            assert not (prev & ~shown).any(), f                   # nothing once shown is lost or moved
        prev = shown
    assert prev[opaque].all()


@pytest.mark.parametrize("rec", list(RECIPES))
def test_recipe_long_name_all_variants(job, rec):
    inp, out = job
    data = _recipe(inp, rec, LONG)
    res = render.make_drafts(data, out)
    assert res["status"] == "WAIT_HUMAN_GATE", res["checks"]
    for v in "ABC":
        assert recipes.decor_clear(render, data, v) and recipes.timeline_ok(render, data, v, render.n_frames_of(data))


def test_recipe_change_invalidates_approval(job, tmp_path):
    inp, out = job
    data = render.load_input(inp)
    appr = approve(tmp_path, render.make_drafts(data, out), data, "B")
    data["motion"]["recipe"] = "editorial_mask"
    res = render.render_video(data, out, appr)
    assert res["status"] == "WAIT_HUMAN_GATE" and res["video"] is None


def test_unknown_recipe_rejected(job):
    inp, _ = job
    d = json.loads(inp.read_text(encoding="utf-8"))
    d.setdefault("motion", {})["recipe"] = "parallax_3d"
    inp.write_text(json.dumps(d), encoding="utf-8")
    with pytest.raises(jsonschema.ValidationError):
        render.load_input(inp)


@pytest.mark.parametrize("rec", list(RECIPES))
def test_recipe_every_frame_draws(job, rec):
    """Regression (R163 matrix): sub-pixel progress once made a -1 px wide ribbon crash PIL.
    Draw every frame of the moving part, all three variants."""
    inp, _ = job
    data = _recipe(inp, rec)
    n = render.n_frames_of(data)
    for v in "ABC":
        for f in range(math.ceil(0.70 * (n - 1)) + 1):
            assert render.draw_frame(data, v, f, n).size == (1080, 1920)



# ---------------------------------------------------------------- rev5 (R165 V1 gate)
@pytest.mark.parametrize("real,rights,why", [
    (False, True, "fixture bytes with a rights_ref"),
    (True, False, "real-looking photo without rights_ref"),
    (False, False, "fixture without anything"),
])
def test_production_refused_without_real_material(job, tmp_path, real, rights, why):
    inp, out = job
    data = render.load_input(inp)
    if real:
        data = as_real_material(data, tmp_path)
    if rights:
        data["rights_ref"] = "doc"
    elif "rights_ref" in data:
        del data["rights_ref"]
    appr = approve(tmp_path, render.make_drafts(data, out), data, "B")      # human, production kind
    res = render.render_video(data, out, appr)
    assert res["status"] == "WAIT_HUMAN_GATE" and res["video"] is None, why


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg missing")
def test_decoded_hold_within_tolerance_and_material_recorded(job, tmp_path):
    inp, out = job
    data = _recipe(inp, "runway_cutout")
    appr = approve(tmp_path, render.make_drafts(data, out), data, "C",
                   approval_kind="test", approver="matrix-harness", approver_type="machine")
    res = render.render_video(data, out, appr)
    assert res["status"] == "PASS" and res["checks"]["decoded_hold_matches_draft"] == "PASS"
    rc = json.loads((out / "qa_receipt.json").read_text(encoding="utf-8"))
    assert 0 < rc["decoded_hold_mae"] <= render.DECODED_MAE_MAX            # lossy, but close
    assert rc["material"]["fixture"] is True and rc["production_ready"] is False
