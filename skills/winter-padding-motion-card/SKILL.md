---
name: winter-padding-motion-card
description: 3~5초 무음 세로(1080x1920) 상품 모션 카드를 만든다. 여성 겨울 패딩처럼 실제 상품 사진 1장, 상품명, 가격을 받아 정적 시안 A/B/C를 먼저 내고, 사람이 시안 하나를 승인한 뒤에만 MP4를 렌더한다. "패딩 모션 카드", "상품 모션 카드", "쇼핑 숏폼 카드", "SHOPPING V1 카드"를 요청받으면 쓴다.
version: 0.1.0
job: DF-NEX-KNOWLEDGE-LOOP-R159-20261207 / R159-B
status: WAIT_INPUT (R159-A 원문 미수신, 엔진·검사만 완성)
---

# 겨울 패딩 모션 카드

## 언제 쓰나
실제 상품 사진 1장으로 쇼핑 숏폼용 3~5초 카드를 만들 때. 음성·음악은 넣지 않는다.

## 입력
`INPUT_SCHEMA.json` 을 따른다. 바꾸는 값은 셋이다.

| 변수 | 뜻 |
|---|---|
| `product.photo_path` | 실제 상품 사진 (PNG 투명 배경 권장) |
| `product.name` | 상품명, 24자까지 |
| `product.price_krw` | 원 단위 정수, 화면에는 `129,000원` 으로 나온다 |

선택: `product.badge`, `duration_sec`(3~5, 기본 없음·필수), `fps`(24/30), `theme`, `font_path`.

## 순서
1. **시안**: `python3 scripts/render.py drafts INPUT.json OUT/`
   - `draft_A.png` 가운데 상품, `draft_B.png` 위 상품·가격 띠, `draft_C.png` 오른쪽 상품·왼쪽 글.
   - 결과 `status` 는 `WAIT_HUMAN_GATE`. 여기서 멈춘다.
2. **HUMAN GATE**: 사람이 시안 하나를 골라 `approval.json` 을 쓴다.
   ```json
   {"approved": true, "variant": "B", "approver": "이름", "draft_sha256": "<result.json 의 그 시안 해시>"}
   ```
   해시가 현재 시안과 다르면 렌더하지 않는다. AI는 이 파일을 대신 쓰지 않는다.
3. **렌더**: `python3 scripts/render.py render INPUT.json OUT/ --approval approval.json`
   - 1080x1920, H.264, 오디오 스트림 없음, 마지막 프레임 = 승인한 시안과 픽셀 동일.

## 지키는 규칙
- **실제 상품 유지**: 사진은 크기·위치만 바꾼다. 색 보정, 자르기, 필터, 생성형 수정 금지. 글·배지가 상품 영역을 덮지 않는다(`product_unobstructed`).
- **한글 안전영역**: 글 상자는 x 90~990, y 250~1590 안. 아래 330px 는 숏폼 UI 자리(R45/R47 자막 겹침 수정값).
- **글자 검사**: 렌더 전에 폰트가 모든 글자를 그리는지 본다. 빠진 글자가 있으면 FAIL.
- **무음**: `-an`. 결과 검사 `silent`.
- **엔진**: 기존 승인 계열(R46/R47 Pillow 조립 + FFmpeg, R45 포맷 검사)을 쓴다. 신규 설치·유료 렌더 없음.

## 결과
`OUTPUT_SCHEMA.json`. `execution.runner` 는 `native-claude-code` / `managed-claude` 로 구분하고, 모르면 `run_id: UNKNOWN`. 환경변수 `DF_RUNNER`, `DF_RUN_ID` 로 넘긴다.

## 검사
`python3 -m pytest -q tests` — 스키마, 시안 3종, 승인 없이 렌더 차단, 낡은 해시 차단, 4초 무음 렌더, 상품 색 보존, 글자 누락.

## 아직 안 된 것 (R159-A 대기)
R159-A(Gemini/NotebookLM) 의 SOURCE_INDEX·KNOWLEDGE_REPORT 가 Notion 원장에 없다. 그래서 Remotion/HyperFrames 등 외부 공식 Skill 의 연출 규격은 아직 반영하지 않았다. A 원문이 오면 `SOURCES.md` 의 빈 칸을 채우고 연출(easing, 타이밍, 레이아웃)을 revision 2 로 맞춘다.
