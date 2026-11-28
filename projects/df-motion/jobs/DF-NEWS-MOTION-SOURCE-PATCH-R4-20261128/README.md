# DF NEWS MOTION SOURCE PATCH R4

JOB_ID: DF-NEWS-MOTION-SOURCE-PATCH-R4-20261128 · CONTROL: ROOM-16
이번에 새로 만든 버전은 VIDEO_01 **v3**, VIDEO_02 **v2**, VIDEO_03 **v2**다. 기존 V1·V2(VIDEO_01 v1, v2)와 R2 스타일 3종은 바꾸지 않았다.
공개 업로드와 결제는 하지 않았다. 세 영상 모두 검증 전 워터마크를 유지한다.

## 검증 원장 인수
- 근거 문서: NEWS_SOURCE_EVIDENCE_20261128_R04(Drive 1hcW2uZ1…, 수정 시각 2026-11-28 03:36 UTC). Gemini §1~3과 GPT 독립검증 §5를 함께 읽었다.
- 판정이 엇갈린 항목은 HOLD로 처리했다. `projects/df-motion/verification/approval_ledger.json`의 `conflicts`에 기록되어 있다.
  - VIDEO 01 사례 금액(122→87, 169→122, 16→0만 원): Gemini는 PASS, GPT는 언론 교차확인·붙임표 HOLD → **HOLD**
  - VIDEO 02 6월 말 정밀값 1,865.6조: Gemini에만 기록, GPT는 미확인 → **HOLD**. 화면에는 "약 1,866조"만 쓴다.
  - VIDEO 02 SOURCE_ID: Gemini는 C-02, GPT와 작업지시서는 C-01 → **C-01 유지**(C-02는 우체국 건과 충돌)

## 영상별 변경 (패치: `patches/*.json`)
| 영상 | 출처 | 화면 수치 (PASS / HOLD) | 주요 변경 |
|---|---|---|---|
| VIDEO_01 v3 | 보건복지부 · korea.kr newsId=156791229 · 2026-11-27 · 공공누리 1유형(텍스트) | 21 / 9 | 첫 3초 제목과 썸네일은 PASS 수치만 사용(7개·6년·2027년 1월·1,132억). 사례 금액에는 "원문 대조 전 · HOLD" 표시. "발표 사례 기준 · 개인별 실제 진료비와 다를 수 있음" 추가 |
| VIDEO_02 v2 | 매일신문 → **국민연금기금운용본부** 3분기 발표(…1299). 참고: 상반기 발표(…0957, 2026-08-28), 포트폴리오 | 40 / 0 | "약 1,866조", "약 202조", "약 10.8%"로 표기. "감소액은 산술 비교값, 확정 투자손실 아님" 추가. 이용조건은 HOLD로 표시 |
| VIDEO_03 v2 | 국토교통부 molit id=95092650 · 2026-11-26 14:00 KST. 참고: 정책브리핑 · 공공누리 1유형(텍스트) | 36 / 0 | HOLD 수치 제외(지역별 물량, +44%/3.9만, 조기모집 조건). 56,000·35,000·21,000·5년 평균 28,000의 2배만 사용. "입주자 모집 계획 · 실제 입주 완료 물량 아님" 추가 |

## 생산 규칙 반영
- **출처 URL·발표일 자동 삽입**
  - 하단 출처 줄에 발표기관, 발표일(시각 포함), 이용조건, 짧은 URL(`korea.kr · newsId=…`)을 넣는다.
  - 마지막 장면에 **종료 출처 카드**(`source_card`)를 넣는다. 원문 URL 전체, 참고 원문, 이용조건, 검증 상태를 job JSON에서 자동으로 채운다.
- **유튜브 설명란 자동 생성**
  - `publish_metadata.json`의 `description`에 요약, 공식 원문 링크 전체, 발표일, 이용조건, 단서, 검증 상태를 넣는다.
  - `visibility`는 `NOT_UPLOADED`, `upload_allowed`는 게이트 승인 전까지 `false`다.
- **외부 언론사 사진·영상**은 쓰지 않았다(`contains_third_party_media: false`). 공식 발표 수치와 자체 제작 그래픽만 쓴다.
- **`source_manifest.json`**: 화면에 나오는 모든 숫자를 원장 claim과 1:1로 대조한 결과(PASS / HOLD / NOT_IN_LEDGER), 이용조건, 근거, 게이트 사유를 담는다.
- **검증 승인 분리(R2) 유지**
  - `verification.status`만 바꿔서는 공개본이 만들어지지 않는다.
  - 게이트 결과
    - VIDEO_01: HOLD 수치 9건이 남아 있고 승인이 없다.
    - VIDEO_02: 이용조건 HOLD이고 승인이 없다.
    - VIDEO_03: **사람 승인만 남았다**. 수치·출처·이용조건은 모두 통과했다.

## 결과 파일
- 영상별 파일은 `projects/df-motion/jobs/DF-NEWS-MOTION-GOLDEN-R1-20261128/out/<VIDEO>/<vN>/`에 있다. 버전 이력을 이어 가기 위해 R1 폴더를 쓴다.
  - MP4, `card_NN.png`, `thumb_{A,B}.png`
  - `input.json`(실제 렌더 입력), `edits.json`
  - `source_manifest.json`, `publish_metadata.json`, `gate.json`, `result.json`(ffprobe, 소요시간, sha256)
- 통합 파일은 이 폴더의 `source_manifest.json`, `publish_metadata.json`, `MANIFEST.md`(경로·SHA256·커밋)다.

## 재생성 / 수정
엔진 폴더 `projects/df-motion/skills/df-motion-generator/v0.1`에서 실행한다.
```bash
J=../../../jobs/DF-NEWS-MOTION-GOLDEN-R1-20261128/input; P=../../../jobs/DF-NEWS-MOTION-SOURCE-PATCH-R4-20261128/patches
node scripts/news.mjs --job $J/VIDEO_02_nps_fund.json --patch $P/VIDEO_02_source_patch.json                        # 같은 내용 → 새 버전
node scripts/news.mjs --job $J/VIDEO_02_nps_fund.json --patch $P/VIDEO_02_source_patch.json --set hook.title="새 제목"
node scripts/news.mjs --job $J/VIDEO_03_public_housing.json --patch $P/VIDEO_03_source_patch.json --release       # 게이트 승인 전이면 거부(exit 3)
```
