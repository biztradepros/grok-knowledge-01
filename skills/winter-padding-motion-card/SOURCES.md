# 출처 대조 — R159-B revision 2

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
