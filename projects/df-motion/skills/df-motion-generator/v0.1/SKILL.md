---
name: df-motion-generator
description: JSON 한 장(제목·강조 키워드·수치 데이터·브랜드 컬러)으로 9:16 세로형(1080x1920, 30fps, H.264) 모션그래픽 MP4를 로컬에서 자동 렌더링한다. 지표 카운트업/스프링 바 차트(MetricCounter), 키네틱 타이포그래피 하이라이트/3단 카드(KineticTypography) 컴포지션 제공. "모션그래픽", "숏폼 지표 영상", "카운트업 영상", "키네틱 타이포", "릴스/쇼츠 인포그래픽" 요청에 사용.
---

# DF MOTION GENERATOR SKILL v0.1
REGISTRY: DF-SKILL-MOTION-GEN-001
SPEC: DF_MOTION_TECH_SPEC_R01 (JOB_ID DF-MOTION-PIPELINE-W01-20261128) · 근거 원장 DF_MOTION_11_SOURCES_FULL_TRANSCRIPTS
LINEAGE: DF_MOTION_SKILL_CANDIDATES · M-SKILL-01 (Remotion) / M-SKILL-03 (JSON→render)
ROLE: 데이터·문장 입력 → 브랜드 컬러 9:16 모션그래픽 MP4 자동 빌드
STATUS: v0.1 WORKING · spec R01 정렬 완료 · 샘플 2종 + spec 기본값 2종 ffprobe PASS (2026-11-28)
COST: 0원 — 유료 영상 생성 API(Runway/Kling 등) 호출 없음. Remotion 4.0.547 + React/TS + 로컬 Chromium + FFmpeg

## Purpose
숏폼 정보형 모션그래픽을 "디자인 작업"이 아니라 "데이터 입력"으로 만든다(spec Rule 3: single component, multi-rendering). 콘텐츠(텍스트·숫자·색)만 바꾸고 레이아웃·타이밍·모션 규칙은 컴포지션이 고정한다. 같은 입력이면 항상 같은 프레임이 나온다(결정적 렌더).

## Quick start
```bash
cd projects/df-motion/skills/df-motion-generator/v0.1
npm ci        # 최초 1회. postinstall이 Pretendard TTF를 public/fonts/로 복사

# A) DF CLI: 스키마 검증 → 렌더 (권장)
node scripts/build.mjs --input my.json --out out/my.mp4
node scripts/build.mjs --input my.json --still 150          # 150f 시안 PNG
node scripts/build.mjs --input both.json --composition KineticTypography   # 중첩형에 두 컴포지션이 다 있을 때

# B) spec R01 CLI 그대로
npx remotion render src/index.ts MetricCounter out/sample_01_metric_counter.mp4 --props=config.json
npx remotion render src/index.ts KineticTypography out/sample_02_kinetic_typography.mp4 --props=config.json

# 샘플 재렌더 + 검증
npm run samples && npm run verify
```
- 렌더 설정(코덱 h264, yuv420p, **BT.709 TV range**, CRF 18, Chromium 경로)은 `remotion.config.ts`(경로 B)와 `scripts/build.mjs`(경로 A)에 동일하게 박혀 있다.
- Chromium: `$DF_CHROME` → `/opt/pw-browsers/chromium_headless_shell` → `/opt/pw-browsers/chromium` 순 자동 탐색. 없으면 Remotion이 headless shell을 내려받는다.
- 경로 B는 스키마 검증을 하지 않는다. 입력이 확실하지 않으면 경로 A를 쓴다.

## Compositions
| id | 길이 | 입력 |
|---|---|---|
| `MetricCounter` | 300f (10s) | spec 중첩형 `metricCounter` 또는 평면형 |
| `KineticTypography` | 360f (12s) | spec 중첩형 `kineticTypography` 또는 평면형 |
| `DFMotion` | template에 따라 | 평면형 `template` 필드로 선택 (경로 A 기본값) |

`durationSec`를 주면 모든 타임라인 프레임이 비례 스케일된다.

## Input contract (`config.schema.json`, 두 형식 모두 허용)
**(B) spec R01 §2.2 중첩형** — brand 생략 시 spec 팔레트 사용
- `metricCounter`: `badgeText`, `title`*, `targetNumber`*(카운트업 숫자), `unit`, `chartData`*[`{label, value, isHighlight}`], `summaryText`
- `kineticTypography`: `hookText`*(12~16자 어절 자동 줄바꿈), `highlightWords`, `steps`*[`{stepNumber, title, description}`], `ctaText`*
- 예시: `examples/spec_r01_defaults.json` (spec §3.1 defaultProps 그대로)

