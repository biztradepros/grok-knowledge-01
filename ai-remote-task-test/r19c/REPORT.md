# DREAM NEX ONE — R19-C 결과 보고 (CLAUDE → ROOM82.7 / 기술 입고 ROOM85)

- JOB_ID: `DF-NEX-CLAUDE-CODEX-REVERSE-R19-C-20261209`
- PARENT: `DF-NEX-TWIN-WORK-FACTORY-V1-R19-20261209`
- 실행일: 2026-12-09 · 실행 환경: Claude Code 클라우드 세션 (Linux, Node 22, Claude Code CLI 2.1.340)
- 종합 판정: **PARTIAL** — Claude 쪽 4개 경로는 공식 Native로 PASS, Codex 쪽은 CLI·인증이 없어서 HOLD.

## 0. 기존 기술 보존 / 중복 금지

NEX ONE TALK V2, JOB COMPILER, FORCE ROUTER, CARRIER, QUALITY GATE, JOURNAL FLOW는 건드리지 않았다.
새로 만든 코드는 `nex-bridge.mjs` 하나(약 170줄)뿐이다. 이 파일은 공식 CLI 두 개(`claude -p`, `codex exec`)를 부르고, BLOCK 4 공통 봉투만 덧붙인다.
Codex 호출, 세션 재개, 백그라운드 작업 관리는 공식 Codex Plugin과 CLI가 맡는다. 이 기능들은 다시 구현하지 않았다.

## 1. 기술 10종 (공식 원조 우선)

공통 조건은 다음과 같다. 출처 SHA는 2026-12-09에 shallow clone한 HEAD 커밋 기준이다. blob SHA는 `git ls-tree`로 읽었다.

| 저장소 | commit | 라이선스 |
|---|---|---|
| openai/codex-plugin-cc | `db52e28f4d9ded852ab3942cea316258ae4ef346` | Apache-2.0 (v1.0.6) |
| openai/codex | `00964a36b0f37047225c0549f03db6dcbd3b7df4` | Apache-2.0 (LICENSE blob `4606e72e`) |
| modelcontextprotocol/typescript-sdk | `afbf9de8303246c7af7a60fa5baa5c85fe6e20db` | MIT (npm 1.32.2) |
| anthropics/claude-agent-sdk-typescript | `e3664e33c559903932dbed6668744b1a11f5337c` | Anthropic 상용 약관 (LICENSE.md `645a5d67`). 소스는 npm 배포본만 있음 |
| anthropics/claude-code | `c068eb9daee2cfc131507abe755b05bfddd334d1` | Anthropic 상용 약관 |
| anthropics/claude-code-action | `d305b0f28abc435c6c13fb5a49abec683fbfc74f` | MIT (LICENSE blob `3fa6a64e`) |

npm 무결성 해시는 `logs/npm_package_integrity.txt`에 있다.

