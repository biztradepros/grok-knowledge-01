---
name: winter-padding-motion-card
description: 3~5초 무음 세로(1080x1920) 상품 모션 카드를 만든다. 여성 겨울 패딩처럼 실제 상품 사진 1장, 상품명, 가격을 받아 정적 시안 A/B/C를 먼저 내고, 사람이 시안 하나를 승인한 뒤에만 MP4를 렌더한다. "패딩 모션 카드", "상품 모션 카드", "쇼핑 숏폼 카드", "SHOPPING V1 카드"를 요청받으면 쓴다.
version: 0.2.0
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

## 연출 (rev2)
| 구간 (전체 프레임 대비) | 무엇 | 방식 |
|---|---|---|
| 0~25% | 상품 사진 0.92→1.00 배, 40px 위로 | 스프링, 넘침 없음(clamp). 사진 픽셀은 그대로 |
| 0~70% | 배경판 1.00→1.05 배 확대(눈 점) | 스프링, 넘침 없음. 배경만 움직이고 상품은 같이 커지지 않음 |
| 25~70% | 배지 → 상품명 → 가격, 0.15초 간격 | 각 글 상자 아래 선에서 올라옴(마스크). 페이드 없음. Remotion 기본 스프링(약간 넘침) |
| 70~100% | 정지 | 승인 시안과 픽셀 동일 |

- 스프링: Remotion `spring()` 기본값 stiffness 100 / damping 10 / mass 1, durationInFrames 처럼 창 길이에 맞춰 늘린다. 창이 끝나면 정확히 1.
- 모든 프레임은 프레임 번호만의 순수 함수다(난수는 시드 고정).
- 시안 A·B는 상품명 또는 가격이 아래 삼등분선(y 1280), C는 위 삼등분선(y 640) 근처(±40px).
- FFmpeg `zoompan` 은 쓰지 않는다. 화면 전체를 키우면 상품도 커져 "사진 무변형"과 "마지막 프레임 = 시안"이 깨진다.

## 지키는 규칙
- **실제 상품 유지**: 사진은 크기·위치만 바꾼다. 색 보정, 자르기, 필터, 생성형 수정 금지. 글·배지가 상품 영역을 덮지 않는다(`product_unobstructed`).
- **한글 안전영역**: 글 상자는 x 90~990, y 250~1590 안. 아래 330px 는 숏폼 UI 자리(R45/R47 자막 겹침 수정값).
- **글자 검사**: 렌더 전에 폰트가 모든 글자를 그리는지 본다. 빠진 글자가 있으면 FAIL.
- **무음**: `-an`. 결과 검사 `silent`.
- **엔진**: 기존 승인 계열(R46/R47 Pillow 조립 + FFmpeg, R45 포맷 검사)을 쓴다. 신규 설치·유료 렌더 없음.

## 결과
`OUTPUT_SCHEMA.json`. `execution.runner` 는 `native-claude-code` / `managed-claude` 로 구분하고, 모르면 `run_id: UNKNOWN`. 환경변수 `DF_RUNNER`, `DF_RUN_ID` 로 넘긴다.

## 검사
`python3 -m pytest -q tests` — 18건. rev1 7건 + 잘못된 승인 4종, 입력 변경 후 승인 무효, 스프링 공식값, 타임라인 순서·구간, 3s/24fps·5s/30fps 정지구간·첫 프레임 글 없음, 배경만 움직임, 프레임 순수성.

## 한계
- 0.15초 간격과 삼등분선은 R159-A(Gemini) 제안이며 출처 원문에서 확인되지 않았다(SOURCES.md).
- 기본 폰트는 컨테이너 시스템 폰트다. 운영은 OFL 한글 폰트 경로를 넘긴다.
- 실제 상품 사진·사람 승인으로 돌린 적은 없다. 샘플은 합성 그림과 테스트용 승인이다.
