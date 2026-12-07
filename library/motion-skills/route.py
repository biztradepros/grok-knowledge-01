#!/usr/bin/env python3
"""NEX motion skill library: catalog check + smart router.

  route.py validate                      # 카드 규칙 검사(입고 관문)
  route.py route --text "..." [--mode draft] [--engine pillow-ffmpeg] [--need easing,stagger]
  route.py tags                          # Notion ROOM85 Tags 열에 넣을 패싯 문자열

라우팅은 Notion 을 실시간으로 조회하지 않는다(쿼리 한도·속도). git 의 catalog.json 만 읽는다.
결과는 '어떤 카드를, 왜, 어느 단계에' + '왜 뺐는지' + '빈칸(입고 요청)' 을 담은 영수증이다.
선택된 카드의 entrypoint 만 열고, 나머지 본문은 맥락에 올리지 않는다.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
CATALOG = HERE / "catalog.json"
SCHEMA = HERE / "CARD_SCHEMA.json"

STAGES = ["brief", "direction", "style", "storyboard", "motion", "render", "qa", "edit"]
RANK = {"DISCOVERED": 0, "SOURCE_CHECKED": 1, "CARDED": 2, "EVALUATED": 3, "ROUTABLE": 4, "PRODUCTION": 5}

# 모드별 대출 규칙: 어떤 상태·권리까지 빌려줄지
MODES = {
    "research":   {"min_status": "DISCOVERED", "use": {"code", "principles", "unknown"}},  # 읽기만
    "draft":      {"min_status": "EVALUATED",  "use": {"code", "principles"}},
    "production": {"min_status": "ROUTABLE",   "use": {"code"}},
}

# 요청 말 → 분류 어휘. 사람이 쓰는 말을 카드 패싯으로 바꾸는 색인어 사전.
VOCAB = {
    r"스타일|style|레퍼런스|무드": (["style-reference", "style-variation"], ["style"]),
    r"연출|디렉션|direction|아트": (["art-direction", "creative-direction"], ["direction"]),
    r"스토리보드|storyboard|콘티": (["storyboard"], ["storyboard"]),
    r"샷|shot|카메라|camera": (["shot-recipe", "camera-move"], ["storyboard", "motion"]),
    r"이징|easing|가속": (["easing"], ["motion"]),
    r"스프링|spring|튕": (["spring"], ["motion"]),
    r"마스크|mask|올라오": (["mask-reveal"], ["motion"]),
    r"순차|stagger|차례": (["stagger"], ["motion"]),
    r"안전영역|safe|자막": (["safe-zone"], ["qa"]),
    r"격자|grid|정렬": (["grid"], ["style"]),
    r"한글|korean|타이포": (["typography-ko"], ["style"]),
    r"상품|product|쇼핑|shopping|패딩|의류|패션": (["product-card"], ["render"]),
    r"승인|gate|게이트": (["human-gate"], ["qa"]),
    r"검수|qa|품질": (["qa-frames"], ["qa"]),
    r"렌더|render|mp4|영상": ([], ["render"]),
    r"효과|effect|fx": (["effects"], ["motion"]),
    r"편집|edit|컷": (["editing"], ["edit"]),
    r"용어|사전|dictionary|어휘": (["motion-dictionary"], ["brief"]),
    r"브랜드|brand": (["brand-kit"], ["style"]),
    r"에디토리얼|editorial|잡지|매거진|룩북|lookbook": (["editorial-mask"], ["motion"]),
    r"스포트라이트|spotlight|조명|빛": (["spotlight-reveal"], ["motion"]),
    r"컷아웃|cutout|런웨이|runway|액자|프레임 열림": (["inset-cutout"], ["motion"]),
    r"레시피|recipe|고급 모션": (["recipe-select"], ["motion"]),
}
DOMAIN_WORDS = {r"패션|의류|패딩|fashion": "fashion", r"쇼핑|상품|shopping|커머스": "shopping", r"숏폼|릴스|쇼츠|shortform": "shortform"}


def load(path: Path = CATALOG) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def catalog_sha(path: Path = CATALOG) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


# ------------------------------------------------------------------ 입고 관문
def validate(cat: dict) -> list[str]:
    """카드가 서가에 꽂힐 자격이 있는지. 빈 목록이면 통과."""
    errs: list[str] = []
    try:
        import jsonschema
    except ImportError:
        return ["jsonschema 가 없어 검사할 수 없음"]
    schema = json.loads(SCHEMA.read_text(encoding="utf-8"))
    seen: dict[str, set] = {"call_no": set(), "id": set(), "url": set()}
    for c in cat["cards"]:
        tag = c.get("call_no", "?")
        try:
            jsonschema.validate(c, schema)
        except jsonschema.ValidationError as e:
            errs.append(f"{tag}: schema: {e.message}")
            continue
        for key, val in (("call_no", c["call_no"]), ("id", c["id"]), ("url", c["source"]["url"].rstrip("/").lower())):
            if val in seen[key]:
                errs.append(f"{tag}: 중복 {key} {val}")
            seen[key].add(val)
        st, lic = c["status"], c["license"]
        if lic["use"] == "none" and st != "HOLD_SOURCE":
            errs.append(f"{tag}: 흡수 금지 라이선스인데 HOLD_SOURCE 가 아님")
        if st == "HOLD_SOURCE" and lic["use"] != "none":
            errs.append(f"{tag}: HOLD_SOURCE 인데 use 가 none 이 아님")
        if st in RANK and RANK[st] >= RANK["SOURCE_CHECKED"] and (lic["spdx"] == "UNKNOWN" or lic["verified_by"] == "UNKNOWN"):
            errs.append(f"{tag}: 라이선스 미확인인데 {st}")
        if st in RANK and RANK[st] >= RANK["EVALUATED"]:
            if c["source"]["commit"] == "UNKNOWN":
                errs.append(f"{tag}: 고정 커밋 없이 {st}")
            if c["evidence"]["tests"] == "NONE":
                errs.append(f"{tag}: 시험 증거 없이 {st}")
        if st in RANK and RANK[st] >= RANK["ROUTABLE"] and not c["evidence"]["receipts"]:
            errs.append(f"{tag}: 원장 영수증 없이 {st}")
        if st == "PRODUCTION" and c.get("human_approved") is not True:
            errs.append(f"{tag}: PRODUCTION 은 사람 승인 필요")
        if c.get("human_approved") is True and st != "PRODUCTION":
            errs.append(f"{tag}: human_approved 는 PRODUCTION 에만")
        if not c["call_no"].startswith("MOT-"):
            errs.append(f"{tag}: 청구기호 형식")
    return errs


# ------------------------------------------------------------------ 요청 해석
def parse_intent(text: str, need: list[str] | None = None) -> dict:
    funcs, stages, domains = set(need or []), set(), set()
    low = text.lower()
    for pat, (fs, ss) in VOCAB.items():
        if re.search(pat, low):
            funcs.update(fs)
            stages.update(ss)
    for pat, d in DOMAIN_WORDS.items():
        if re.search(pat, low):
            domains.add(d)
    return {"functions": sorted(funcs), "stages": [s for s in STAGES if s in stages], "domains": sorted(domains)}


# ------------------------------------------------------------------ 대출 심사 + 점수
def eligible(card: dict, mode: str) -> tuple[bool, str]:
    rule = MODES[mode]
    st, use = card["status"], card["license"]["use"]
    if st in ("HOLD_SOURCE", "DEPRECATED") or use == "none":
        return False, f"{st}/{use}: 대출 금지"
    if RANK.get(st, -1) < RANK[rule["min_status"]]:
        return False, f"상태 {st} < {mode} 기준 {rule['min_status']}"
    if use not in rule["use"]:
        return False, f"권리 use={use} 는 {mode} 에서 불가"
    return True, "ok"


def score(card: dict, intent: dict, engines: set[str]) -> tuple[float, list[str]]:
    f = card["facets"]
    why: list[str] = []
    fn = set(f["function"]) & set(intent["functions"])
    st = set(f["stage"]) & set(intent["stages"])
    dm = set(f.get("domain", [])) & set(intent["domains"])
    s = 3.0 * len(fn) + 2.0 * len(st) + 1.0 * len(dm)
    if fn: why.append("기능 " + ",".join(sorted(fn)))
    if st: why.append("단계 " + ",".join(sorted(st)))
    if dm: why.append("분야 " + ",".join(sorted(dm)))
    if engines:
        if set(f["engine"]) & (engines | {"agnostic", "prompt"}):
            s += 1.0; why.append("승인 엔진에서 실행 가능")
        else:
            s -= 2.0; why.append("엔진 " + ",".join(f["engine"]) + " 미승인")
    if card["evidence"]["tests"] != "NONE":
        s += 1.0; why.append("시험 증거 있음")
    s += 0.5 * RANK.get(card["status"], 0)
    stars = card["source"].get("stars") or 0
    s += 0.1 * math.log10(stars + 1)          # 인기는 동점 정리용으로만
    return round(s, 3), why


def route(text: str, mode: str = "draft", engines: set[str] | None = None, need: list[str] | None = None,
          cat: dict | None = None) -> dict:
    cat = cat or load()
    engines = engines or set()
    intent = parse_intent(text, need)
    picks, excluded = [], []
    for c in cat["cards"]:
        ok, why = eligible(c, mode)
        if not ok:
            excluded.append({"call_no": c["call_no"], "id": c["id"], "reason": why})
            continue
        sc, reasons = score(c, intent, engines)
        relevant = set(c["facets"]["function"]) & set(intent["functions"]) or \
            set(c["facets"]["stage"]) & set(intent["stages"])
        if relevant and sc > 0:
            picks.append({"call_no": c["call_no"], "id": c["id"], "title": c["title"], "score": sc,
                          "stages": c["facets"]["stage"], "functions": c["facets"]["function"],
                          "license_use": c["license"]["use"], "status": c["status"],
                          "entrypoint": c.get("entrypoint", ""), "why": reasons})
    picks.sort(key=lambda p: (-p["score"], p["call_no"]))

    # 단계마다 한 권씩: 같은 종류만 잔뜩 빌리지 않고 공정 순서대로 엮는다
    plan, used = [], set()
    for stg in intent["stages"]:
        best = next((p for p in picks if stg in p["stages"] and p["call_no"] not in used), None) \
            or next((p for p in picks if stg in p["stages"]), None)
        plan.append({"stage": stg, "call_no": best["call_no"] if best else None,
                     "title": best["title"] if best else None})
        if best:
            used.add(best["call_no"])
    covered = {fn for p in picks for fn in p["functions"]}
    gaps = {"functions": [f for f in intent["functions"] if f not in covered],
            "stages": [x["stage"] for x in plan if x["call_no"] is None]}
    # 빈칸이 '책이 없음'인지 '책은 있는데 대출 자격이 아직 없음'인지 나눈다
    by_call = {c["call_no"]: c for c in cat["cards"]}
    promote = sorted({e["call_no"] for e in excluded
                      if not e["reason"].endswith("대출 금지")
                      and (set(by_call[e["call_no"]]["facets"]["function"]) & set(gaps["functions"])
                           or set(by_call[e["call_no"]]["facets"]["stage"]) & set(gaps["stages"]))})
    return {
        "catalog_sha256": catalog_sha(), "mode": mode, "engines": sorted(engines),
        "request": text, "intent": intent, "plan": plan, "picks": picks[:5],
        "load_only": sorted({p["entrypoint"] for p in picks[:5] if p["entrypoint"]}),
        "excluded": excluded, "gaps": gaps, "promote_candidates": promote,
        "next": ("분류 불가: 색인어 사전에 없는 요청 → 사서(사람/AI)가 분류하고 VOCAB·카드 입고 요청"
                 if not (intent["functions"] or intent["stages"]) else
                 "빈칸 없음" if not (gaps["functions"] or gaps["stages"]) else
                 "승격 심사 요청: " + ",".join(promote) if promote else "입고 요청(scout): 서가에 해당 책 없음"),
        "note": "research 모드 결과는 읽기 전용. 라이선스 확인 전 흡수 금지." if mode == "research" else "",
    }


def facet_tags(card: dict) -> str:
    f = card["facets"]
    parts = [f"call:{card['call_no']}", f"st:{card['status']}", f"lic:{card['license']['spdx']}/{card['license']['use']}",
             "fn:" + ",".join(f["function"]), "stage:" + ",".join(f["stage"]), "eng:" + ",".join(f["engine"])]
    if f.get("domain"):
        parts.append("dom:" + ",".join(f["domain"]))
    return "; ".join(parts)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("validate")
    r = sub.add_parser("route")
    r.add_argument("--text", required=True)
    r.add_argument("--mode", choices=list(MODES), default="draft")
    r.add_argument("--engine", action="append", default=[])
    r.add_argument("--need", default="")
    sub.add_parser("tags")
    a = ap.parse_args(argv)
    cat = load()
    if a.cmd == "validate":
        errs = validate(cat)
        print(json.dumps({"cards": len(cat["cards"]), "errors": errs,
                          "by_status": {s: sum(c["status"] == s for c in cat["cards"]) for s in
                                        sorted({c["status"] for c in cat["cards"]})}}, ensure_ascii=False, indent=2))
        return 1 if errs else 0
    if a.cmd == "route":
        need = [x for x in a.need.split(",") if x]
        print(json.dumps(route(a.text, a.mode, set(a.engine), need, cat), ensure_ascii=False, indent=2))
        return 0
    for c in cat["cards"]:
        print(f"{c['call_no']}\t{c['id']}\t{facet_tags(c)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
