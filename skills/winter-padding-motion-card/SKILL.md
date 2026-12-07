---
name: winter-padding-motion-card
description: 3~5초 무음 세로(1080x1920) 상품 모션 카드를 만든다. 여성 겨울 패딩처럼 실제 상품 사진 1장, 상품명, 가격을 받아 정적 시안 A/B/C를 먼저 내고, 사람이 시안 하나를 승인한 뒤에만 MP4를 렌더한다. "패딩 모션 카드", "상품 모션 카드", "쇼핑 숏폼 카드", "SHOPPING V1 카드"를 요청받으면 쓴다.
version: 0.3.0
job: DF-NEX-KNOWLEDGE-LOOP-R159-20261207 / R159-B
status: REV2 — R159-A 반영, GPT R159-C 검증 대기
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

선택: `product.badge`, `fps`(24/30), `theme`, `font_path`, `rights_ref`(사진 사용 권리 증빙), `motion.stagger_sec`(0.05~0.3, 기본 0.15).
필수: `duration_sec`(3~5).

## 순서
1. **시안**: `python3 scripts/render.py drafts INPUT.json OUT/`
   - `draft_A.png` 가운데 상품, `draft_B.png` 위 상품·가격 띠, `draft_C.png` 오른쪽 상품·왼쪽 글.
   - 결과 `status` 는 `WAIT_HUMAN_GATE`. 여기서 멈춘다.
2. **HUMAN GATE**: 사람이 시안 하나를 골라 `approval.json` 을 쓴다.
   ```json
   {"approved": true, "approver": "이름", "approver_type": "human",
    "job_id": "...", "task_id": "...", "variant": "B",
    "draft_sha256": "<result.json 의 그 시안 해시>", "input_sha256": "<OUT/input_sha256.txt>"}
   ```
   JOB/TASK, 시안, 시안 해시, 입력 해시가 하나라도 다르면 렌더하지 않는다. `approver_type` 이 human 이 아니거나 이름이 AI·봇·auto 로 보이면 거부한다(신고형 확인이며 인증은 아님). AI는 이 파일을 대신 쓰지 않는다. 제작 승인과 공개 승인은 별개다.
3. **렌더**: `python3 scripts/render.py render INPUT.json OUT/ --approval approval.json`
   - 1080x1920, H.264, 오디오 스트림 없음, 마지막 프레임 = 승인한 시안과 픽셀 동일.
   - `qa_receipt.json`: 승인 파일 해시, 입력 해시, 시안 해시, QA 프레임 floor((N-1)×[0.1,0.5,0.9]) 를 영상에서 실제로 디코드한 해시, 타임라인, 검사, run_id, 결과 해시, 비용 근거.

## 연출 (V0.3, revision 3)
| 구간 (전체 프레임 대비) | 무엇 | 방식 |
|---|---|---|
| 0~25% | 상품 사진 0.96→1.00 배, 24px 위로 | 프리미엄 스프링(임계감쇠, 넘침·되돌림 없음). 사진 픽셀은 그대로, 확대 크롭 없음 |
| 0~70% | 배경판 1.00→1.05 배(눈 점) | 배경만 움직임(미세 드리프트 5% 이하). 상품은 같이 커지지 않음 |
| 25~70% | 배지 → 상품명 → 가격 | 순차 등장, 0.15초 간격(`motion.stagger_sec`), 각 0.5초. 글 상자 아래 선에서 올라옴(마스크), 페이드 없음 |
| 70~100% | 읽기 정지 | 승인 시안과 픽셀 동일 |

