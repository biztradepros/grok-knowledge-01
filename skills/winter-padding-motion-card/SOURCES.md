# 출처 대조 — revision 4 (R163) / revision 3 (V0.3, R162) / revision 2 (R159-B)

접근일 2026-12-07. 외부 원문은 Firecrawl 로 공개 페이지를 직접 읽었다(GitHub API 는 이 세션 권한 밖). 코드는 복제하지 않았고 규칙만 옮겼다.

| ID | 출처 | 라이선스 | 확인 | 반영 |
|---|---|---|---|---|
| CMD | Notion `R159-COMMAND-01` | — | 직접 읽음 | 산출물·규칙 |
| A | Notion `R159-A-RESULT-01` (Gemini 관리형 run PrJ7yYBksRCMetW0hDVRK, GPT 중계) | — | 직접 읽음 | 아래 규칙 1~3 의 출발점 |
| R160-D | Notion `R160-D-DOT-RESULT-01` 공동 Skill V0.2 명세 | — | 직접 읽음 | 25/70% 타임라인, 승인 필드, QA 프레임·영수증, 3~5초 엄격 검사 |
| S1 | https://github.com/remotion-dev/skills | 저장소 페이지에 라이선스 표시 없음 → **미확인** | 존재 확인(최근 commit 95b307d) | 직접 반영 없음 |
| S1b | https://www.remotion.dev/docs/spring | Remotion 문서 | 기본값 damping 10, mass 1, stiffness 100, durationInFrames 확인. 기본값 frame 14 → 1.104 를 우리 구현이 재현(테스트) | 스프링 |
| S2 | https://github.com/heygen-com/hyperframes | **Apache 2.0** (LICENSE 및 "update license from MIT to Apache 2.0" commit) | 존재 확인 | 직접 반영 없음. "2.5D parallax, 1.05x drift" 는 이 페이지에서 **찾지 못함** |
| S3 | https://github.com/abdullatif06/claude-motion-director `SKILL.md`, `references/motion.md` | MIT (R160-D 독립 확인, 이번엔 미재확인) | 원문 읽음 | 스프링으로 움직임, 큰 물체 넘침 없음, 글은 마스크에서 올라옴, 페이드 금지, 프레임=시간의 순수 함수, 시드 난수, 스틸 먼저 |
| DOT-VISUAL-R1 | Notion 발췌 | — | 발췌 | 1080x1920, 하단 여백 330, 글자 커버리지 |

## A 의 세 규칙 판정

| A 규칙 | 판정 | 처리 |
|---|---|---|
| 1. 스프링 stiffness 100 / damping 10 | **부분 확인**: 값은 Remotion 기본값으로 확인. "의류 카드에 이 값" 이라는 규격은 원문에 없음 | 텍스트에 기본값, 상품·배경은 넘침 없이(clamp, motion-director 의 heavy 원칙) |
| 2. 2.5D 시차, 배경 1.05x, FFmpeg zoompan | **출처 미확인** (HyperFrames 페이지에 없음) | 배경판만 1.05x 로 Pillow 에서 확대. zoompan 은 상품까지 키우므로 거부. 5초 전체가 아니라 0~70% 동안만(정지 구간 유지) |
| 3. 삼등분선, 0.15초 간격 | **출처 미확인** (motion-director 는 "한 박자에 한 단어", "2~4초마다 새 것" 이라고만 씀) | 제안값으로 채택, `motion.stagger_sec` 로 조정 가능. 삼등분은 ±40px 검사로만 |

R159-A 페이지의 damping 100 예시값(0.947)은 문서 위젯 설정을 알 수 없어 재현·사용하지 않았다.

## R162 V0.3 추가 (접근일 2026-12-07, Firecrawl 로 공개 페이지 직접 읽음)

| ID | 출처 | 라이선스 | 확인 | 반영 |
|---|---|---|---|---|
| R162 | Notion `DF-NEX-TECH-SYNTHESIS-R162` 지시 페이지 | — | 직접 읽음 | 소재 색·형태 유지, 확대 크롭 금지, 배경 드리프트 5% 이하, 순차 글 등장, 70%부터 읽기 정지, QA 10/50/90%, 승인 시안·입력 해시 대조, 사람 승인과 테스트 승인 분리 |
| R161-D | Notion `R161-D-DOT-QA-01` | — | 직접 읽음 | C 시안 긴 상품명 겹침 결함 → 줄바꿈·FAIL 로 수정 |
| C07 | https://github.com/iart-ai/motion-design-skills | **MIT** | 원문 읽음 | 9:16 안전영역(위 약 13%, 아래 약 19%), 8px 격자, 프리미엄 성격(작은 이동·약한 확대·넘침 없음). 코드 복제 없음 |
| C01 | https://github.com/Vincentwei1021/mg-styles-15 | **MIT** | 원문 읽음 | 스타일 분류만 참고. 수치·코드 직접 반영 없음 |
| C06 | https://github.com/imMamdouhaboammar/motion-graphics-skills | **독점(All Rights Reserved)** | 원문 읽음 | **흡수 금지 → HOLD_SOURCE**. 규칙·문구 모두 반영하지 않음 |
| C02~C05 | nexu-io/openmotion, alchaincyf/huashu-motion, cth9191/animate, patch-gg/pixelfx (GPT 7 목록) | 이번 세션에서 미확인 | 목록만 봄 | 반영 없음 |

