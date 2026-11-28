---
name: df-motion-generator
description: JSON 한 장(제목·강조 키워드·수치 데이터·브랜드 컬러)으로 9:16 세로형(1080x1920, 30fps, H.264) 모션그래픽 MP4를 로컬에서 자동 렌더링한다. 지표 카운트업/스프링 바 차트(metric_counter), 키네틱 타이포그래피/3단 카드(kinetic_typography) 템플릿 제공. "모션그래픽", "숏폼 지표 영상", "카운트업 영상", "키네틱 타이포", "릴스/쇼츠 인포그래픽" 요청에 사용.
---

# DF MOTION GENERATOR SKILL v0.1
REGISTRY: DF-SKILL-MOTION-GEN-001
LINEAGE: DF_MOTION_SKILL_CANDIDATES · M-SKILL-01 (Remotion) / M-SKILL-03 (remotion-ad-factory, JSON→render)
ROLE: 데이터·문장 입력 → 브랜드 컬러 9:16 모션그래픽 MP4 자동 빌드
STATUS: v0.1 WORKING · 샘플 2종 렌더·ffprobe 게이트 PASS (2026-11-28)
COST: 0원 — 유료 영상 생성 API(Runway/Kling 등) 호출 없음. Remotion + React/TS + 로컬 Chromium + FFmpeg

## Purpose
숏폼용 정보형 모션그래픽을 "디자인 작업"이 아니라 "데이터 입력"으로 만든다. 콘텐츠(텍스트·숫자·색)만 바꾸고 레이아웃·타이밍·모션 규칙은 템플릿이 고정한다. 같은 입력이면 항상 같은 프레임이 나온다(결정적 렌더).

## Spec source note
브릿지 문서 `DF_MOTION_BRIDGE/DF_MOTION_TECH_SPEC_R01`(Google Doc, 2026-11-28 02:19 생성)은 조회 시점에 **본문이 비어 있었다.** v0.1 규칙은 작업지시서(CLAUDE CODE WORK ORDER: DF MOTION SKILL & 2 SAMPLE RENDERING)와 `DF_MOTION_SKILL_CANDIDATES` 시트(M-SKILL-01/03)를 근거로 작성했다. TECH_SPEC가 채워지면 아래 Motion rules와 대조해 v0.2에서 갱신할 것.

## Quick start (CLI)
```bash
cd projects/df-motion/skills/df-motion-generator/v0.1
npm ci                                                   # 최초 1회 (remotion, pretendard, ajv)
node scripts/build.mjs --input my.json --out out/my.mp4  # 영상 1개
node scripts/build.mjs --input my.json --still 150       # 150번째 프레임 PNG 시안
npm run samples && npm run verify                        # 샘플 2종 재렌더 + ffprobe 검증
```
- 입력은 렌더 전에 `config.schema.json`으로 검증된다(실패 시 exit 1, 필드별 오류 출력).
- Chromium: `/opt/pw-browsers/chromium_headless_shell` → `/opt/pw-browsers/chromium` 순으로 자동 탐색, `DF_CHROME=/path/to/chrome`로 지정 가능. 없으면 Remotion이 headless shell을 내려받는다.
- 폰트: npm `pretendard`(OFL-1.1) woff2를 빌드 시 `public/fonts/`로 복사해 번들 — 시스템 폰트 의존 없음.

## Input contract (`config.schema.json`)
| field | 필수 | 용도 |
|---|---|---|
| `template` | ✅ | `metric_counter` \| `kinetic_typography` |
| `title` | ✅ | 후킹 타이틀(`\n` 줄바꿈). kinetic에서 `sentences` 없으면 대체 |
| `brand.primary` | ✅ | 메인 컬러 `#RRGGBB`. `accent`/`background`/`text`/`name` 선택 |
| `keywords[]` | | 강조 단어. 타이틀·문장에서 일치 단어에 액센트/하이라이트 박스 |
| `metrics[]` | metric_counter | `{label, value, prefix?, unit?, decimals?, highlight?}` 최대 5개. `highlight` 항목(없으면 마지막)이 히어로 숫자 |
| `sentences[]` | kinetic | 최대 4줄, 줄 폭 초과 시 자동 폰트 축소 |
| `cards[]` | kinetic | 3단계 카드 `{step?, title, body?}` |
| `callout` | | 마무리 요약/CTA |
| `footnote` | | 하단 고지(예: "※ 예시 데이터") |
| `durationSec` | | 기본 10 / 12초. 모든 씬 경계가 비례 스케일 |