- 스프링: Remotion `spring()` 공식(닫힌 해)을 그대로 쓰되 모든 요소에 PREMIUM 값(stiffness 100 / damping 20 / mass 1, 임계감쇠)을 쓴다. 진행값은 단조 증가하고 1을 넘지 않는다. 창이 끝나면 정확히 1. Remotion 기본값(damping 10)은 공식 검증용으로만 남긴다.
- 모든 프레임은 프레임 번호만의 순수 함수다(난수는 시드 고정).
- 배치는 8px 격자 위에 있다(`grid_8px`). 시안 A·B는 상품명 또는 가격이 아래 삼등분선(y 1280), C는 위 삼등분선(y 640) 근처(±40px).
- 긴 상품명: 단어 단위(keep-all)로 최대 2줄까지 줄바꿈하고 글자 크기를 줄인다. 그래도 안 들어가면 상품 위로 겹치지 않고 `text_fits_mask` FAIL 로 멈춘다(R161-D 의 C 시안 겹침 결함 수정).
- FFmpeg `zoompan` 은 쓰지 않는다. 화면 전체를 키우면 상품도 커져 "사진 무변형"과 "마지막 프레임 = 시안"이 깨진다.

## 지키는 규칙
- **실제 상품 유지**: 사진은 크기·위치만 바꾼다. 색 보정, 자르기, 필터, 생성형 수정 금지. 글·배지가 상품 영역을 덮지 않는다(`product_unobstructed`).
- **9:16 안전영역**: 글 상자는 x 88~992, y 248~1552 안. 위 248px(12.9%)·아래 368px(19.2%)는 숏폼 UI 자리(C07 iart-ai 원칙, R45/R47 의 330px 보다 넓힘).
- **글자 검사**: 렌더 전에 폰트가 모든 글자를 그리는지 본다. 빠진 글자가 있으면 FAIL.
- **무음**: `-an`. 결과 검사 `silent`.
- **엔진**: 기존 승인 계열(R46/R47 Pillow 조립 + FFmpeg, R45 포맷 검사)을 쓴다. 신규 설치·유료 렌더 없음.

## 결과
`OUTPUT_SCHEMA.json`. `execution.runner` 는 `native-claude-code` / `managed-claude` 로 구분하고, 모르면 `run_id: UNKNOWN`. 환경변수 `DF_RUNNER`, `DF_RUN_ID` 로 넘긴다.

## 검사
`python3 -m pytest -q tests` — 25건. rev1 7건 + rev2 11건(잘못된 승인 4종, 입력 변경 후 승인 무효, 스프링 공식값, 타임라인, 3s/24·5s/30 정지구간, 배경만 움직임, 프레임 순수성) + V0.3 7건(잘못된 approval_kind 1건, 긴 이름 C 줄바꿈·사진 영역 불변, 못 넣는 이름은 FAIL, 격자·안전영역 비율, 프리미엄 스프링 넘침 없음·단조, test 승인은 production_ready 아님, production 승인은 사람만).

병렬 생산검증: `python3 scripts/verify_matrix.py INPUT.json OUT/ REPORT.json SHEET.png` — {3s/24, 4s/30, 5s/30} × {A,B,C} × {짧은 이름, 긴 이름} 18건을 프로세스 병렬로 렌더한다. 승인은 모두 `approval_kind: "test"`, `approver_type: "machine"` 이라 `production_ready` 는 항상 false. 증거는 `evidence/R162/`.

## 승인 구분
- `approval_kind: "production"`(기본): 사람만. 통과해야 `production_ready: true`.
- `approval_kind: "test"`: 기계 테스트용. 렌더·검사는 하지만 `production_approval: SKIP`, `production_ready: false`. 테스트 통과와 사람 승인은 섞지 않는다.

## 한계
- 0.15초 간격과 삼등분선은 R159-A(Gemini) 제안이며 출처 원문에서 확인되지 않았다. 격자·안전영역·프리미엄 성격은 C07(MIT) 원칙에서 옮겼다(SOURCES.md).
- 실제 승인 소재가 없으므로 운영은 HOLD 다.
- 기본 폰트는 컨테이너 시스템 폰트다. 운영은 OFL 한글 폰트 경로를 넘긴다.
- 실제 상품 사진·사람 승인으로 돌린 적은 없다. 샘플은 합성 그림과 테스트용 승인이다.
