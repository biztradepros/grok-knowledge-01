import copy
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import route  # noqa: E402

CAT = route.load()


def card(call_no):
    return copy.deepcopy(next(c for c in CAT["cards"] if c["call_no"] == call_no))


def with_cards(*cards):
    return {"cards": list(cards)}


def test_catalog_passes_intake_gate():
    assert route.validate(CAT) == []


def test_r162_index_fully_carded():
    ids = {c["id"] for c in CAT["cards"]}
    assert {f"C0{i}" for i in range(1, 8)} | {f"G0{i}" for i in range(1, 8)} <= ids


def test_gate_rejects_duplicate_source():
    a, b = card("MOT-STY-001"), card("MOT-STY-001")
    b["call_no"], b["id"] = "MOT-STY-099", "C99"
    assert any("중복 url" in e for e in route.validate(with_cards(a, b)))


def test_gate_rejects_unverified_license_promotion():
    c = card("MOT-EDIT-001")       # G05: license still UNKNOWN (G02 was verified in R163)
    c["status"] = "SOURCE_CHECKED"
    assert any("라이선스 미확인" in e for e in route.validate(with_cards(c)))


def test_gate_rejects_evaluated_without_commit_or_tests():
    c = card("MOT-EASE-001")
    c["status"], c["evidence"]["tests"] = "EVALUATED", "NONE"
    errs = route.validate(with_cards(c))
    assert any("고정 커밋" in e for e in errs) and any("시험 증거" in e for e in errs)


def test_gate_production_needs_human_and_ai_cannot_self_approve():
    c = card("MOT-RENDER-003")
    c["status"] = "PRODUCTION"
    assert any("사람 승인" in e for e in route.validate(with_cards(c)))
    c["status"], c["human_approved"] = "EVALUATED", True
    assert any("PRODUCTION 에만" in e for e in route.validate(with_cards(c)))


def test_gate_proprietary_must_be_hold():
    c = card("MOT-DIR-003")
    c["status"] = "SOURCE_CHECKED"
    assert any("HOLD_SOURCE" in e for e in route.validate(with_cards(c)))


def test_hold_source_never_routed_in_any_mode():
    for mode in route.MODES:
        r = route.route("연출 디렉션 검수 qa", mode=mode, cat=CAT)
        assert "MOT-DIR-003" not in {p["call_no"] for p in r["picks"]}
        assert any(e["call_no"] == "MOT-DIR-003" for e in r["excluded"])


def test_draft_routes_padding_request_to_internal_skill_only():
    r = route.route("여성 패딩 상품 숏폼 카드, 순차 등장 마스크, 한글, 렌더", "draft", {"pillow-ffmpeg"}, cat=CAT)
    assert r["plan"] and all(x["call_no"] == "MOT-RENDER-003" for x in r["plan"])
    assert r["load_only"] == ["skills/winter-padding-motion-card/SKILL.md"]
    assert all(p["license_use"] in ("code", "principles") for p in r["picks"])


def test_production_has_nothing_yet_and_asks_promotion_not_scout():
    r = route.route("패딩 상품 카드 렌더", "production", cat=CAT)
    assert r["picks"] == [] and "MOT-RENDER-003" in r["promote_candidates"]
    assert r["next"].startswith("승격 심사")


def test_research_reads_unknown_license_but_flags_it():
    r = route.route("샷 레시피와 카메라 무브, 이징", "research", cat=CAT)
    assert r["plan"][0]["call_no"] == "MOT-SHOT-002"
    assert "흡수 금지" in r["note"]


def test_pipeline_one_book_per_stage_when_possible():
    r = route.route("스토리보드 샷, 이징 순차, 렌더", "research", cat=CAT)
    chosen = [x["call_no"] for x in r["plan"] if x["call_no"]]
    assert len(chosen) == len(set(chosen))


def test_unknown_request_is_not_reported_as_covered():
    r = route.route("3D 파티클 물리 시뮬레이션", cat=CAT)
    assert r["next"].startswith("분류 불가")


def test_stars_only_break_ties():
    a, b = card("MOT-EASE-001"), card("MOT-EASE-001")
    b["source"]["stars"] = 10 ** 6
    intent = route.parse_intent("이징 순차")
    sa, _ = route.score(a, intent, set())
    sb, _ = route.score(b, intent, set())
    assert 0 < sb - sa < 1.0   # 별점 100만 배도 기능 1개(3점)를 못 넘는다


def test_r163_delta_g02_g03_checked_and_recipes_routable_for_draft():
    by = {c["id"]: c for c in route.load()["cards"]}
    assert by["G02"]["status"] == by["G03"]["status"] == "SOURCE_CHECKED"
    assert (by["G02"]["license"]["spdx"], by["G03"]["license"]["spdx"]) == ("Apache-2.0", "MIT")
    assert by["G02"]["source"]["commit"] == "4f563b9" and by["G03"]["source"]["commit"] == "aed9cfd"
    assert by["C01"]["source"]["commit"] == "96dbd78"            # pinned original (A1); head 3d7fcf7 is one merge later
    for text, fn in [("룩북 에디토리얼 마스크", "editorial-mask"), ("스포트라이트 상품 영상", "spotlight-reveal"),
                     ("런웨이 컷아웃", "inset-cutout")]:
        assert fn in route.parse_intent(text)["functions"]
        res = route.route(text, mode="draft")
        assert "INT-WPMC" in json.dumps(res, ensure_ascii=False), text  # noqa


def test_r165_g04_no_license_is_held_and_never_lent():
    by = {c["id"]: c for c in route.load()["cards"]}
    g04 = by["G04"]
    assert g04["status"] == "HOLD_SOURCE" and g04["license"]["use"] == "none" and g04["source"]["commit"] == "95b307d"
    for mode in ("research", "draft", "production"):
        assert route.eligible(g04, mode)[0] is False
