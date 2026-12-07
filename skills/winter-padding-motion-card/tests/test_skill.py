"""Run: python3 -m pytest -q tests   (needs Pillow, jsonschema, ffmpeg/ffprobe)."""
import json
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


def approve(tmp_path, res, variant="B", **over):
    sha = [d for d in res["drafts"] if d["variant"] == variant][0]["sha256"]
    a = {"approved": True, "variant": variant, "approver": "human-test", "draft_sha256": sha, **over}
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
    appr = approve(tmp_path, res, draft_sha256="0" * 64)
    res2 = render.render_video(data, out, appr)
    assert res2["status"] == "WAIT_HUMAN_GATE" and res2["video"] is None


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg missing")
def test_render_after_approval_silent_4s(job, tmp_path):
    inp, out = job
    data = render.load_input(inp)
    appr = approve(tmp_path, render.make_drafts(data, out), "B")
    res = render.render_video(data, out, appr)
    jsonschema.validate(res, OUT_SCHEMA)
    assert res["status"] == "PASS", res["checks"]
    v = res["video"]
    assert (v["width"], v["height"]) == (1080, 1920)
    assert v["has_audio"] is False
    assert 3.9 <= v["duration_sec"] <= 4.1
    assert res["checks"]["final_equals_approved_draft"] == "PASS"


def test_product_pixels_not_recolored(job):
    """The photo is only resized: its mean colour must survive in the settled draft."""
    from PIL import Image, ImageStat
    inp, out = job
    data = render.load_input(inp)
    render.make_drafts(data, out)
    src = Image.open(data["product"]["photo_path"]).convert("RGB")
    body = src.crop((300, 400, 500, 700))                       # inside the jacket body
    card = Image.open(out / "draft_A.png").convert("RGB")
    x0, y0, x1, y1 = render.layout("A")["photo"]
    r = min((x1 - x0) / src.width, (y1 - y0) / src.height)
    pw, ph = round(src.width * r), round(src.height * r)
    ox, oy = x0 + ((x1 - x0) - pw) // 2, y0 + ((y1 - y0) - ph) // 2
    crop = card.crop((ox + round(300 * r), oy + round(400 * r), ox + round(500 * r), oy + round(700 * r)))
    a, b = ImageStat.Stat(body).mean, ImageStat.Stat(crop).mean
    assert all(abs(x - y) < 6 for x, y in zip(a, b)), (a, b)
