# NEX ONE Component Selector R1 — 44개 부품 온디맨드 조립 운영서

**JOB_ID:** DF-NEX-MULTIAI-COMPONENT-SELECTOR-R1-20261212  
**STATUS:** DRAFT / READ-ONLY DESIGN / NO LIVE DISPATCH  
**BASE:** NEX ONE MULTI-AI COMPONENT BANK R1 (MOD-001~044)  
**RULE:** 44개 부품은 44개 AI가 아니다. 필요한 기능만 골라 조립하는 도구·원장·작업자·검수·기억 모듈이다.

## 1. 목표와 설계 판단

멀티 AI 효율화의 병목은 AI 수가 아니라 다음 네 가지다.

1. 작업마다 기존 성공 경로를 다시 찾고 새로 설명하는 비용.
2. 순차·병렬·분할공사를 구분하지 않고 무조건 많은 AI를 부르는 낭비.
3. 실행·결과·검수·기억 원장이 서로 다른 위치에 흩어져 재사용하지 못하는 문제.
4. 검수자가 초안만 읽거나, 실행하지 않은 작업을 실행한 것처럼 기록하는 문제.

**기본 운영은 44개 전부 기동이 아니라 5~8개 부품을 선택하는 조립식**이다. 1~2개 worker가 충분한 일은 1~2개만 쓴다. 병렬 작업은 독립성이 있는 경우에만 실행한다. 이미 확보된 결과 귀환 경로는 새로 만들지 않고 기존 Launch/Result/Golden rail을 그대로 사용한다.

## 2. 44개 부품의 기능 분류 — 1차 주 역할