| # | 기능 | 공식 기술 · 소스 경로 (blob SHA) | 입력 → 출력 | 비용 · 인증 |
|---|---|---|---|---|
| 1 | GPT·Codex 작업지시 발사 | codex-plugin-cc `plugins/codex/commands/rescue.md` (`56de9555`), `scripts/codex-companion.mjs` (`83df468a`). 이 경로가 `scripts/lib/codex.mjs` → `codex app-server`의 JSON-RPC `thread/start`·`turn/start`를 부른다 | `/codex:rescue <지시>` → Codex 결과 원문(stdout) | Codex 사용량에 포함. ChatGPT 플랜(Free 포함) 또는 OPENAI_API_KEY 필요. `codex login` |
| 2 | 외부 작업지시 수신 (Codex→Claude) | Claude Code 헤드리스 `claude -p --output-format json\|stream-json`. MCP 쪽은 `claude mcp serve`(Claude Code 2.1.340) | 프롬프트 → `{session_id, result, total_cost_usd, is_error}` | 기존 Claude 인증 사용. 호출마다 비용 발생 (아래 §3 참조) |
| 3 | 작업 ACK 자동 반환 | 공식 기능이 따로 없다. Codex app-server의 `thread/started`·`turn/started` 알림(`codex.mjs` 492·505행)과 Claude stream-json의 `system/init` 이벤트가 ACK 역할을 한다. 봉투 ACK는 `nex-bridge.mjs`가 실행 전에 파일로 남긴다 | 수신 → `ACK: RECEIVED, EXECUTION_ID` | 무료 |
| 4 | 실행 결과 실시간 회수 | Codex SDK `sdk/typescript/src/thread.ts` (`ead1767a`)의 `runStreamed()`, `codex exec --json` (`codex-rs/exec/src/cli.rs` `b5188aeb`, 97행). Claude `--output-format stream-json` | 이벤트 스트림 (`item.completed`, `turn.completed`.usage) | 각 측 인증 |
| 5 | 기존 Session ID 재사용 | Codex: `codex exec resume <id>`, SDK `resumeThread()`, app-server `thread/resume` (`codex.mjs` 750행), 플러그인 `--resume`과 `task-resume-candidate`. Claude: `claude -p --resume <session_id>`, Agent SDK `options.resume` | session/thread id → 이어지는 턴 | 각 측 인증 |
| 6 | MCP Server·Client 연동 | MCP SDK `packages/server/src/server/mcp.ts` (`47c9b885`), `stdio.ts` (`4895359a`), `packages/client/src/client/stdio.ts` (`6dbddb66`), `streamableHttp.ts` (`091674e1`). Codex 쪽 MCP 클라이언트: `codex-rs/codex-mcp`, `codex-rs/app-server-protocol/src/protocol/v2/mcp.rs` (`e98ccb90`). Claude 쪽 서버: `claude mcp serve` | JSON-RPC 2.0 `initialize`·`tools/list`·`tools/call` | MIT · 무료 |
| 7 | 작업 완료 Hooks·이벤트 통지 | 플러그인 `plugins/codex/hooks/hooks.json` (`19e33b81`): SessionStart, SessionEnd, Stop. `scripts/stop-review-gate-hook.mjs` (`2346bdcf`), `session-lifecycle-hook.mjs` (`778571e6`). Codex 쪽 hooks는 `codex-rs/hooks/src/lib.rs` (`5e13e9c5`) | 훅 이벤트 JSON → 명령 실행, 차단 또는 통과 | 무료 |
| 8 | 전문 Skills 원격 호출 | 플러그인 `skills/codex-cli-runtime`, `skills/codex-result-handling`, 서브에이전트 `agents/codex-rescue.md` (`7009ec86`). Claude 쪽은 `Skill` 도구 (`claude mcp serve`의 tools/list에 노출됨) | 스킬 이름과 인자 → 스킬 실행 결과 | 무료 (모델 사용량은 별도) |
| 9 | 병렬 작업·중복 실행 방지 | 플러그인 `scripts/lib/job-control.mjs` (`ad152c15`), `tracked-jobs.mjs` (`90286901`), `state.mjs` (`2da23498`), `broker-lifecycle.mjs` (`ef763819`). app-server broker는 동시 요청을 `BROKER_BUSY_RPC_CODE=-32001`로 거절한다 (`app-server.mjs` `72b30a76`, 23행). 메시지 단위 중복 차단은 `nex-bridge.mjs`의 O_EXCL 잠금이 한다 | 작업 id·상태, `/codex:status`·`/codex:cancel` | 무료 |
| 10 | 결과 교차검증·재작업 제어 | 플러그인 `/codex:review`, `/codex:adversarial-review`, `schemas/review-output.schema.json` (`875eac46`), `prompts/stop-review-gate.md`. claude-code-action(GitHub Actions 리뷰)도 쓸 수 있다. 재작업 상한(MAX_REWORK=1)과 SHA256 검증은 `nex-bridge.mjs`가 맡는다 | 리뷰 대상 → 스키마 검증 JSON | 양측 사용량 |

참고: Codex 공식 저장소의 이번 HEAD에는 독립 `codex mcp-server` 크레이트가 없다. 외부 연동의 공식 진입점은 `codex app-server`(JSON-RPC)와 `codex exec --json`이다. Codex Plugin도 app-server를 쓴다.

## 2. BLOCK 3 실행시험 결과