위 원칙 중 수치(13%/19%, 8px, 0.96 배·24px, 0.5초)는 이 저장소에서 정한 구현값이며 원문의 정확한 수치를 옮긴 것이 아니다.

## R163 고급 모션 레시피 추가 (접근일 2026-12-07, Firecrawl 로 공개 페이지 직접 읽음)

| ID | 출처 | 라이선스 | 확인 | 반영 |
|---|---|---|---|---|
| R163 | Notion `DF-NEX-GEMINI-RADAR-SKILL-R163` 지시 페이지 | — | 직접 읽음 | 레시피 3종, 3~5초, A/B/C 정적 시안 유지, 한글·가격·상품 겹침 금지, 기존 18+2 영상 재생산 금지, 운영 HOLD |
| NATIVE-A1 | Gemini `RESULT.json` (sha256 dc2678b46870341d488f3a1a37f512f8f1810650889e9010025a933feb19400a, 15,768 B) | — | 원문 파일 직접 읽음 | FASHION-R163-01/02/03 DESIGN_PROPOSAL, 3프레임 stagger, 노트북 spring(14,120). 노트북(DF MOTION SKILL LAB, DF MOTION LAB)은 Gemini 쪽 읽기 전용, Claude 는 직접 열지 않음 → 노트북 내용은 **중계** |
| G02 | https://github.com/Vincentwei1021/video-shotcraft | **Apache-2.0** (코드·문서). head **4f563b9**(4f563b92a0faa6d401ed67249c369609cc304c60), 154 commits | 원문 읽음 | 원리만. 실행 런타임 Remotion 은 별도 라이선스(일정 규모 이상 회사 유료), 효과음은 Freesound 파일별 CC → 코드·음원 미반영 |
| G03 | https://github.com/greensock/gsap-skills | **MIT**. head **aed9cfd**, 24 commits | 원문 읽음 | 원리만: 마스크 등장, stagger, ease-out cubic. GSAP 런타임 미설치 |
| C01 | https://github.com/Vincentwei1021/mg-styles-15 | MIT(폰트 제외) | 고정 **96dbd78**(96dbd78980df351f416f2940513c3cb32dfff504, merge PR #15, README 갱신) = Gemini A1 원본, Claude 존재 확인(R165). head 는 다음 merge 3d7fcf7(PR #16) | R163 에서 '불일치'로 적었으나 **정정**: 서로 다른 시점일 뿐 오류 아님. 고정은 원본 96dbd78 유지 |
| YT | YouTube Aeu_p6nHvFk (Gemini 보고) | — | Claude 미시청 | 연구 작업 흐름 참고자료로 보고됨. 모션 코드 아님 → 반영 없음 |

안전영역: 원안 SKILL_BRIEF 는 x 90~990 / y 250~1590 을 적었다. 이 Skill 은 V0.3 의 x 88~992 / y 248~1552 를 유지한다(아래 여백이 더 넓어 더 엄격).

## R165 추가 (접근일 2026-12-07, Firecrawl 로 공개 페이지 직접 읽음)

| ID | 출처 | 라이선스 | 확인 | 반영 |
|---|---|---|---|---|
| R165 | Notion `DF-NEX-VIDEO-FACTORY-V1-R165-20261208` + Drive 발령 `..._NATIVE-B1_DISPATCH` | — | 직접 읽음 | V1 수락 조건: 고정 소재 production 차단, 디코드 허용오차, 10건 공장 관문, V1 고정 |
| G04 | https://github.com/remotion-dev/skills (head 95b307d, 104 commits), issue #28 | **표시 없음**(LICENSE 파일·package.json license 없음) | 원문 읽음 | 기본 저작권 → HOLD_SOURCE, 복제·설치 금지. spring 공식은 공개 문서로 자체 구현했으므로 영향 없음 |
| GPT gate | R165 페이지 'GPT gate prototype 10 cases'(JS 참고 판정) | — | 직접 읽음 | 판정 이름·기대값만 옮겨 실제 코드(render.py·route.py)에 연결한 `factory/video-v1/gate.py` 로 재구현 |
