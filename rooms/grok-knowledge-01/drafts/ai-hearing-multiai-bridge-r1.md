---
id: ai-hearing-multiai-bridge-r1
title: AI Hearing × NEX ONE Multi-AI Bridge — R1
status: draft
source_ai: GPT HQ integration of Claude-provided AI Hearing draft and existing DREAM FACTORIES/NEX ONE ledgers
created_at: 2026-12-12
sensitivity: none
---

# AI Hearing × NEX ONE Multi-AI Bridge — R1

**Status: DRAFT / NOT APPROVED / NOT IN insights.json**

This draft connects the AI Hearing paper and kit to the existing DREAM FACTORIES multi-AI systems. It does not replace the original hearing-ledger v1, Common Room, Launch Ledger, Chronicle, or Result Ledger.

## 1. Existing assets to reuse

| Canonical concern | Existing source | Reuse rule |
|---|---|---|
| Cross-room memory | DREAM FACTORIES CROSS-ROOM JOURNAL & MEMORY HANDOFF REGISTRY R1 | Append-only journals, PROJECT/ROOM/ROUND/JOURNAL/HANDOFF IDs |
| Launch and execution | DREAM OS 3.3 AI LAUNCH LEDGER & RESULT FLOW LOCK | Controller routes same JOB_ID; capture provider, execution, ACK, cost and retry |
| Result return | DREAM ONE-WAKE RESULT LEDGER + Common Room durable result tables | Store output pointer, bytes/hash, readback; don't treat RESULT_READY as VERIFIED |
| Lifecycle | ACK RESULT Contract — Target ROOM lifecycle | ISSUED → DISPATCHED → ACK → RUNNING → RESULT_READY → VERIFIED/HOLD → ARCHIVED |
| Time and decision history | DREAM TRIO CHRONICLE ENGINE R1 | TIME/JOB/BOT/INSIGHT/BOTTLENECK/RESULT/NEXT |
| Source review | AI Hearing protocol and ledger | Witness findings, conductor source recheck, witness errors, human ruling |
| Discovery | NEX ONE FOUR CORE / MULTI-AI COMPONENT BANK | Select components on demand; no all-tools wakeup |

## 2. Role model

The original video uses Claude Code as conductor, Codex and Antigravity as witnesses, and the human as judge. That remains a valid profile, not the only permitted profile.

- **GPT HQ:** enterprise-level JOB compiler, source-of-truth reconciliation, cross-project integration and final report.
- **Claude / Claude Code:** primary author or implementation conductor for an isolated task; cannot approve its own work.
- **Gemini:** independent research or Track B alternative; receives the same original source and constraints, not the other worker's draft.
- **Codex:** read-only code/diff/security witness where supported by the installed version and sandbox.
- **Antigravity CLI:** request-only witness unless a real enforced isolation boundary is proven; do not treat a request not to edit as a lock.
- **Muse / Grok / specialist workers:** optional on-demand workers only when their actual receive path, identity, cost and result-return evidence are available.
- **Human:** final judge for ambiguous claims, rights, safety, external writes, paid use, public release and production approval.

## 3. Execution profiles

1. **Sequential handoff:** Worker A → durable result → Worker B → durable result → HQ readback. Example: existing Golden V2.
2. **Cross-examination:** one writer + one or more independent witnesses + original-source recheck + hearing ledger.
3. **Parallel A/B (ㅂㄹㄱㅅ):** Claude Track A and Gemini Track B receive the same JOB_ID, INPUT_SHA256, SPEC_VERSION, source revision and acceptance criteria. They do not see each other's output before returning.
4. **Parallel decomposition:** workers own non-overlapping files/modules. GPT HQ fixes interfaces and file ownership before work begins.
5. **Recovery:** read existing journal/ledger and current execution state before any retry. If dispatch state is uncertain, HOLD; do not relaunch.

Sequential handoff, cross-examination and parallel A/B are different profiles. Do not label a sequential workflow as ㅂㄹㄱㅅ.

## 4. Common JOB envelope

The companion draft schema is kits/ai-hearing/schema/hearing-ledger-v2-draft.schema.json.

Required identity and correlation:
- PROJECT_ID, ROOM_ID, ROUND_ID, JOURNAL_ID, HANDOFF_ID
- JOB_ID, TASK_ID, PARENT_JOB_ID, ATTEMPT, TRACK_ID
- SPEC_VERSION, INPUT_SHA256, SOURCE_URI, SOURCE_REVISION, SOURCE_SHA256
- CONDUCTOR, ASSIGNEE, ROLE, PROVIDER, EXECUTION_MODE
- DISPATCH_ID, SENT_AT, ACK_STATUS, ACK_AT
- EXECUTION_ID, SESSION_ID, ACTUAL_ACTOR, ACTOR_PROVENANCE
- OUTPUT_URI, OUTPUT_SHA256, OUTPUT_BYTES, TEST_REPORT_URI
- READBACK_STATUS, HEARING_FINDINGS, HUMAN_RULING
- COST_ACTUAL, RIGHTS_STATUS, SAFETY_STATUS
- IDEMPOTENCY_KEY, EVENT_ID, NONCE, CLAIM_ID, LEASE_UNTIL, RETRY_OF