| 부품 | 주 기능군 | 실제 역할 | 기본 호출 조건 |
|---|---|---|---|
| MOD-001 | 실행·저장 | Golden V2 Gemini→Data Table→Claude→Data Table | 순차 다중 AI 작업 |
| MOD-002 | 실행·저장 | 최소 Golden fallback rail | Golden V2가 과한 단순 작업 |
| MOD-003 | 계약·라우팅 | JOB contract, lifecycle, router tests | 새 JOB 편성/중복 방지 |
| MOD-004 | 계약·라우팅 | coordinator / question gate / profile tests | 작업분해·라우팅 설계 |
| MOD-005 | 결과 검증 | Native/Drive 결과 원문·hash readback | 외부 수동 반환물 검증 |
| MOD-006 | 기억·원장 | Chronicle 7 ledgers | 장기 작업·병목·다음 행동 기록 |
| MOD-007 | 전달·회수 | Relay Board / dispatch / ACK / result | 기존 연결된 전달 채널 사용 |
| MOD-008 | 전달·복구 | DOT-BI relay / preflight / duplicate avoidance | 미완료 작업 복구 전 |
| MOD-009 | 알림 | alert/GrokBot/Telegram notifications | 사람에게 상태 통지 필요 |
| MOD-010 | 관제·시각화 | Common Canvas V2 | 여러 결과를 한 화면에서 확인 |
| MOD-011 | 결과 검증 | Cross-room AI Talk persistence gate | 저장·독립 재조회 입증 필요 |
| MOD-012 | 실행·저장 | Persistent AI Factory | 장기 반복 LLM 작업 |
| MOD-013 | 전문 worker | Muse Remote Factory | 영상/연구/생산 작업이 Muse에 적합할 때 |
| MOD-014 | 스카우트·검수 | OSS scout and audit | 새 기술·도구 후보 평가 |
| MOD-015 | 스카우트·카탈로그 | MCP/Skills/tool capability catalog | 부품 탐색 |
| MOD-016 | 전달·회수 | Slack multi-AI relay prototype | 해당 경로의 연결이 실제 검증된 경우만 |
| MOD-017 | 안전·중복방지 | Atomic claim release readiness guard | 중복 실행·claim 안전 검토 |
| MOD-018 | 보안·상관관계 | readback/security/replay tests | webhook/correlation 변경 전 |
| MOD-019 | 접수·계약 | human command → JOB draft/QA/HOLD | 사람 명령을 JOB으로 변환 |
| MOD-020 | 검수·판정 | Relay evidence + AI Hearing pairing | 실행 사실과 검수 판정을 함께 남길 때 |
| MOD-021 | 통합·판정 | TRIAD council / GPT HQ final integration | 다중 AI 결과 충돌·최종 통합 |
| MOD-022 | 지식·스킬 | IP/Skills library | 기존 skill/IP 재사용 |
| MOD-023 | 계약·라우팅 | MOC compiler / FORCE ROUTER / CARRIER | 복수 공장·worker 조립이 필요할 때 |
| MOD-024 | 실행·저장 | DREAM OS/n8n Golden Core | 이미 검증된 intake/normalization/data-table path |
| MOD-025 | 채널 | SetTalk/Pickle/Slack/Telegram/GitHub Issues | 사람·봇 대화 채널이 필요할 때 |
| MOD-026 | 기억·원장 | Cross-Room Journal Registry | 방/프로젝트 이동과 기억 인계 |
| MOD-027 | 실행·저장 | AI Launch Ledger / Result Flow Lock | dispatch, execution, ACK, cost, retry |
| MOD-028 | 계약·라우팅 | ACK/RESULT state contract | 모든 작업의 상태 승격 |
| MOD-029 | 실증 증거 | Historical real multi-AI run #287 | 과거 실행 패턴/제약 재사용 |
| MOD-030 | 관제·시각화 | Common Room live control rules | dashboard/runtime boundary |
| MOD-031 | 기억·원장 | Multi-chat terminology/roadmap | 용어·프로파일 일치 |
| MOD-032 | 전달·회수 | FM V2 multi-AI dispatch history | 기존 Claude/Grok dispatch 경로 인수 |
| MOD-033 | 병렬·분할 | DOUBLE TRACK A/B | 독립 대안 구현 |
| MOD-034 | 병렬·분할 | R28 double-track tech reuse vs new build | 기존 기술 재사용 대 신규 개발 비교 |
| MOD-035 | 기억·원장 | ONE-BRAIN handoff / cross-room strategy | 상위 기억·전략 인수 |
| MOD-036 | 전문 worker | Gemini Notebook → Claude Skill pipeline | 조사 결과를 skill로 변환 |
| MOD-037 | 전문 worker | Gemini Native roadmap | Native worker 경로 검토 |
| MOD-038 | 전문 worker | Claude Native V0.3 implementation | 격리된 Claude code task가 승인될 때 |
| MOD-039 | 결과 검증 | ONE-WAKE Result Ledger | worker 결과 포인터·검증 상태 연결 |
| MOD-040 | 기억·원장 | ROOM-82.7 R139 master handoff | 기존 성공 경로 인수·재실행 방지 |
| MOD-041 | 계약·라우팅 | MOC engine finder/loader/auth/DAG/dock | 기술 부품 탐색·factory graph 조립 |
| MOD-042 | 관제·시각화 | NEX ONE 3-click master control | 상위 UX/준공 순서 참조 |
| MOD-043 | 전달·회수 | SetTalk/Pickle/DREAM TRIO Chronicle | 실제 대화·수동 ACK 사건 기록 |
| MOD-044 | 전문 worker | Claude Work Order Room / managed Claude calls | Claude managed-model task, not Native CLI |

**주의:** 기능 분류는 검색 편의를 위한 주 역할 태그다. 한 부품이 여러 역할에 기여할 수 있다. 상태는 별도 필드이며 이 표만으로 현재 가동·인증을 보증하지 않는다.

## 3. 기본 7개 조립 프로파일

### P0 — Intake & Memory (항상 최소)
- MOD-019: 사용자 명령을 구조화된 JOB으로 변환.
- MOD-026 + MOD-040: 과거 방/인계/성공경로 확인.
- MOD-015: 필요한 capability 검색.
- 출력: JOB brief, prior-art links, unresolved constraints.
- 실행 worker를 부르기 전 기존 결과 재사용 여부를 결정한다.

### P1 — Sequential production (기본값)
- MOD-001 + MOD-027 + MOD-028 + MOD-039 + MOD-021.
- 한 AI의 결과가 다음 AI 입력이 되어야 하는 작업.
- 기존 Golden V2 순차 경로와 기존 귀환 원장을 사용한다.
- HQ는 저장된 원문을 다시 읽고 VERIFIED/PARTIAL/HOLD를 결정한다.

### P2 — Parallel A/B research (ㅂㄹㄱㅅ)
- MOD-033 + MOD-027 + MOD-028 + MOD-039 + MOD-020 + MOD-021.
- Claude Track A와 Gemini Track B가 동일 원본·동일 제약·동일 INPUT_SHA256를 받는다.
- 서로의 결과를 반환 전까지 보지 않는다.
- 두 worker의 EXECUTION_MODE와 SESSION/EXECUTION_ID를 분리 기록한다.
- GPT HQ가 원문과 두 결과를 각각 대조하고 winner/complement/hold를 결정한다.

