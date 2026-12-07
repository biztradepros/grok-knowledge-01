"""R165 GPT gate table, 10 cases, on the real router and approval code. Run: python3 -m pytest -q factory/video-v1/tests"""
import copy
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import gate  # noqa: E402
import make_fixture  # noqa: E402  (on sys.path via gate)
import render  # noqa: E402
import route  # noqa: E402

A1 = {"sha256": "dc2678b46870341d488f3a1a37f512f8f1810650889e9010025a933feb19400a"}   # R163 NATIVE-A1 RESULT
TEXT = "패딩 상품 모션 카드 에디토리얼 마스크"


def base(**kw):
    return {"job_id": "DF-NEX-VIDEO-FACTORY-V1-R165-20261208", "task_id": "R163-NATIVE-B1", "attempt": 1,
            "mode": "draft", "text": TEXT, "parent_result": A1, **kw}


@pytest.fixture
def db(tmp_path):
    return tmp_path / "claims.sqlite"


@pytest.fixture
def job(tmp_path):
    """input + drafts + (optionally) a human production approval, with fixture or stand-in real material."""
    def make(real: bool, approved: bool):
        photo = tmp_path / "p.png"
        make_fixture.make(photo)
        data = json.loads((gate.ROOT / "skills/winter-padding-motion-card/examples/input.example.json").read_text(encoding="utf-8"))
        if real:                                     # not the fixture bytes + a rights reference
            from PIL import Image
            im = Image.open(photo).convert("RGBA"); im.putpixel((0, 0), (1, 2, 3, 255)); im.save(photo)
            data["rights_ref"] = "test-only rights document id"
        data["product"]["photo_path"] = str(photo)
        inp = tmp_path / "in.json"
        inp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        out = tmp_path / "out"
        req = {"input": str(inp), "out": str(out)}
        if approved:
            d = render.load_input(inp)
            res = render.make_drafts(d, out)
            sha = [x["sha256"] for x in res["drafts"] if x["variant"] == "B"][0]
            ap = tmp_path / "approval.json"
            ap.write_text(json.dumps({"approved": True, "approver": "test-person", "approver_type": "human",
                                      "approval_kind": "production", "job_id": d["job_id"], "task_id": d["task_id"],
                                      "variant": "B", "draft_sha256": sha, "input_sha256": render.input_sha256(d)}))
            req["approval"] = str(ap)
        return req
    return make


def routable_catalog():
    """Copy of the real catalog where INT-WPMC has passed independent reproduction (it has NOT yet)."""
    cat = copy.deepcopy(route.load())
    next(c for c in cat["cards"] if c["id"] == "INT-WPMC")["status"] = "ROUTABLE"
    return cat


def test_1_draft_ready(db):
    r = gate.decide(base(), db=db)
    assert r["verdict"] == "READY_FOR_SYNTHETIC_QA" and r["skill"] == "INT-WPMC" and r["executes"] is False


def test_2_missing_job(db):
    assert gate.decide(base(job_id=""), db=db)["verdict"] == "HOLD_ID"
    assert gate.decide(base(attempt=0), db=db)["verdict"] == "HOLD_ID"


def test_3_production_no_approval(db, job):
    req = base(mode="production", **job(real=True, approved=False))
    assert gate.decide(req, cat=routable_catalog(), db=db)["verdict"] == "HOLD_APPROVAL"


def test_4_fixture_production(db, job):
    req = base(mode="production", **job(real=False, approved=True))
    assert gate.decide(req, cat=routable_catalog(), db=db)["verdict"] == "HOLD_FIXTURE"


def test_5_unlicensed(db):
    for sk in ("G05", "G04"):                       # G05 licence UNKNOWN, G04 no licence file (HOLD_SOURCE)
        assert gate.decide(base(skill=sk), db=db)["verdict"] == "HOLD_SOURCE", sk


def test_6_unpinned(db):
    r = gate.decide(base(skill="C07"), db=db)       # MIT verified, but commit UNKNOWN
    assert r["verdict"] == "HOLD_SOURCE" and "pinned" in r["reason"]


def test_7_ineligible_route(db):
    r = gate.decide(base(mode="production"), db=db)          # real catalog: INT-WPMC is only EVALUATED
    assert r["verdict"] == "HOLD_ROUTE"
    assert gate.decide(base(skill="G02"), db=db)["verdict"] == "HOLD_ROUTE"   # SOURCE_CHECKED < EVALUATED


def test_8_missing_evidence(db, tmp_path):
    assert gate.decide(base(parent_result={}), db=db)["verdict"] == "HOLD_EVIDENCE"
    f = tmp_path / "a1.json"; f.write_text("not the A1 bytes")
    assert gate.decide(base(parent_result={**A1, "path": str(f)}), db=db)["verdict"] == "HOLD_EVIDENCE"


def test_9_duplicate_and_concurrent_single_claim(db):
    assert gate.decide(base(), db=db)["verdict"] == "READY_FOR_SYNTHETIC_QA"
    assert gate.decide(base(), db=db)["verdict"] == "HOLD_DUPLICATE"
    with ThreadPoolExecutor(6) as ex:                         # 24 racers on a fresh key
        got = list(ex.map(lambda _: gate.decide(base(attempt=2), db=db)["verdict"], range(24)))
    assert got.count("READY_FOR_SYNTHETIC_QA") == 1 and got.count("HOLD_DUPLICATE") == 23


def test_10_approved_real_ready_but_not_executed(db, job):
    req = base(mode="production", **job(real=True, approved=True))
    r = gate.decide(req, cat=routable_catalog(), db=db)
    assert r["verdict"] == "READY_FOR_APPROVED_EXECUTION" and r["executes"] is False
    # and with the real catalog today the same request is held: no skill is ROUTABLE yet
    assert gate.decide(base(mode="production", attempt=9, **job(real=True, approved=True)), db=db)["verdict"] == "HOLD_ROUTE"
