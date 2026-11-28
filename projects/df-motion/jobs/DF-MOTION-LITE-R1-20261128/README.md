# DF MOTION LITE R1

JOB_ID: DF-MOTION-LITE-R1-20261128 · 경량 생산라인. 정적 카드 4장으로 15초 9:16 영상(1080×1920, 30fps)을 만든다.
R1·R2 엔진은 그대로 두었다. 추가한 파일은 `src/lite/LiteCard.tsx`, `scripts/lite.mjs`, `lite.schema.json` 세 개다.

- 카드: 기존 Remotion 렌더러로 정지 이미지(PNG)를 만든다. 레이어는 배경(base)과 핵심 숫자(hero) 두 장이다. 번들은 캐시하고, 브라우저 1개로 8장을 병렬 렌더한다.
- 영상: FFmpeg만 쓴다. 배경 카드는 움직이지 않는다. 핵심 숫자에는 POP/FADE/SLIDE/HIGHLIGHT 중 하나를 쓰고, 카드 전환은 slide/fade/cut 중 하나를 쓴다.
- 검증: 기존 `verification/approval_ledger.json` 게이트를 재사용한다. 워터마크는 `--release`를 붙이고 게이트를 통과할 때만 빠진다.

| 결과 | 카드 | 영상 | 전체 | ffprobe |
|---|---|---|---|---|
| LITE_V03 v1 (공공주택, pop/slide) | 1.46s | 6.80s | 8.96s | PASS |
| LITE_V01 v1 (의료비, highlight/fade, 사례 HOLD 표시) | 1.54s | 6.79s | 9.09s | PASS |

첫 실행(번들 캐시 없음)은 카드 단계 4.21s, 전체 12.9s였다.

```bash
cd projects/df-motion/skills/df-motion-generator/v0.1
node scripts/lite.mjs --job ../../../jobs/DF-MOTION-LITE-R1-20261128/input/LITE_V03_public_housing.json
# JSON만 바꿔 다른 뉴스 만들기: 새 input JSON을 지정한다
node scripts/lite.mjs --job ../../../jobs/DF-MOTION-LITE-R1-20261128/input/LITE_V01_medical_cost.json
# 한 항목 수정 → 자동으로 다음 버전 생성(기존 버전은 덮어쓰지 않음)
node scripts/lite.mjs --job <json> --set cards.0.title="새 제목" --set cards.1.hero.text="3.5만" \
  --set style.palette.primary="#E8590C" --set style.titleSize=90 --set style.motion.hero=slide --set style.motion.transition=cut
```
COUNT 모션은 이 경로에 없다. FFmpeg 정지 레이어 방식으로는 숫자가 올라가는 효과를 만들 수 없기 때문이다. 필요하면 기존 Remotion 렌더러(news.mjs)를 쓴다.
