# DF-NEX-SUPER-ALLIANCE-20261202-R17 — Skeleton (P0-B DOCK/QUOTA + P1-C EXECUTION)

Basis: R16 MASTER-ARCHIVE (dream-factories/dream-factory-control-center @ df-nex-super-alliance-archive-20261202). Extension only; R16, R9, R12, R14 and all ledgers unchanged. 0 AI calls, 0 Windmill runs, 0 payments, nothing published.
Prior index: `../nex-super-alliance-r15-handoff.md` (code bank, run IDs).

## 1. Ledgers — roles separated

| Ledger | Role | Where | State |
|---|---|---|---|
| CLAIM / CALL ledger | attempts, atomic dedupe, usage reservation | `claim_schema.sql` (Postgres) | DESIGNED + offline PASS; storage HOLD (see §2) |
| ACK_RUN_LEDGER_V2 | transport/worker ACK evidence | n8n `lwQPNZJzbbUetks6` | reuse |
| RESULT DOCK V2 | durable results (rows 39/40/41) | n8n `Ss12qCVyRnjrs9OH` | reuse |
| JOB_LEDGER_V2 | mission state, CORE_IP_STORED | n8n `zYxcCKvrxaXEzj2f` | reuse |

Result count ≠ call count. Budget counts CLAIM rows in any state (incl. FAILED/UNKNOWN).

## 2. Atomic claim + usage reservation (P0)

- Contract: `claim_schema.sql` — `job_id` PRIMARY KEY + `INSERT … ON CONFLICT DO NOTHING`; budget `UPDATE … WHERE reserved < cap` with `CHECK(reserved<=cap)`; both in one transaction.
- States: CLAIMED → DISPATCH_INTENT (before send) → DISPATCHED (transport evidence) → CONFIRMED (readback + DOCK row) | FAILED | UNKNOWN. No auto retry.
- Offline acceptance `claim_fixture.py` (SQLite stand-in, same semantics): F1 20 concurrent same-job → exactly 1 CLAIMED ✔ · F2 re-input → HOLD_DUPLICATE ✔ · F3 cap 3 → 4th HOLD_QUOTA ✔ · F4 reserved == claims ✔ → **PASS**.
- Existing authenticated storage check:
  - n8n data tables: no unique constraint / insert-if-absent → **cannot** be atomic.
  - Supabase (authenticated MCP): 2 existing projects, both **INACTIVE (paused)** → Postgres would satisfy the contract once restored (owner action; free-tier restore, no purchase). Not restored by Claude.
  - Windmill datatables: Postgres, but Windmill HOLD (quota).
- Until live atomic storage is proven: auto/concurrent fire = HOLD; manual serial dispatch may use DOCK lookup (n8n 883 pattern).

## 3. Common execution interface (P1, n8n / Activepieces / Make)

Request (all rails): `{job_id, attempt_id, star, route, model, prompt|payload, max_tokens, request_sha256}`
Response (all rails, mandatory): `{job_id, attempt_id, rail, execution_id, model, response, response_sha256, usage_tokens|null, cost|null, status OK|FAIL|PARTIAL|UNKNOWN, source_ref}`
Rules: empty response text → PARTIAL · max 1 fallback hop · no auto retry · ACK row on DISPATCHED.

| Rail | Adapter | Execution ID durability | Status |
|---|---|---|---|
| n8n | `execute_workflow` + `get_workflow_execution` | durable, listable | ACTIVE (fixed prompt smoke gzpL6G78; dynamic prompt needs private trigger) |
| Activepieces | askAi inside a saved flow (not one-off `ap_run_action`) | one-off = not replayable | ACTIVE w/ gap |
| Make | existing scenario run + execution lookup | durable | CANDIDATE (unmapped) |
| Windmill | `run_script_by_path` | durable | HOLD (quota) |

R9 portability: `plan()` in `u/biztradepros/nex_srt_ai_alliance_r9_unified` is pure Python with no I/O. Port = same rules in an n8n Code node; `seen` ← CLAIM ledger, `counts` ← `nex_usage_budget.reserved`. R12 (883) and R14 (884) remain the readback rails.

## 4. Specialist room handoffs (contract only)

| Room | Input from NEX | Output to NEX | Reuse | Gate |
|---|---|---|---|---|
| KNOWLEDGE SUPER OS | job spec, sources | deliverable + source list + licence | ATLAS r6, SCOUT r7, SRT R10 radar ledger | no mass model tests |
| IMAGE SUPER OS | `{image_b64, stars[]}` | union result (sha256 chain, child IDs) | `nex_srt_image_union_r4`, `nex_im06_sharp` | Windmill HOLD; Rembg no model download |
| WEB SUPER OS | page spec | build artifact + preview ref | existing web assets | no public deploy |
| NEX PROFIT | one package spec | buyer, deliverable, price/cost assumptions, contribution margin, real sale proof | JOB_LEDGER_V2 | no invented revenue |
| CODEX DIRECT | prompt | execution ID + response | Codex CLI 0.172.0 (ephemeral) | evening PC approval; never blocks others |

All rooms return the §3 response envelope and write RESULT DOCK + JOB_LEDGER rows keyed by `job_id`.

## 5. GOLDEN TEST batch (plan + evidence map)

| ID | Test | Existing evidence | Remaining gap |
|---|---|---|---|
| G01 | variable GPT mission | AP CWuuKI96…, 8ohU4K9s… (DOCK 39) | via saved AP flow |
| G02 | Claude review | AP wSNrzG1B… | n8n Claude 882 HTTP 400 |
| G03 | OSS image | Windmill 01a234a5-8796… / Sharp 01a234a5-98c6… | Windmill quota |
| G04 | rail switch | R8 registry 01a234b2… (plan) | live n8n↔AP switch |
| G05 | quota | F3 offline PASS; R9 cap tests | live `nex_usage_budget` |
| G06 | atomic duplicate negative | F1/F2 offline PASS; n8n 883 | live Postgres claim |
| G07 | durable result | DOCK 39/40/41 | — |
| G08 | independent readback | n8n 884 | — |
| G09 | authenticated dispatch | — | private trigger approval |
| G10 | CORE IP / business sample | JOB_LEDGER R9 CORE_IP_STORED | NEX PROFIT sample |

## 6. Remaining bottlenecks

1. Live atomic storage: Supabase projects paused → owner restore (free) or approve another existing Postgres.
2. Activepieces one-off runs not durable → move askAi into a saved flow.
3. Windmill quota 1000 exhausted.
4. Claude n8n gateway HTTP 400 (882).
5. n8n dynamic prompt needs private (authenticated) trigger — owner approval.
6. Codex: PC approval.
