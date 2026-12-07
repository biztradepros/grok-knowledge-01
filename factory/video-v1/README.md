# VIDEO FACTORY V1 (R165)

3~5초 9:16 무음 상품 모션그래픽 공장의 V1 고정본. **합성 소재만**. 실제 소재·사람 production 승인·무인 운영은 HOLD.

## 한 번에 재현
```
python3 factory/video-v1/reproduce.py OUT/
```
테스트 3묶음(스킬·도서관·공장 관문) → 도서관 입고 관문 → 레시피 병렬 18건 → V0.3 대표 2건 해시 대조(R162 와 같아야 함) → 레시피별 합성 MP4 1편 + 시안 3장 + 영수증 + MANIFEST + ZIP. 끝에 `OUT/v1_run.json`. 모두 통과해야 exit 0.

## 공장 관문 (실행 전)
```
python3 factory/video-v1/gate.py REQUEST.json
```
요청 하나에 판정 하나. 렌더·승인·공개를 하지 않는다. READY 는 "조건이 다 맞다"는 뜻일 뿐 실행 허가가 아니다.

| 판정 | 언제 |
|---|---|
| HOLD_ID | job_id / task_id / attempt(1 이상) 없음 |
| HOLD_DUPLICATE | 같은 job/task/attempt 가 이미 한 번 통과 (SQLite UNIQUE, 동시 24건 → 1건만 통과 시험) |
| HOLD_EVIDENCE | 상위 결과(예: Gemini A1) sha256 없음·불일치, 또는 카드에 시험 증거 없음 |
| HOLD_SOURCE | 라이선스 미확인·금지, 고정 커밋 없음 |
| HOLD_ROUTE | 이 모드에서 빌려줄 수 없음(상태·권리), 렌더 단계 스킬 없음 |
| HOLD_FIXTURE | production 인데 고정 합성 그림이거나 rights_ref 없음 |
| HOLD_APPROVAL | production 인데 현재 시안·입력에 맞는 사람 production 승인 없음 |
| READY_FOR_SYNTHETIC_QA | draft 모드, 모두 통과 |
| READY_FOR_APPROVED_EXECUTION | production 모드, 모두 통과 (지금 카탈로그로는 ROUTABLE 스킬이 없어 실제로는 HOLD_ROUTE) |

R165 페이지의 GPT 10건 참고표(JS, 미연동)를 판정 이름 그대로 실제 코드(route.py, render.read_approval, 고정 그림 해시)에 연결했다. 시험: `factory/video-v1/tests/test_gate.py` 10건.

## 10 스테이지
`VIDEO_FACTORY_V1.json`. implemented / external / mapping 으로 나눠, 실제로 도는 것과 원칙 대응만 한 것을 섞지 않는다.

## 고정 규칙
V1 은 위 재현이 통과한 커밋으로 고정한다. 이후 변경은 새 revision·새 커밋으로만 하고, 기존 커밋(34375dc, 35ee178, 718910e, 23d5a68)과 R162 증거는 고치지 않는다.

## 안 하는 것
결제·설치·공개·권한 확대·자동화 활성화 없음. n8n/Activepieces/HyperFrames/Remotion 연동 없음(매핑만). `claims.sqlite` 는 로컬 장부라 git 에 넣지 않는다.