| 시험 | 판정 | Native / 모의 | 근거 |
|---|---|---|---|
| A. Claude → Codex 지시·회수 | **HOLD** | — | `codex` CLI 미설치, Codex 인증 없음. 브리지가 HOLD와 해결 조건을 반환했다 (`logs/A_claude_to_codex.log`, `run/outbox/MSG-R19C-A-001.result.json`) |
| A′. 공식 Codex Plugin 동작 검증 | PASS (모의) | **로컬 모의** | 플러그인 자체 테스트 91/91 통과. 공식 `tests/fake-codex-fixture.mjs`의 가짜 codex app-server로 돌렸고, 실제 Codex 호출은 아니다 (`logs/M1_codex_plugin_fake_tests.log`) |
| B. Codex → Claude 지시·회수 | **PASS (수신측 Native)** | 발신 봉투는 Codex 대신 로컬에서 작성 | `claude -p` 공식 실행 결과 `RESULT=391 TOKEN=NEX-R19C-B` (17×23=391, 정답). ACK가 결과보다 먼저 기록됐다. session `46665847-…` |
| C. 기존 세션 후속작업 1회 | **PASS (Native)** | Native | 같은 session_id로 `--resume` 실행 → `PREV=391 NEXT=400`. 앞 턴 기억을 확인했다 |
| D. 서로 다른 AI 교차검증 1회 | **HOLD** | — | 검증할 상대 AI(Codex)가 실행되지 않았다. 같은 AI끼리의 자기검증은 교차검증으로 치지 않았다. 해결 조건은 A와 같다 |
| E. 동일 MESSAGE_ID 중복 실행 차단 | PASS | Native (브리지) | `MSG-R19C-B-001` 재전송 → `DUPLICATE_REJECTED`, 재실행 없음 (`logs/E_dedupe_resend.log`) |
| F. 재작업 상한 (최대 1회) | PASS | 로컬 | `REWORK_COUNT=2` → `REJECTED`, 실행하지 않음 (`logs/R_rework_cap.log`) |
| G. SHA256 무결성 | PASS | 로컬 | outbox 결과 4건 모두 SHA256 일치 (`logs/V_sha_verify.log`) |
| H. MCP 서버 (Codex가 Claude를 붙일 통로) | PASS (프로토콜 수준) | Native 서버 + 원시 JSON-RPC 클라이언트 | `claude mcp serve` → `initialize` 성공, 프로토콜 2025-06-18, 도구 37개 노출 (`logs/M2_claude_mcp_serve_probe.log`). Codex 클라이언트 쪽 실연은 HOLD |

## 3. 비용 (COST_STATUS)

- 신규 결제 0건, 신규 설치 0건, 권한 확대 0건, 공개 발행 0건.
- Claude 헤드리스 호출은 3회(A0 핑, B, C)이고 모두 기존 Claude 인증으로 처리했다. CLI가 표시한 정가 환산 추정치는 0.099 / 0.205 / 0.292 USD다. 실제 청구는 계정 플랜을 따른다.
- 이 값이 회마다 커지는 이유는 매 호출마다 Claude Code 시스템 프롬프트가 캐시에 새로 쓰이기 때문이다. 실제 일 단위로 여러 건을 돌리면 캐시를 다시 써서 단가가 떨어진다.
- Codex: `NOT_INCURRED`.

## 4. HOLD 해제 조건 (사용자 승인 필요)

1. Codex CLI를 설치한다: `npm install -g @openai/codex` (현재 0.175.0, Apache-2.0)
2. Codex 인증: `codex login`(ChatGPT 플랜)을 하거나, 클라우드 환경 비밀값으로 `OPENAI_API_KEY`를 등록한다. 비밀값은 채팅에 붙여넣지 않는다.
3. 선택: Claude Code에서 `/plugin marketplace add openai/codex-plugin-cc` → `/plugin install codex@openai-codex` → `/codex:setup`
4. Codex가 Claude를 부르게 하려면 `~/.codex/config.toml`에 다음을 넣는다:
   ```toml
   [mcp_servers.claude]
   command = "claude"
   args = ["mcp", "serve"]
   ```
5. 조건을 갖춘 뒤 같은 봉투로 `node nex-bridge.mjs dispatch envelopes/A_claude_to_codex.json --state run2`를 실행한다. 이어서 D(Codex가 B 결과를 검증하고 재작업은 최대 1회)를 실행한다.

## 5. 공통 통신규격 (BLOCK 4) — 구현 필드

`JOB_ID, MESSAGE_ID, PARENT_MESSAGE_ID, SOURCE_AI, TARGET_AI, SESSION_ID, ACK, RESULT, STATUS, EXECUTION_ID, SHA256, COST_STATUS` 12개 필드를 구현했다. 보조 필드는 `NATIVE, REWORK_COUNT, HOLD_REASON, RESOLVE_WITH, DURATION_MS`다.
STATUS 값은 `DONE | HOLD | ERROR | REJECTED`, ACK 값은 `RECEIVED | DUPLICATE_REJECTED | NOT_EXECUTED`다.

## 6. 저장 주소

- 브랜치: `claude/claude-codex-bidirectional-remote-x7j4zs`
- 경로: `ai-remote-task-test/r19c/`
  - `nex-bridge.mjs`: 실행 코드 (브리지)
  - `mcp-probe.mjs`: MCP 서버 프로브
  - `envelopes/`: 발사한 원본 봉투
  - `run/acks`, `run/outbox`, `run/ledger`: ACK, 결과 원본, 중복 차단 장부
  - `logs/`: 실행 로그 전체. 공개 저장소 규칙에 따라 모델 식별자는 가렸다
  - `R19C-RESULT.json`: 기계용 요약
- 화면 캡처: 이번 작업은 모두 CLI라서 화면이 없다. 로그 원문으로 대신한다.
