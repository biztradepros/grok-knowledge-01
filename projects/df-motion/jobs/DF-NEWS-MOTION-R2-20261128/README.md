# DF NEWS MOTION R2

JOB_ID: DF-NEWS-MOTION-R2-20261128 · CONTROL: ROOM-16
GOLDEN R1 결과물(MP4·카드·JSON)은 수정하지 않았다. R1 입력에는 `style.preset`이 없으므로 R1 렌더러 경로를 그대로 사용한다.
공개 게시는 없었고, 유료 API 호출도 없었다.

## 1. 스타일 비교 — VIDEO 01, 같은 데이터로 3종
장면 수치와 출처는 R1 `VIDEO_01_medical_cost.json`과 같다(생성 시 자동 검사). 스타일마다 바꾼 것은 `hook`, `style`(palette·preset), `disclaimer`, 그리고 C의 `captions`/`narration`뿐이다.

| | A 전문 방송 뉴스형 `broadcast` | B 생활경제·할인형 `savings` | C 쇼츠 키네틱형 `shorts` |
|---|---|---|---|
| 첫 3초 제목 | 하단 자막바 헤드라인: "7개 질병군 포괄수가 6년 만에 전면 개정" + 부제 | 질문형 "맹장 수술, 내년엔 얼마 낼까?" + 형광펜 강조 + "35만 원 아낌" 스티커 | 한 화면 한 구절 3비트: 수술비 / **35만 원** / 줄어든다 |
| 숫자 표현 | 표: 기존 · 개정 · 변화(−35만 원, −28.7%) | 가격표 카드: 기존가 취소선 → 새 가격, "OO 아낌" 태그 | 항목별 단독 화면: 취소선 기존가 → 초대형 새 가격 → 노란 −35만 원 |
| 장면 전환 | 좌→우 와이프, 과감쇠 스프링(damping 200) | 팝·바운스(damping 10) | 하드컷 + 흰 플래시 4f, 숫자 슬램 + 흔들림 |
| 가독성 | 본문 62~76px, 차분한 대비, 하단 출처 티커 | 밝은 배경, 진한 글자, 카드 단위 정보 묶음 | 검정 배경, 118~230px, 한 화면 한 메시지, 하단 자막 |

| 스타일 | ffprobe | 길이 | 용량 | 오디오 스트림 | 영상 렌더 | 카드 5장 렌더 | 검증 게이트 | 공개본 |
|---|---|---|---|---|---|---|---|---|
| A | PASS h264 1080x1920 30fps yuv420p | 900f / 30s | 2.73MB | 0 | 32.6s | 2.7s | HOLD | 아님(워터마크) |
| B | PASS h264 1080x1920 30fps yuv420p | 900f / 30s | 2.08MB | 0 | 35.0s | 2.9s | HOLD | 아님(워터마크) |
| C | PASS h264 1080x1920 30fps yuv420p | 900f / 30s | 1.98MB | 0 | 32.4s | 2.9s | HOLD | 아님(워터마크) |

- 첫 3초 프레임: `out/VIDEO_01_STYLE_X/v1/*_first3s.png`(0.5/1.5/2.5초)
- 네 버전 비교: `out/STYLE_COMPARE_first3s_R1_A_B_C.png`(R1 · A · B · C 순서)
- R04 단서("사례별 금액이며 보편적 실부담 보장 아님")를 반영해 세 스타일 모두 "※ 보건복지부 제시 사례 기준 · 개인별 실부담은 다를 수 있음"을 화면에 표시한다.

## 2. 음성 및 자막
- **현재 MP4의 오디오 스트림은 R1 4개와 R2 3개 모두 0개다.** `result.json`의 `audio_streams`에 기록되어 있다.
- 설계는 job JSON의 선택 필드 두 개다.
  - `narration`
    - `segments[{scene, text}]`: 장면별 문장
    - `audio.src`: `public/` 아래의 **로컬 파일만** 쓴다. 녹음본이나 승인된 TTS 결과물이다.
    - `wordTimings[{start, end, text}]`: 로컬 faster-whisper 결과 등 정밀 타이밍. 있으면 우선한다.
    - `tts.engine`: none / file / local. `approvedPaidApi`는 스키마상 `false`만 허용한다.
  - `captions.enabled`
    - 자막은 segments를 14자 어절 단위로 나눠 장면 길이에 글자 수 비례로 배분한다. 자막 사이 간격을 0으로 두어 깜빡임을 막는다.
    - `wordTimings`가 있으면 그 시간을 따른다.
