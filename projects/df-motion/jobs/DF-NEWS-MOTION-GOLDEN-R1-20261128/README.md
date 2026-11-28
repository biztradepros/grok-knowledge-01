# DF NEWS MOTION GOLDEN R1

JOB_ID: DF-NEWS-MOTION-GOLDEN-R1-20261128 · CONTROL: ROOM-16 · EXECUTION: CLAUDE CODE
엔진: `projects/df-motion/skills/df-motion-generator/v0.1` (Remotion, 기존 MetricCounter 엔진의 spring·3f stagger·카운트업·Pretendard·하이라이트 재사용)
비용: 0원. 로컬 렌더만 사용했고, 공개 게시·유료 API·결제는 없습니다.

## 결과
| 영상 | ffprobe | 규격 | 길이 | 용량 | 영상 렌더 | 카드 / 썸네일 | 검증 |
|---|---|---|---|---|---|---|---|
| VIDEO_01 v1 | PASS | h264 1080x1920 30fps yuv420p | 900f / 30s | 4.02MB | 40.3s | 5장 / 2개 | UNVERIFIED |
| VIDEO_02 v1 | PASS | h264 1080x1920 30fps yuv420p | 900f / 30s | 3.97MB | 41.3s | 5장 / 2개 | UNVERIFIED |
| VIDEO_03 v1 | PASS | h264 1080x1920 30fps yuv420p | 900f / 30s | 4.02MB | 40.3s | 6장 / 2개 | UNVERIFIED |
| VIDEO_01 v2 | PASS | h264 1080x1920 30fps yuv420p | 900f / 30s | 3.99MB | 41.5s | 5장 / 2개 | UNVERIFIED |

- 카드뉴스 렌더 약 3초, 썸네일 렌더 약 1.3초, 번들링 약 2초입니다. 버전별 정확한 값은 `out/<VIDEO>/<vN>/result.json`에 있습니다.
- VIDEO_01 v2는 수정 시스템 시연본입니다. `--set`으로 첫 3초 제목 한 항목만 바꿨고, v1 MP4와 input.json은 sha256이 그대로입니다.

| 영상 | 근거 | 수치 출처 |
|---|---|---|
| VIDEO_01 의료비 전후 비교 | NEWS_A_20261128_R01 #1 | 보건복지부 보도자료 (정책브리핑, 2026-11-27) |
| VIDEO_02 국민연금 적립금 변화 | NEWS_C_20261128_R01 #1 | **언론 보도**(매일신문 2026-11-27). 기금운용본부 공시 원문은 아님 |
| VIDEO_03 공공주택 공급 구성 | NEWS_C_20261128_R01 #3 | 국토교통부 보도자료 (정책브리핑). 발표일 11-26은 기사 ID 기준 추정 |

## 검증 상태: 세 영상 모두 "검증 전 시안" 워터마크
렌더 환경에서 korea.kr 원문에 접속할 수 없었습니다(네트워크 프록시 403). 그래서 원문과 수치를 직접 대조하지 못했고, 지시서 규칙에 따라 세 영상의 영상·카드·썸네일 모두에 워터마크를 넣었습니다. 사유는 각 JSON의 `verification.note`에 있습니다.
원문을 대조한 뒤에는 `--set verification.status=VERIFIED`로 한 줄만 바꿔 새 버전을 렌더하면 워터마크가 빠집니다.

## 폴더
```
input/VIDEO_0N_*.json         기준 입력 (영상·카드뉴스·썸네일 공통 JSON). 직접 고치지 않고 --set/--patch로 파생
out/VIDEO_0N/vK/
  VIDEO_0N_vK.mp4             30초 9:16 영상
  VIDEO_0N_vK_card_NN.png     카드뉴스 (1080x1350, 장면별 1장)
  VIDEO_0N_vK_thumb_{A,B}.png 썸네일 후보 2개 (1080x1920)
  input.json                  실제로 렌더된 최종 JSON (재현용)
  edits.json                  (v2~) 기준 JSON에 적용한 수정 내역
  result.json                 파일 목록·렌더 소요시간·ffprobe 결과
```

## 수정 방법
엔진 폴더에서 실행합니다.
```bash
cd projects/df-motion/skills/df-motion-generator/v0.1
JOB=../../../jobs/DF-NEWS-MOTION-GOLDEN-R1-20261128/input/VIDEO_01_medical_cost.json
```
- 수정 내용이 있으면 **자동으로 다음 버전(v2, v3, …)** 폴더에 렌더됩니다.
- 기존 버전 폴더는 덮어쓰지 않고 거부됩니다(V1 원본 보존). 기준 입력 JSON도 바뀌지 않습니다.

| 바꾸고 싶은 것 | 명령 |
|---|---|
| 첫 3초 제목 | `node scripts/news.mjs --job $JOB --set hook.title="새 제목" --set 'hook.highlight=["강조어"]'` |
| 글자 크기 전체 | `--set style.fontScale=1.1` (0.7~1.3) |
| 제목 글자 크기 | `--set style.titleSize=100` (줄바꿈 자동 재계산) |
| 색상 | `--set style.palette.accent="#FF8A3D"` (background/primary/accent/before/text/muted/warning) |
| 애니메이션 속도 | `--set style.speed=1.3` (장면 길이는 그대로, 장면 안 모션만 빨라짐) |
| 차트 수치/라벨 | `--set scenes.2.items.0.after=87` · `--set scenes.2.title="새 제목"` |
| 장면 길이 | `--set scenes.2.durationSec=9 --set scenes.4.durationSec=7` (합이 30초를 넘거나 모자라면 마지막 장면이 흡수) |
| 검증 완료 처리 | `--set verification.status=VERIFIED` (워터마크 제거) |
| 여러 항목 묶음 | `--patch my_edits.json` (바꿀 필드만 담은 부분 JSON. 배열은 인덱스별 병합) |
| 일부만 다시 렌더 | `--only video` / `--only cards,thumbs` |

- 입력은 렌더 전에 `news.schema.json`으로 검증됩니다. 예를 들어 줄당 18자 초과, 색상 형식 오류, 1080x1920/30fps 외 규격은 거부됩니다.
- 같은 버전을 꼭 다시 만들어야 할 때만 `--force`를 씁니다.

## 장면 타입 (JSON `scenes[]`)
- `hook`: 첫 3초 제목. 내용은 `hook.title`·`hook.highlight`·`hook.kicker`·`hook.subtitle`에서 가져옵니다.
- `kinetic`: 문장을 단어별로 팝업하고 강조어에 하이라이트 박스를 그립니다.
- `compare_bars`: 전후 비교 막대입니다. 개정 막대가 기존 길이에서 줄거나 늘어나고 변화량 칩이 뜹니다. `decimals`, `deltaUnit`, `better: up|down` 옵션이 있습니다.
- `counter`: 숫자 카운트업입니다. `from`을 주면 그 값에서 출발해 카운트다운도 됩니다.
- `bars`: 구성비 가로 막대입니다. `group`, `highlight`, `total` 옵션이 있습니다.
- `summary`: 요약 문장과 콜아웃 박스입니다.