ACTUAL_ACTOR must come from trusted authentication middleware/provider receipt, not from an untrusted event payload. A hash chain protects record integrity; it does not authenticate who executed the work.

## 5. Hearing finding contract

Verdict tags and severity are independent axes.

Verdicts:
- FALSE — the claim contradicts the source.
- UNSUPPORTED — the source does not substantiate the claim.
- SAFETY — safety/legal risk; may overlap FALSE or UNSUPPORTED.
- OUT_OF_SCOPE — not a factual claim under review.
- CONFIRMED — source supports the claim.
- WITNESS_ERROR — witness raised an issue that source recheck disproved.
- REQUIREMENT_MISS — explicit requirement was omitted.
- UNKNOWN — current evidence cannot decide.

Severity:
- S1 — urgent safety/legal/critical risk.
- S2 — factual contradiction or critical requirement failure.
- S3 — unsupported claim or material evidence gap.
- S4 — wording/quality improvement.
- NONE — no severity assigned.

Each finding must include the exact draft quote, witness, source URI/revision/hash, page/line/JSON pointer locator, conductor/checker, checked timestamp, and resolution. A bare opened_source=true is not enough evidence by itself.

## 6. Acceptance gates for real ㅂㄹㄱㅅ

| Gate | Required evidence |
|---|---|
| G1 Identity | Actual worker/provider/session identity from a trusted path |
| G2 Same input | Identical INPUT_SHA256 and SPEC_VERSION |
| G3 Independence | Neither worker received the other's draft/result |
| G4 Parallel overlap | Execution IDs and timestamps show overlapping execution |
| G5 Durable outputs | Separate raw outputs stored and retrievable by JOB_ID/TASK_ID/ATTEMPT/TRACK_ID |
| G6 Idempotency | Duplicate/replay tests show no duplicate dispatch/result/approval |
| G7 HQ source readback | GPT HQ compares both outputs to the original source and records findings |
| G8 Human gate | Ambiguous/high-risk/external actions remain HOLD until approved |
| G9 Audit | IDs, hashes, source revision, cost, status, output URI and approval evidence retained |

All nine gates must pass for a ㅂㄹㄱㅅ PASS. Partial evidence remains PARTIAL or HOLD.

## 7. Compatibility and migration

- Keep hearing-ledger.schema.json v1 unchanged.
- The v2 draft is additive and not yet the canonical schema.
- Build a read adapter from v1 → v2 and test existing example fixtures before migration.
- Preserve unknown v1 fields; never silently discard them.
- Do not migrate old records by inventing provider sessions, actor identity, cost, hashes, source revisions or human approvals.
- Use the existing JOB/Launch/Chronicle/Result ledgers as canonical sources; the hearing ledger stores findings and source recheck, then references the other records by ID/URI.

## 8. Safe rollout

1. Read-only inventory and schema validation.
2. Validate v1 example against v1 schema and create v1→v2 adapter fixtures.
3. Dry-run one historical case using existing stored source/result; no model re-call.
4. Run one approved sequential Golden V2 job with hearing readback.
5. Only after explicit approval, run the real Claude/Gemini parallel acceptance test.
6. Keep production/public activation behind separate human approval.

## 9. Explicit non-goals

- No replacement of n8n, Common Room, CARRIER, Launch Ledger, Chronicle or Result Inbox.
- No automatic access to private conversations in other rooms.
- No inference that Slack/SetTalk/GitHub posting means a worker ran.
- No inference that managed model node calls prove Native CLI account identity.
- No automatic production release, paid API call, installation, permission expansion or public publication.

## 10. Source material

- Original paper: rooms/grok-knowledge-01/drafts/ai-hearing-protocol.md
- Original v1 schema: kits/ai-hearing/schema/hearing-ledger.schema.json
- Original kit: kits/ai-hearing/CLAUDE.md, PROMPTS.md, SETUP-WINDOWS.md
- DREAM FACTORIES Notion: CROSS-ROOM JOURNAL REGISTRY, DREAM OS 3.3 Launch Ledger, DREAM TRIO Chronicle R1, NEX ONE TALK V2, NEX ONE FOUR CORE, Component Bank R1, ROOM-89 TRIAD R2.

This bridge is a draft for review. It does not approve the original paper or add it to insights.json.
