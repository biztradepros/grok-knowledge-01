#!/usr/bin/env python3
"""DF-92 광고·제휴 표시 자동 검증기.

공정위 「추천·보증 등에 관한 표시·광고 심사지침」의 경제적 이해관계 표시 원칙을
글 형식 규칙으로 옮긴 것이다. 법률 판단을 대신하지 않으며, 실패한 글은 게시 후보에서 뺀다.

사용: python3 disclosure_check.py drafts.json  -> 결과 JSON을 stdout으로, 실패가 있으면 exit 1
drafts.json: [{"id": "...", "channel": "blog"|"instagram", "text": "..."}]
"""
import json
import re
import sys

AD_MARK = re.compile(r"(\[광고\]|#광고|광고\s*\||^광고\b|^\s*광고\s)")
ECON_TEXT = re.compile(r"(수수료|커미션|대가|제휴\s*마케팅)")
LINK = re.compile(r"(https?://\S+|\{\{AFF_LINK\}\})")
LINK_LABEL = "(제휴 링크)"
VAGUE_ONLY = re.compile(r"(#ad\b|#sponsored\b|체험단|소정의\s*원고료)", re.I)
BANNED = [
    (re.compile(r"최저가"), "최저가 단정"),
    (re.compile(r"(완치|치료|효능\s*보장|100%\s*효과)"), "효능 단정"),
    (re.compile(r"(무조건|절대)\s*(싸|저렴|이득)"), "가격 단정"),
    (re.compile(r"(제가|내돈내산|직접\s*사서)\s*(써|먹어|사용해)\s*(봤|보니)"), "체험 사실 주장(검증 불가)"),
]
PRICE = re.compile(r"\d[\d,]*\s*원")
PRICE_DISCLAIMER = re.compile(r"(작성\s*시점|조회\s*시점|기준.*(바뀔|변동))")


def check(draft):
    text = draft["text"]
    channel = draft["channel"]
    lines = [l for l in text.splitlines() if l.strip()]
    head = "\n".join(lines[:2]) if channel == "blog" else (lines[0] if lines else "")
    errors = []

    if not AD_MARK.search(head):
        errors.append("R1 광고 표시가 맨 앞(블로그 첫 두 줄 / 인스타 첫 줄)에 없음")
    if not ECON_TEXT.search(head):
        errors.append("R2 경제적 이해관계(수수료·제휴) 한글 설명이 맨 앞에 없음")
    if VAGUE_ONLY.search(text) and not AD_MARK.search(text):
        errors.append("R3 #ad·체험단 같은 모호한 표시만 있음")
    for line in lines:
        if LINK.search(line) and LINK_LABEL not in line:
            errors.append("R4 링크 줄에 '(제휴 링크)' 표기 없음: " + line.strip()[:40])
    for pat, name in BANNED:
        if pat.search(text):
            errors.append("R5 금지 표현: " + name)
    if PRICE.search(text) and not PRICE_DISCLAIMER.search(text):
        errors.append("R6 가격이 있는데 '작성 시점 기준' 안내 없음")
    if channel == "instagram":
        tags = re.findall(r"#\S+", text)
        if tags and tags[0] != "#광고":
            errors.append("R7 해시태그 첫 번째가 #광고가 아님")

    return {"id": draft["id"], "channel": channel, "pass": not errors, "errors": errors}


def main(path):
    drafts = json.load(open(path, encoding="utf-8"))
    results = [check(d) for d in drafts]
    json.dump(results, sys.stdout, ensure_ascii=False, indent=2)
    print()
    return 0 if all(r["pass"] for r in results if not r["id"].startswith("NEG-")) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
