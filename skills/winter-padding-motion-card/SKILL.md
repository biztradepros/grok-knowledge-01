---
name: winter-padding-motion-card
description: 3~5초 무음 세로(1080x1920) 상품 모션 카드를 만든다. 여성 겨울 패딩처럼 실제 상품 사진 1장, 상품명, 가격을 받아 정적 시안 A/B/C를 먼저 내고, 사람이 시안 하나를 승인한 뒤에만 MP4를 렌더한다. "패딩 모션 카드", "상품 모션 카드", "쇼핑 숏폼 카드", "SHOPPING V1 카드"를 요청받으면 쓴다.
version: 0.5.0
job: DF-NEX-VIDEO-FACTORY-V1-R165-20261208 / R163-NATIVE-B1 (계보 R159-B → R162 V0.3 → R163 레시피)
status: REV5 — VIDEO FACTORY V1 고정 후보. 합성 소재만. GPT/Codex 독립 검증 대기, 운영 HOLD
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

선택: `product.badge`, `fps`(24/30), `theme`, `font_path`, `rights_ref`(사진 사용 권리 증빙), `motion.stagger_sec`(0.05~0.3, 기본 0.15), `motion.recipe`(`v03` 기본 · `editorial_mask` · `spotlight_sweep` · `runway_cutout`).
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

## 고급 모션 레시피 (R163, revision 4)
`motion.recipe` 로 고른다. 없거나 `v03` 이면 위 V0.3 그대로이고 프레임·입력 해시가 바이트 단위로 같다(기본값을 입력에 끼워 넣지 않는다). 레시피는 **등장 방식만** 바꾼다. 시안 A/B/C 배치, 글 상자, 줄바꿈·FAIL 규칙, 70% 정지, 사진 무변형은 그대로다.

| 레시피 | 원안 ID | 권장 | 상품 | 장식 | 글 |
|---|---|---|---|---|---|
| `editorial_mask` | FASHION-R163-01 | 4초/30 | 0~38% 위에서 아래로 부드러운 마스크 | 20~48% 가는 선이 왼→오, 배지 가로 인셋 | 32~70% 이름 줄마다 + 가격, 3프레임 간격, 아래 선에서 올라옴 |
| `spotlight_sweep` | FASHION-R163-02 | 5초/30 | 0~42% 대각선 마스크, 뒤에 배경용 둥근 빛 | 42~70% 가격 띠 왼→오 | 25~55% 배지·이름 오른쪽으로 쓸어 드러냄, 가격 42~70% ease-out cubic |
| `runway_cutout` | FASHION-R163-03 | 3초/24 | 0~36% 가운데서 열리는 인셋 창 | 0~36% 사진 둘레 16px 바깥 2px 액자선 | 28~56% 배지·이름 올라옴, 가격 45~70% cubic |

- 상품 사진은 정지 위치·크기에 붙인 층을 **알파 마스크로만** 드러낸다. 확대·이동·색·필터 없음. 다 열리면 마스크 계산 없이 그대로 붙여 시안과 같다.
- 빛(spotlight)은 배경판에만 얹는다. 상품 위에 색을 덮지 않는다.
- 배경 확대 상한: editorial 1.03, spotlight 1.05, runway 1.04(모두 ≤1.05).
- 검사 두 가지가 추가된다: `recipe_settles_by_70pct`(모든 창이 70% 안에 끝남, 3프레임 이상), `recipe_decor_clear`(선·띠·액자가 글 상자를 덮지 않고, 선·액자가 사진에 닿지 않음).
- B 시안은 어느 레시피든 가격 띠가 있으므로 가격 글자는 흰색이다.
- **의도적 차이**: 원안 노트북 값 spring(damping 14, stiffness 120)은 약 7% 넘친다. V0.3 프리미엄 규칙(넘침 0)을 지키려고 stiffness 120 은 두고 damping 을 임계값 2√120≈21.9 로 올렸다. 원안 값은 `recipes.NOTEBOOK_SPRING` 에 기록만 하고 테스트로 넘침을 확인한다.
- 원안은 Gemini NATIVE-A1 `RESULT.json` 의 DESIGN_PROPOSAL 이다. 이 구현은 그 제안을 Pillow/FFmpeg 로 직접 만든 것이고, 관리형 디자인 초안이 아니다(`execution.runner: native-claude-code`).