### P3 — Parallel module development (ㅂㄹㄱㅅ)
- MOD-003 + MOD-004 + MOD-023 + MOD-033 + MOD-017 + MOD-018 + MOD-021.
- GPT HQ가 interface, file ownership, API/schema contract를 먼저 고정한다.
- Claude와 Gemini는 서로 다른 파일/모듈 또는 별도 branch/folder를 소유한다.
- Codex는 read-only diff/security witness. 같은 파일 동시 편집 금지.
- 통합 후 contract tests, unit tests, integration tests, regression tests.

### P4 — Cross-examination / source QA
- MOD-020 + MOD-018 + MOD-005 + MOD-021.
- Writer와 reviewer에게 같은 원본·요구사항·제약을 제공한다.
- 검수자는 draft만 받지 않는다. 원본 source URI/revision/hash를 받는다.
- Verdict: FALSE / UNSUPPORTED / SAFETY / OUT_OF_SCOPE / CONFIRMED / WITNESS_ERROR / REQUIREMENT_MISS / UNKNOWN.
- Severity는 별도 S1~S4/NONE.
- reviewer가 틀리면 WITNESS_ERROR를 기록하고 source evidence로 반박한다.

### P5 — Recovery / continuation
- MOD-008 + MOD-006 + MOD-026 + MOD-027 + MOD-039 + MOD-040.
- 기존 JOB_ID/ATTEMPT/last state/output URI부터 읽는다.
- 이미 RESULT_READY/RETURNED인 건 재발사하지 않고 검수부터 한다.
- dispatch 상태 불명확하면 재발사하지 않고 HOLD.
- 귀환 경로를 새로 만들지 않는다.

### P6 — Specialist discovery / skill conversion
- MOD-014 + MOD-015 + MOD-022 + MOD-041; 필요 시 MOD-036/MOD-013.
- 후보를 기능, 공식 출처, 라이선스, 데이터 범위, 비용, 실행증거로 평가한다.
- 후보 발견과 설치/인증/실행을 별도 상태로 둔다.
- 유료·설치·권한 확대는 승인 없이는 수행하지 않는다.

## 4. 자동 선택 규칙 — 먼저 유형, 그 다음 부품

| 작업 유형 | 기본 프로파일 | Worker 수 | 금지되는 낭비 |
|---|---|---:|---|
| 단순 요약/번역/정리 | P1-lite | 1, 필요시 reviewer 1 | 3자 회의 |
| 출처 사실 확인/계약 검토 | P4 | 1 writer + 1 reviewer + HQ | 같은 답을 여러 AI에 중복 질문 |
| 복수 대안/전략 비교 | P2 | 2 independent + HQ | reviewer에게 상대 결과 노출 |
| 코드/시스템 개발 | P3 | 2 writers on disjoint modules + 1 read-only reviewer | 같은 파일 동시 수정 |
| 기존 작업 이어하기 | P5 | 보통 0~1 worker | 과거 완료 작업 재실행 |
| 신기술/MCP/OSS 조사 | P6 | 1 scout + 1 auditor | 조사 단계에서 설치/인증 |
| 배포/외부 공개 | P4 + human gate | 필요 최소 인원 | AI 단독 승인 |

## 5. ㅂㄹㄱㅅ를 실제 효율로 만드는 9개 gate

1. Same JOB_ID, ATTEMPT, SPEC_VERSION, INPUT_SHA256.
2. Track ID and ASSIGNEE differ.
3. Independent source delivery; no cross-reading before return.
4. Real overlapping execution intervals, not merely two queued tasks.
5. Separate raw outputs and hashes, stored through the existing return path.
6. No duplicate dispatch/replay; use existing idempotency/claim controls.
7. GPT HQ independently re-reads original source and both raw outputs.
8. Cost, permissions, rights and safety captured; human gate where required.
9. Integration test and human ruling recorded.

A parallel pass requires all gates. If the work is decomposed rather than A/B, file ownership and interface contract must also pass.

## 6. Selection algorithm (policy, not yet production automation)

