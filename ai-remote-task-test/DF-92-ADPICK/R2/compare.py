#!/usr/bin/env python3
"""DF-92 3-AI 통합 시험 비교기.

입력: AI별 products_<ai>.json (schema.json 형식 레코드 배열), 선택적으로 drafts_<ai>.json
사용: python3 compare.py claude=products_claude.json gpt=products_gpt.json gemini=products_gemini.json \
                         [--drafts claude=drafts_claude.json ...]
출력: 선정 일치율, 필드 불일치(상품정보 오류 후보), 표시 준수율을 JSON으로 출력.
상품 비교 키: 몰 상품 코드(product_id에서 #offer 뒤를 뗀 값). 없으면 original_url.
"""
import json
import sys
from itertools import combinations

import disclosure_check

FIELDS = ["product_name", "original_url", "merchant", "price_sale_krw"]


def key(rec):
    pid = rec.get("product_id") or ""
    return pid.split("#")[0] or rec.get("original_url")


def parse(args):
    prods, drafts = {}, {}
    target = prods
    for a in args:
        if a == "--drafts":
            target = drafts
            continue
        name, path = a.split("=", 1)
        target[name] = json.load(open(path, encoding="utf-8"))
    return prods, drafts


def main(argv):
    prods, drafts = parse(argv)
    sets = {ai: {key(r) for r in recs} for ai, recs in prods.items()}
    out = {"selection": {}, "field_mismatch": [], "disclosure": {}}

    allk = set().union(*sets.values()) if sets else set()
    common = set.intersection(*sets.values()) if sets else set()
    out["selection"]["all_ai_agree"] = round(len(common) / len(allk), 3) if allk else None
    for a, b in combinations(sorted(sets), 2):
        u = sets[a] | sets[b]
        out["selection"][f"{a}~{b}"] = round(len(sets[a] & sets[b]) / len(u), 3) if u else None

    idx = {ai: {key(r): r for r in recs} for ai, recs in prods.items()}
    for k in sorted(common):
        for f in FIELDS:
            vals = {ai: idx[ai][k].get(f) for ai in idx}
            if len({json.dumps(v, ensure_ascii=False) for v in vals.values()}) > 1:
                out["field_mismatch"].append({"product": k, "field": f, "values": vals})

    for ai, ds in drafts.items():
        res = [disclosure_check.check(d) for d in ds if not d["id"].startswith("NEG-")]
        out["disclosure"][ai] = {
            "drafts": len(res),
            "pass": sum(r["pass"] for r in res),
            "fail_ids": [r["id"] for r in res if not r["pass"]],
        }
    json.dump(out, sys.stdout, ensure_ascii=False, indent=2)
    print()


if __name__ == "__main__":
    main(sys.argv[1:])
