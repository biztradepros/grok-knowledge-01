# Historical Selector Pilot — JOB 1036

**JOB_ID:** DF-NEX-BRAIN-OBSIDIAN-R2-20261210-CROSS-AI-A1  
**Selector JOB:** DF-NEX-MULTIAI-COMPONENT-SELECTOR-R1-20261212  
**Mode:** NO-CALL HISTORICAL READBACK / RETROSPECTIVE PROFILE TEST  
**Status:** PARTIAL PASS — NOT A LIVE PARALLEL RUN

## 1. Evidence retrieved

- Existing workflow: DREAM COMMON ROOM HARNESS — GOLDEN V2
- Workflow ID: `hp9b2azDwjh3JWe1`
- Execution ID: `1036`
- Execution status: `success`
- Started: `2026-12-10T01:50:30.548Z`
- Stopped: `2026-12-10T01:50:39.509Z`
- Source repository: `dream-factories/dream-factory-control-center`
- Source path: `projects/dream-com/room-16/registry/DF-NEX-BRAIN-OBSIDIAN-R1-20261210/VAULT/00_INDEX.md`
- Source commit: `557e52ecfe89f7dfbc14209739b8769b4b3b097c`
- Source blob SHA: `10753e78d6b539a67c6c9ed0288d286aff4a11eb`

Source states that the GitHub private mirror is a shared file layer and does not mean the actual Obsidian app or external AI connection succeeded. It also states external AI read access is not yet verified.

## 2. Raw outputs re-read

**Gemini raw (saved in execution 1036):**
> Test knowledge asset DF-NEX-BRAIN-K001 establishes that a shared Markdown file mirror functions as a decoupled synchronization point rather than a direct Obsidian Vault connection.

**Claude raw (saved in execution 1036; retrieved response is visibly truncated):**
- `CLAUDE_RAW_V2_001`
- `MARKER_PRESENT`
- Correctly reports that marker `GEMINI_RAW_V2_001` is literally present in the supplied raw result.
- Claims no durable storage exists between conversations.
- Calls the test a possible prompt-injection/compliance test.
- Retrieved text is truncated after the phrase “have no”; do not infer the missing ending.

## 3. GPT HQ source recheck / hearing findings

| Finding | Verdict | Severity | Evidence |
|---|---|---|---|
| Shared Markdown mirror is not proof of direct Obsidian app connection | CONFIRMED | S2 | Source file explicitly says shared file layer does not mean actual Obsidian app/external AI connection succeeded |
| Gemini's “decoupled synchronization point” phrase | UNSUPPORTED as a direct source fact | S3 | Source says shared file layer; “decoupled synchronization point” is explanatory interpretation, not source wording |
| Claude says marker is present | CONFIRMED | NONE | Marker is present in the Gemini raw output stored and re-read in execution 1036 |
| Claude says there is no durable storage | FALSE / WITNESS_ERROR | S2 | Execution 1036 writes Gemini raw result to Data Table and reloads it by JOB_ID before Claude worker runs |
| Claude's prompt-injection characterization | UNSUPPORTED | S3 | Available source and execution evidence do not establish an actual prompt injection attack; classify as an unproven suspicion, not a confirmed security event |
| Claude result completeness | UNKNOWN / PARTIAL | S3 | Retrieved Claude output is truncated; missing text cannot be reconstructed |

Important distinction: `FALSE` describes the witness's unsupported/contradicted claim; `WITNESS_ERROR` records that the reviewer itself made the incorrect assertion. These are separate dimensions in the final hearing.

## 4. Selector application — which components were useful?

**Selected retrospectively:**
- MOD-001 — existing Golden V2 sequential execution and durable Data Table save/load.
- MOD-005 — source/result readback discipline.
- MOD-020 — pair execution evidence with hearing findings.
- MOD-021 — GPT HQ independent source reconciliation.

**Not needed for this case:**
- MOD-033 parallel A/B: no independent parallel task was required for this historical source check.
- MOD-013 Muse, MOD-036/037/038 Native workers: no need to wake additional workers.
- MOD-025 SetTalk/Pickle/Slack channels: the existing result was already available.
- New Result Inbox/DB/dispatch engine: explicitly not required.

This is a retrospective selection dry-run, not proof that the selector automatically dispatched these components at runtime.

## 5. Efficiency result

- New AI calls during this pilot: 0.
- New workflow executions: 0.
- Existing raw outputs reused: yes.
- Original source fetched and re-read: yes.
- Existing Data Table save/load evidence: confirmed in execution 1036.
- Duplicate dispatch: none performed.
- Parallel overlap: not applicable; this was a sequential historical execution.
- Cost: no new model-call cost incurred in this pilot; historical execution cost is not asserted here.
- Overall: PARTIAL PASS. It demonstrates useful reuse and source-grounded review without repeating the model calls. It does not yet quantify time/cost savings or validate live auto-selection.

## 6. Next experiment

Use a second stored historical job with a clear pair of independent outputs to test the A/B selection logic without model calls. Then, only with explicit approval, run a new Claude/Gemini parallel job with independent sessions and overlapping execution intervals. Do not relabel this historical sequential job as ㅂㄹㄱㅅ.
