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
def test_render_after_approval_silent_4s(job, tmp_path):
    inp, out = job
    data = render.load_input(inp)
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
    end70 = 0.70 * 119
    for k in ("badge", "name", "price"):
        assert abs(tl[k][0] + tl[k][1] - end70) < 1e-6
    assert tl["product"][1] == pytest.approx(0.25 * 119)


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