1. Read JOB brief and Cross-Room Journal.
2. Search Component Bank by required capability.
3. Exclude components with HOLD/UNKNOWN readiness for live execution; retain them for research/design only.
4. Prefer an existing VERIFIED or historically successful component with a matching task type.
5. Choose the smallest profile that meets the acceptance criteria.
6. Estimate worker calls, latency, cost, permissions and dependency risk.
7. Require human approval for paid calls, Native dispatch, installs, permission changes, external writes, public release.
8. Dispatch via the existing launch/return path only after approval.
9. Store output pointer/hash and independent readback; append journal and update registry evidence.

Suggested score for candidate components:
- Task fit 0–5 (weight 30%)
- Evidence maturity 0–5 (25%)
- Reuse / prior success 0–5 (20%)
- Integration readiness 0–5 (15%)
- Cost/permission risk 0–5 where 5 means low risk (10%)

Hard veto: HOLD security, unknown source, missing approval, duplicate job, missing return route. Score never overrides a hard veto.

## 7. Parallel work allocation for this programme

- Stream A — Component architecture: classify 44 components, define profiles, dependencies, selection gates. Owner: GPT HQ (integration), Claude review requested only when separately dispatched.
- Stream B — Existing runtime verification: read-only inspect existing Golden V2, Launch Ledger, Result Ledger, R17/R18 guards; do not change or execute workflows. Owner: GPT HQ evidence audit; Codex read-only review is a future worker task, not claimed complete.
- Stream C — Historical asset recovery: extend MOD-045+ only when a distinct canonical source is found; deduplicate by source ID/version/hash. Owner: Component Bank / Cross-Room Journal.
- Stream D — Independent critique: Claude and Gemini each review this selector against the original 44-component bank, with no access to each other's review. This stream is **NOT DISPATCHED** yet; no ㅂㄹㄱㅅ completion claim.

## 8. Efficiency measurements

Capture baseline and after each pilot:
- Time from user request to READY job.
- Time to first worker ACK and first usable result.
- Total wall-clock time and actual overlap ratio.
- Number of worker calls / repeated prompts.
- Duplicate dispatches and retries.
- First-pass acceptance rate.
- Reviewer false-positive rate (WITNESS_ERROR).
- Reuse rate of existing components/results.
- Cost per VERIFIED deliverable.
- Percentage of jobs requiring manual recovery.

Success means shorter time and fewer repeated calls per VERIFIED deliverable, not merely more AI activity.

## 9. Existing runtime evidence — current read-only snapshot

- Golden V2 workflow `hp9b2azDwjh3JWe1`: active, 15 nodes; Gemini and Claude managed-model nodes with Data Table writes/reads and evidence gate. Historical execution 1036 is a real sequential managed-model run with durable result readback. This is not simultaneous native Claude/Gemini execution.
- NEX ONE TALK V2 R1 workflow `rbVdyWkZE997OuoU`: currently inactive in the read-only snapshot; 5 nodes, Gemini worker plus Claude handoff card. Do not describe it as live production runtime.
- NEX ONE TALK V2 R2 workflow `wCJXneeelLjSBGyH`: currently inactive in the read-only snapshot; 2 nodes, Gemini-only research plan. Do not treat as multi-agent live run.
- R22 integrated slim pipeline `ZvJSpgwL5SSqhC3r`: currently inactive, 3 nodes; human Slack command and draft handoff contract.
- R03 result intake staging `ODHAK1s10mByNdtx`: currently inactive, 2 nodes; staging only.
- R02 contract staging `aMZK7l3sPWKdqtMm`: currently inactive, 3 nodes; contract audit/hold.
- No workflow was changed, activated or executed during this audit.

## 10. First pilot — no new external AI calls

Use one historical JOB with already stored source and outputs:
1. P0 retrieves its original JOB, source, output and result pointers.
2. P4 replays the writer/reviewer claims from stored material only.
3. HQ produces a readback and WITNESS_ERROR/UNSUPPORTED/CONFIRMED decisions.
4. Record which components were actually used and which were skipped.
5. Compare elapsed human handling time and duplicate work against the original job.

Only after the no-call pilot passes should a paid/Native Claude-Gemini simultaneous pilot be proposed for explicit approval.

## 11. Non-goals and safeguards

- Do not create another dispatch engine, Result Inbox, database, Common Room, dashboard or generic agent swarm.
- Do not rebuild result return; use existing canonical return paths.
- Do not run all 44 modules for every job.
- Do not treat old synthetic tests as live worker execution.
- Do not treat managed-model calls as Native CLI sessions.
- Do not change workflows, credentials, scopes, public status, PRs or production data without explicit approval.
- Keep component inventory, execution state, result pointers and hearing findings as separate but linked records.