## Templates & timeline
**metric_counter (10s 기준)**
- 0–2s 후킹 인트로: 키워드 필 배지 pop → 타이틀 단어별 스프링 스태거(4f) → 서브타이틀 fade-up
- 2–7s 히어로 숫자 ease-out cubic 카운트업(2.2s) + 비교 막대 스프링 성장(0.35s 스태거)·값 라벨 동시 카운트업, 히어로 막대 액센트 글로우, 완료 후 1Hz 펄스
- 7–10s 요약 콜아웃: 첫/끝 지표 배수(×N) 카운트업 + 글래스 카드 + `#키워드` 칩 pop

**kinetic_typography (12s 기준)**
- 배경: 다크 + 네온 원근 그리드 스크롤 + 플랫 그리드 + 이동 오브 + 비네트
- 0–6.3s 문장 단어별 팝업(스프링, 스태거 자동 계산). 키워드가 착지할 때마다 **단일 하이라이트 박스가 이전 키워드 위치에서 스프링으로 트래킹 이동**(첫 키워드는 좌→우 와이프)
- 6.3s 문장 블록이 상단으로 도킹(0.6배)
- 6.6s~ 카드 01→02→03 오른쪽에서 회전 슬라이드 인(0.75s 간격), 현재 카드 액센트 글로우
- 10.2s 콜아웃 pop + 네온 언더라인 와이프

## Motion rules (fixed)
1. 등장은 선형 금지 — `POP`(damping 12, stiffness 180) 또는 `SETTLE`(damping 200) 스프링만 사용 (`src/lib/motion.ts`).
2. 숫자는 `Easing.out(cubic)` 카운트업 + `tabular-nums`(자릿수 흔들림 방지) + `ko-KR` 천단위 구분.
3. 텍스트 레이아웃은 캔버스 측정으로 결정적 계산(측정 전 폰트 로드 완료를 `delayRender`로 보장).
4. 안전 영역: 좌우 80px, 상단 110px, 하단 60px 이상 여백. 본문 최소 26px, 헤드라인 100px+.
5. 컬러는 brand 4색(primary/accent/background/text)만 사용, 투명도 변형만 허용.
6. 출력 고정: 1080x1920, 30fps, H.264 High, yuv420p **BT.709 TV range**, CRF 18.

## Output gate (`scripts/verify.py`)
ffprobe로 해상도·fps·코덱(h264)·pix_fmt(yuv420p)·프레임 수·길이를 검사하고 JSON 리포트 출력, 하나라도 어긋나면 exit 1. (v0.1 개발 중 Remotion 기본값이 full-range `yuvj420p`를 내보내는 것을 이 게이트가 잡아 `colorSpace: 'bt709'`로 수정함.)

## Output JSON (agent return)
{"skill":"df-motion-generator","version":"0.1","input":"","output":"","template":"","width":1080,"height":1920,"fps":30,"codec":"h264","duration_sec":null,"verify":"PASS|FAIL","errors":[]}

## Guardrails
- 수치·수익 주장은 실제 근거가 없으면 `footnote`에 "예시 데이터" 명시. 광고 집행 전 표시광고법 검토는 M-SKILL-05(ad-compliance-storyboard) 게이트를 거칠 것.
- Remotion 라이선스: 개인·3인 이하 사업체 무료, 그 이상 회사는 Remotion Company License 필요(remotion.dev/license).
- 외부 네트워크 호출은 `npm ci`(패키지 설치) 외 없음. 렌더 중 API 키 불필요.

## Files
```
SKILL.md                 이 문서
config.schema.json       입력 스키마 (draft-07)
package.json / lock      remotion 4.0.547, pretendard 1.3.9, ajv
src/Root.tsx             Composition "DFMotion" (calculateMetadata로 길이 결정)
src/templates/*.tsx      MetricCounter / KineticTypography
src/lib/{fonts,motion}.ts 폰트 로더·텍스트 측정 / 스프링 프리셋·카운트업
scripts/build.mjs        검증 → 번들 → 렌더 CLI
scripts/verify.py        ffprobe 게이트
examples/*.json          샘플 입력 2종
out/*.mp4                샘플 렌더 결과 + verify_report.json
```