## 지키는 규칙
- **합성 소재는 production 불가 (R165)**: `approval_kind: production` 은 입력에 `rights_ref`(실제 소재 권리 증빙 위치)가 있고, 사진이 저장소의 고정 합성 그림(sha256 e0d4b379…)이 아닐 때만 통과한다. 아니면 렌더하지 않는다. test 승인은 그대로 가능하고 `production_ready` 는 항상 false.
- **디코드 허용오차 (R165)**: 인코딩한 영상에서 90% QA 프레임(정지 구간)을 다시 꺼내 승인 시안과 평균 절대 오차(0~255)를 잰다. 2.0 이하여야 `decoded_hold_matches_draft` PASS. 값은 영수증 `decoded_hold_mae`.
- 승인 결합: job/task 는 직접, attempt 는 입력 해시(입력 전체)를 통해 묶인다.
- **실제 상품 유지**: 사진은 크기·위치만 바꾼다. 색 보정, 자르기, 필터, 생성형 수정 금지. 글·배지가 상품 영역을 덮지 않는다(`product_unobstructed`).
- **9:16 안전영역**: 글 상자는 x 88~992, y 248~1552 안. 위 248px(12.9%)·아래 368px(19.2%)는 숏폼 UI 자리(C07 iart-ai 원칙, R45/R47 의 330px 보다 넓힘).
- **글자 검사**: 렌더 전에 폰트가 모든 글자를 그리는지 본다. 빠진 글자가 있으면 FAIL.
- **무음**: `-an`. 결과 검사 `silent`.
- **엔진**: 기존 승인 계열(R46/R47 Pillow 조립 + FFmpeg, R45 포맷 검사)을 쓴다. 신규 설치·유료 렌더 없음.

## 결과
`OUTPUT_SCHEMA.json`. `execution.runner` 는 `native-claude-code` / `managed-claude` 로 구분하고, 모르면 `run_id: UNKNOWN`. 환경변수 `DF_RUNNER`, `DF_RUN_ID` 로 넘긴다.

## 검사
`python3 -m pytest -q tests` — 45건 = 기존 25건 + R163 16건 + R165 4건(합성 소재 production 거부 3종, 디코드 허용오차·소재 기록) — R163 16건(레시피 스프링 넘침 0·원안 값 넘침 확인, 기본 경로 = V0.3, 레시피별 시안 PASS·70% 정지, 상품 픽셀 이동·변색 없음, 긴 이름 A/B/C, 레시피 변경 시 승인 무효, 모르는 레시피 거부, 움직이는 구간 모든 프레임 그리기). 기존 25건 내역: rev1 7건 + rev2 11건(잘못된 승인 4종, 입력 변경 후 승인 무효, 스프링 공식값, 타임라인, 3s/24·5s/30 정지구간, 배경만 움직임, 프레임 순수성) + V0.3 7건(잘못된 approval_kind 1건, 긴 이름 C 줄바꿈·사진 영역 불변, 못 넣는 이름은 FAIL, 격자·안전영역 비율, 프리미엄 스프링 넘침 없음·단조, test 승인은 production_ready 아님, production 승인은 사람만).

병렬 생산검증: `python3 scripts/verify_matrix.py INPUT.json OUT/ REPORT.json SHEET.png` — {3s/24, 4s/30, 5s/30} × {A,B,C} × {짧은 이름, 긴 이름} 18건을 프로세스 병렬로 렌더한다. 승인은 모두 `approval_kind: "test"`, `approver_type: "machine"` 이라 `production_ready` 는 항상 false. 증거는 `evidence/R162/`.

R163 레시피 검증: `... verify_matrix.py INPUT.json OUT/ REPORT.json SHEET.png --recipes` — 레시피 3종을 각 권장 길이로 × {A,B,C} × {짧은, 긴 이름} 18건. V0.3 18건은 다시 만들지 않고 대표 2건(4s30_B_short, 3s24_C_long)만 다시 렌더해 R162 영상 해시와 같음을 확인했다. 증거는 `evidence/R163/`.

## 승인 구분
- `approval_kind: "production"`(기본): 사람만. 통과해야 `production_ready: true`.
- `approval_kind: "test"`: 기계 테스트용. 렌더·검사는 하지만 `production_approval: SKIP`, `production_ready: false`. 테스트 통과와 사람 승인은 섞지 않는다.

## 한계
- 0.15초 간격과 삼등분선은 R159-A(Gemini) 제안이며 출처 원문에서 확인되지 않았다. 격자·안전영역·프리미엄 성격은 C07(MIT) 원칙에서 옮겼다(SOURCES.md).
- 실제 승인 소재가 없으므로 운영은 HOLD 다.
- 기본 폰트는 컨테이너 시스템 폰트다. 운영은 OFL 한글 폰트 경로를 넘긴다.
- 실제 상품 사진·사람 승인으로 돌린 적은 없다. 샘플은 합성 그림과 테스트용 승인이다.
- 레시피의 구간 비율·빛 세기·액자 간격은 이 저장소의 구현값이며 원안 수치를 그대로 옮긴 것이 아니다. 사람 눈 검수(시안 3종 비교)는 아직 없다.

## VIDEO FACTORY V1 (R165)
이 Skill 은 `factory/video-v1/` 공장의 S04~S09 를 맡는다. 실행 전 판정은 `factory/video-v1/gate.py`, 전체 재현은 `factory/video-v1/reproduce.py`.