**(A) DF 평면형** — `template`*, `title`*, `brand.primary`* + `badge`, `subtitle`, `keywords[]`, `metrics[]`(`{label,value,prefix,unit,decimals,highlight}`), `hero`, `sentences[]`, `cards[]`(`{step,title,body}`), `callout`, `footnote`, `brand{accent,background,text,name}`, `durationSec`
- 예시: `examples/sample_01_metric_counter.json`, `examples/sample_02_kinetic_typography.json`

정규화는 `src/lib/normalize.ts` 한 곳에서 한다. Remotion은 defaultProps를 입력에 병합하므로, `template`이 있는 입력은 항상 평면형으로 해석한다.

## Timelines (spec R01 §3.3 / §3.4)
**MetricCounter (300f)**
- 0–60f 뱃지 + 후킹 타이틀 스프링 인트로(단어 3f 스태거) → ~54f 헤더가 상단으로 도킹해 유지
- 60–210f 핵심 숫자 카운트업 `interpolate + Easing.out(Easing.exp)`, 비교 막대 3f 시차 스프링 상승, 막대 값 라벨 동시 카운트업
- 210–300f 최고 성과 막대 네온 글로우 강화(spec 팔레트 `#10B981`) + 하단 요약 콜아웃 박스 팝업 + 키워드 칩 3f 스태거, 차트는 화면 유지

**KineticTypography (360f)**
- 배경: 다크 + 미세 그리드 + 네온 원근 그리드 스크롤 + 비네트
- 0–90f 훅 문장 단어별 팝업(3f 스태거). `HighlightWord`: 첫 키워드 뒤 하이라이트 박스 `scaleX 0→1` 와이프 → 다음 키워드로 스프링 **트래킹** 이동. 박스가 85% 도착하기 전엔 글자를 반전하지 않음
- ~84f 훅 블록 상단 도킹(0.62x)
- 90 / 150 / 210f 카드 01·02·03 아래→위 슬라이드 인(`translateY 60→0`, `opacity 0→1`), 카드 내부 행 3f 스태거, 최신 카드 액센트 글로우
- 270f 전체 스택 0.92x 축소 정렬 → 280f CTA 배너(액센트 배경) 스프링 팝업 후 고정

## Motion rules (fixed, spec R01 Rule 2 / §2.3)
1. 모든 enter/exit 애니메이션은 `spring({damping: 14, stiffness: 120})` 하나만 사용(`src/lib/motion.ts` `SPRING`). 선형 이징 금지.
2. 리스트 요소(단어·막대·칩·카드 내부 행)는 **3프레임** 시차(`STAGGER`).
3. 숫자: `Easing.out(Easing.exp)` 카운트업 + `tabular-nums` + `ko-KR` 천단위.
4. 폰트: `public/fonts/Pretendard-{Regular,Bold,ExtraBold,Black}.ttf`(OFL-1.1, npm `pretendard`)를 `@remotion/fonts`로 로드. 네트워크 폰트·URL 에셋 금지.
5. 한글 줄바꿈은 어절 단위 12~16자(`wrapKorean`).
6. 텍스트를 캔버스로 측정하는 컴포넌트는 `useFontsReady()`를 호출한다. 폰트 로드 전 첫 렌더 측정값이 남아 단어 간격·박스 폭이 어긋나는 버그를 v0.1에서 실제로 겪었다.
7. 레이아웃은 1080x1920 기준 절대좌표. 안전 영역: 좌우 80px, 상단 70px, 하단 56px 이상.
8. 출력: 1080x1920, 30fps, H.264 High, yuv420p **BT.709 TV range**(Remotion 기본값 full-range `yuvj420p`는 사용 금지), CRF 18.

## Output gate (spec §4)
`python3 scripts/verify.py <mp4...>` — ffprobe로 해상도·fps(30/1)·codec(h264)·pix_fmt(yuv420p)·프레임 수·길이(10.000000 / 12.000000)를 검사하고 JSON 리포트를 출력한다. 하나라도 어긋나면 exit 1. **렌더할 때마다 실행.**

## Output JSON (agent return)
{"skill":"df-motion-generator","version":"0.1","composition":"","input":"","output":"","width":1080,"height":1920,"fps":30,"codec":"h264","duration_sec":null,"verify":"PASS|FAIL","errors":[]}