- 시연은 스타일 C에서 했다. 자막을 켰고 음성은 끈 상태(`narration.enabled=false`, `tts.engine=none`)다. 렌더러는 네트워크 TTS를 호출하지 않는다.
- **음성: HOLD.** 이 환경에는 무료 로컬 한국어 TTS가 설치되어 있지 않다. 유료 TTS는 승인 없이 쓰지 않는다. 녹음 파일을 `public/audio/…`에 두고 `narration.enabled=true`, `audio.src`를 지정하면 같은 명령으로 음성이 들어간다.
- 내레이션 문장의 숫자도 검증 게이트 검사 대상이다.

## 3. 검증 승인 분리
`verification.status`만 바꿔서는 공개용(워터마크 없는) 영상이 만들어지지 않는다.

- **원장**: `projects/df-motion/verification/approval_ledger.json`
  - 원천자료별 근거(Drive 문서 ID와 수정 시각), 공식 원문 URL, 이용조건, 수치 단위 claim(PASS/HOLD), 사람 승인을 기록한다.
  - 내용은 NEWS_SOURCE_EVIDENCE_20261128_R04를 옮겨 적은 것이다. Gemini는 PASS, GPT는 PARTIAL로 판정이 갈린 항목은 보수적으로 HOLD로 기록했다.
- **게이트**: `scripts/lib/gate.mjs`. `news.mjs --release`일 때만 워터마크를 제거하며, 아래 조건을 모두 만족해야 한다.
  1. `verification.status=VERIFIED`(필요하지만 충분하지 않음)
  2. 원장 항목과 근거가 있음
  3. 출처 URL이 원장의 공식 원문 목록에 있음
  4. 이용조건이 PASS
  5. **화면에 나오는 모든 숫자가 PASS claim으로 덮임**. 숫자는 만·억·조와 날짜 표기를 정규화해서 비교한다.
  6. 사람 승인자가 있음(에이전트 이름은 거부)
  7. 승인 시점 내용 해시(`dataSha256`)가 현재 내용과 같음
- **승인 기록**: `scripts/approve.mjs`
  - 대화형 터미널에서 사람이 sourceId를 직접 입력해야 기록된다.
  - 비대화형(에이전트·CI) 실행, 에이전트 이름, HOLD 수치가 남은 내용은 거부한다.
- job 스키마에는 `release` 필드가 없다. 따라서 JSON이나 `--set`으로 공개 플래그를 넣을 수 없다.

시험 결과(시험용 산출물은 저장소 밖에만 두었다):

| 시험 | 결과 |
|---|---|
| T1 `--set verification.status=VERIFIED --release` | 거부(exit 3). 근거 없는 수치 19건, 승인 없음 |
| T2 `--set release={"approved":true}` | 스키마 검사에서 거부 |
| T3 `approve.mjs`를 에이전트 셸에서 실행, 승인자 이름 "Claude" | 거부(non-TTY) |
| T4 모든 조건을 갖춘 **임시 시험 원장** + `--release` | 게이트 PASS, 워터마크 없는 카드 생성(경로 동작 확인용, 커밋 안 함) |
| T5 T4 승인 뒤 수치 하나 변경(1,132→1,200) | 거부. dataSha256 불일치, 근거 없는 수치 |

현재 게이트 상태는 모두 HOLD다(`out/GATE_STATUS_ALL.json`).
- R1 VIDEO_01 / A / B / C: 122→87·169→122·16→0만 원과 사례 3건이 HOLD claim이고, 승인도 없다.
- R1 VIDEO_02: 출처가 매일신문으로 되어 있어 원장의 공식 원문이 아니다. 원장 공식 출처는 국민연금공단 기금운용본부다. 이용조건도 HOLD이고 승인이 없다.
- R1 VIDEO_03: +44%, 지역별 물량, 조기 모집 조건이 HOLD claim이고 승인이 없다.

## 수정 명령
엔진 폴더 `projects/df-motion/skills/df-motion-generator/v0.1`에서 실행한다.
```bash
J=../../../jobs/DF-NEWS-MOTION-R2-20261128/input/VIDEO_01_style_C_shorts.json
node scripts/news.mjs --job $J --only video,cards                          # 같은 버전 재생성은 거부(원본 보존)
node scripts/news.mjs --job $J --set hook.title="새 제목" --only video,cards  # → v2
node scripts/news.mjs --job $J --set style.preset=broadcast                 # 같은 데이터로 다른 스타일
node scripts/news.mjs --job $J --set style.speed=1.2 --set style.fontScale=1.1 --set style.palette.accent="#00E5FF"
node scripts/news.mjs --job $J --set captions.enabled=false                 # 자막 끄기
node scripts/news.mjs --job $J --set narration.enabled=true --set 'narration.audio={"src":"audio/v01.m4a"}'  # 녹음본 추가
node scripts/news.mjs --job $J --release                                    # 공개본: 게이트 통과 시에만 생성
```