## News module (DF NEWS MOTION, 2026-11-28 추가)
JSON 하나로 30초 9:16 뉴스 영상, 카드뉴스 PNG(1080x1350), 썸네일 후보 2개를 함께 만든다. 출처·발표일은 항상 화면에 표시하고, `verification.status`가 VERIFIED가 아니면 "검증 전 시안" 워터마크를 넣는다.
```bash
node scripts/news.mjs --job <job.json>                          # vN = job.version
node scripts/news.mjs --job <job.json> --set hook.title="새 제목"  # 한 항목 수정 → 자동으로 다음 버전, 기존 버전 덮어쓰기 거부
```
- 스키마는 `news.schema.json`, 코드는 `src/news/{types,chrome,scenes,compositions}.tsx`, 컴포지션 ID는 `DFNewsVideo` / `DFNewsCard` / `DFNewsThumb`이다.
- 장면 타입: hook · kinetic · compare_bars · counter · bars · summary
- 수정 가능 항목: 제목, `style.fontScale`·`titleSize`, `style.palette.*`, 차트 `scenes.N.*`, `style.speed`
- 예시 작업과 수정 방법은 `projects/df-motion/jobs/DF-NEWS-MOTION-GOLDEN-R1-20261128/README.md`에 있다.
- 이 작업 중 엔진 버그 2건을 고쳤다.
  - `countUp`이 목표값에 1 못 미쳐 멈추던 문제: `Easing.out(exp)`가 끝점에서 0.999까지만 간다. 앞서 커밋한 v0.1 `out/sample_01_metric_counter.mp4`는 원본 보존을 위해 다시 렌더하지 않았고, 245%가 아닌 244%로 끝난다.
  - 한 글자 단위가 줄 끝에 고아로 남던 줄바꿈 문제("35만 / 원")

## News R2 추가 (2026-11-28)
- **스타일 프리셋**: `style.preset`은 broadcast / savings / shorts 중 하나다(`src/news/styled.tsx`). 프리셋이 없으면 R1 렌더러를 그대로 쓴다.
- **내레이션·자막(선택)**: `narration`(로컬 오디오 파일만, 유료 TTS는 스키마상 불가)과 `captions.enabled`.
- **검증 승인 분리**
  - 워터마크 제거는 `--release`와 `scripts/lib/gate.mjs` 통과로만 가능하다. 원장은 `projects/df-motion/verification/approval_ledger.json`이다.
  - 게이트는 화면의 모든 숫자를 PASS claim으로 확인하고, 사람 승인과 내용 해시를 대조한다.
  - 승인은 `scripts/approve.mjs`로만 기록하며, 대화형 터미널에서 사람이 실행해야 한다.
  - `verification.status`만 바꿔서는 워터마크가 빠지지 않는다.
- 작업 예시: `projects/df-motion/jobs/DF-NEWS-MOTION-R2-20261128/README.md`

## Not in v0.1 (spec R01 §1.1–1.2 → v0.2 backlog)
- Rule 1 Audio-First: 나레이션 → 로컬 faster-whisper 단어 타임스탬프 → `durationInFrames` 자동 결정, 큐 기반 등장
- FFmpeg 후처리: silenceremove, -14 LUFS 정규화, `-c copy` 병합, Time Map(원본→컷 타임스탬프)
- 알파 오버레이: ProRes 4444 / WebM VP9 렌더 후 FFmpeg overlay 합성
- 자막 번인(1줄 12~16자, zero-gap 플리커 방지)

## Guardrails
- 수치·수익 주장은 실제 근거가 없으면 `footnote`에 "예시 데이터"를 명시한다. 광고 집행 전 표시광고법 검토는 M-SKILL-05(ad-compliance-storyboard) 게이트를 거친다.
- Remotion 라이선스: 개인·3인 이하 사업체는 무료, 그보다 큰 회사는 Remotion Company License가 필요하다(remotion.dev/license).
- 외부 네트워크 호출은 `npm ci` 외에 없다. 렌더 중 API 키 불필요.
- 수정은 요소 하나 × 속성 하나 단위로 한다(소스 03 Rule 4). 예: "카드 3장이 동시에 떨어지니 3f 스태거".

## Files
```
SKILL.md / config.schema.json / package.json / remotion.config.ts / tsconfig.json
src/index.ts                         registerRoot
src/Root.tsx                         MetricCounter · KineticTypography · DFMotion 등록 (spec 기본값 = defaultProps)
src/compositions/MetricCounter.tsx   샘플 1
src/compositions/KineticTypography.tsx 샘플 2
src/components/HighlightWord.tsx     단어 레이아웃 + 하이라이트 박스 트래킹
src/lib/{motion,fonts,normalize}.ts  SPRING/STAGGER/카운트업 · 폰트 로드/측정/줄바꿈 · 입력 정규화
scripts/build.mjs                    스키마 검증 → 번들 → 렌더 CLI
scripts/stage-fonts.mjs              Pretendard TTF → public/fonts (postinstall)
scripts/verify.py                    ffprobe 게이트
examples/*.json                      샘플 2종 입력 + spec 기본값
out/sample_0{1,2}_*.mp4              샘플 렌더 결과 + verify_report.json
```
