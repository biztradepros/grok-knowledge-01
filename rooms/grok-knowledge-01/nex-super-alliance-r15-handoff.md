# NEX SUPER ALLIANCE R15 — Skeleton & Code Bank Handoff

JOB_ID: DF-NEX-SUPER-ALLIANCE-20261202-R15 · Date: 2026-12-02 · Status: SKELETON COMPLETE / GOLDEN TEST PENDING
Rules in force: 0 additional AI calls · no Windmill runs · no new payment · no public webhook/deploy · originals preserved.

## 1. Skeleton (Common SRT pipeline)

```
MISSION IN ─▶ STAR SELECT ─▶ DISPATCH REQUEST ─▶ EXECUTION ─▶ ACK ─▶ RESULT DOCK ─▶ READBACK ─▶ CORE IP
 (job spec)   (R9 plan())    (request+sha256)    (rail)      (ACK V2) (DOCK V2)     (R14 rail)   (JOB V2 state)
```

| Stage | Contract | Existing asset |
|---|---|---|
| 1 Mission in | `{job_id, mission: text_extract\|review\|risk_review\|smoke\|image_transform, prompt, max_tokens, credit_approved, star?}` | caller |
| 2 Star select | R9 `plan()` → `{state READY\|HOLD, route, request, request_sha256, max_calls:1}`; `seen` + `counts` come from ledgers | Windmill `u/biztradepros/nex_srt_ai_alliance_r9_unified` (logic is pure → port to n8n Code node) |
| 3 Dedupe gate | look up `IDEMPOTENCY_KEY = job_id` in RESULT DOCK; ≥1 row → HOLD (no AI, no write) | n8n `pyCDSf4BGQ1Vfjkt` (exec 883) |
| 4 Execution | Activepieces `askAi` (dynamic prompt) · n8n `gzpL6G78IMDjXwS6` (fixed smoke) · Windmill union R4 (image) | see §3 |
| 5 ACK (call count) | write `ACK_RUN_LEDGER_V2` row `{ACK_KEY job|provider|WORKER, EXECUTION_ID, STATUS}` per call — daily caps count ACK rows, not results | `lwQPNZJzbbUetks6` |
| 6 Result Dock | `COMMON_ROOM_DURABLE_RESULT_V2` row; RAW_RESULT JSON = `{execution_id, model, response, request_sha256, response_sha256, usage, status}` | `Ss12qCVyRnjrs9OH` |
| 7 Readback | read 3 ledgers by JOB_ID | n8n `6Zsv2d0YbwuvVGsu` (exec 884) |
| 8 Core IP | `COMMON_ROOM_JOB_LEDGER_V2.CURRENT_STATE = CORE_IP_STORED` | `zYxcCKvrxaXEzj2f` |

n8n project for all ledgers: `CWN75IiIxwboggor`. Ledger counts at R14 exec 884: JOB 14 · ACK 54 · DOCK 41.

## 2. Execution Alliance — common rail contract (n8n / Activepieces / Make)

Request: `{job_id, star, request:{...}, request_sha256, max_calls:1}`
Response (every rail must return): `{job_id, star, rail, execution_id, model, response, response_sha256, usage|null, status OK|FAIL|PARTIAL}`
Rules: no response text → PARTIAL · no auto retry · max 1 fallback hop · ACK row written on dispatch.

| Rail | State | Note |
|---|---|---|
| n8n | ACTIVE | execution IDs listable → full call audit |
| Activepieces | ACTIVE (gap) | one-off `ap_run_action` runs are NOT retrievable via ap_get_run → wrap in a saved flow or always write ACK |
| Make | CANDIDATE | not yet mapped; existing scenarios only |
| Windmill | HOLD | free quota 1000 exhausted |

## 3. Code Bank (today's assets)

| Asset | Where | Proven run | Function | State |
|---|---|---|---|---|
| IM06 Sharp | Windmill `u/biztradepros/nex_im06_sharp` (deployed, private, `//nobundling`) | 01a2349a-8625-d7cf-c95c-4ab7c0475d45 | base64 image resize/convert, sha256 | PASS |
| Image Union R2 | Windmill `u/biztradepros/nex_srt_image_union_r2` (draft) | 01a23499-0383-017c-f8d2-7701590511fd | OpenCV/Pillow/ImageHash chain | PASS |
| Image Union R4 | Windmill `u/biztradepros/nex_srt_image_union_r4` (draft) | 01a234a5-8796-6c36-4767-cc9d801aa3b9 (Sharp child 01a234a5-98c6-1353-063b-3e25de85ad42) | IM01/02/03/06/16 fail-stop, on-demand `stars` | PASS |
| Image Union R4 gptfix | Windmill `u/biztradepros/nex_srt_image_union_r4_gptfix` | 01a234a3-5d05-b988-5984-151cf4616cc5 | superseded by R4 | FAIL (bundle hang) |
| Alliance R7 registry | Windmill `u/biztradepros/nex_srt_ai_alliance_r7_registry` | — | evidence registry | kept |
| Alliance R8 registry (Claude) | Windmill `u/biztradepros/nex_srt_ai_alliance_r8_registry` | 01a234b2-6caf-37ff-42fd-a941cff39a24 | cost gate, caps, fallback | PASS |
| Alliance R8 guard (GPT) | Windmill `u/biztradepros/nex_srt_ai_alliance_r8_guard` | 01a234b1-f76e-7d8c-35e4-26b9bcf464c7, 01a234b3-a8d1-f949-a5dd-1a9350ac05b2 | mission routing, 7 tests | PASS |
| Alliance R9 unified | Windmill `u/biztradepros/nex_srt_ai_alliance_r9_unified` | 01a234b3-e0aa-97e0-1e14-64613db1d608 | 14 tests; canonical planner | PASS |
| GPT smoke | n8n `gzpL6G78IMDjXwS6` | 880, 881 | gpt-5.6-luna HELLO DREAM, 19 tok | PASS |
| Ledger readback rail | n8n `pyCDSf4BGQ1Vfjkt` | 883 | dedupe replay, gap detection | PASS |
| R14 3-ledger rail | n8n `6Zsv2d0YbwuvVGsu` | 884 | JOB/ACK/DOCK readback | PASS |
| OpenAI challenge | n8n `zzJPTLgIdU5QIa7e` | — | original, untouched | kept |
| Claude gateway smoke | n8n `lx9G7oTTze33LZu2` | 882 | — | HOLD (gateway 400) |
| GPT via Activepieces | Activepieces askAi gpt-5.4-nano | 2k7pWgT4PS5IBtAeQjsSu, 8ohU4K9s8gkTEYTgMtBGl, CWuuKI96HkyoeNetONX3G | dynamic prompt | PASS |
| Claude via Activepieces | askAi claude-haiku-4.5 | wSNrzG1BCSonuEwcm8t33 | review | PASS |
| Gemini via Activepieces | askAi gemini-3.7-flash | YKbFxe05yNJz2ei1ziqnT, rjK4CQ8HoMlcpQfb8sbiR | truncated (thinking budget) | PARTIAL |
| GLM via Activepieces | askAi glm-flash-latest | zfWG9zk9CYPOYqWCFm9XG | no text | PARTIAL |
| Result Dock rows | n8n table `Ss12qCVyRnjrs9OH` | rows 39 (R9 SKU), 40 (881), 41 (880 backfill) | durable results | PASS |
| Codex CLI | cloud container (ephemeral) | — | network 403 + no auth | HOLD (PC approval) |

## 4. Parallel work orders (independent)

- **A — AI Alliance**: keep AI03-GPT, AI02-CLAUDE routes. Register Gemini (min 1024 tok), GLM, Grok (`x-ai/grok-4.20`) as CANDIDATE only. No model calls until Golden Test.
- **B — Execution Alliance**: implement §2 contract on n8n first; wrap Activepieces askAi in a saved flow so runs get retrievable IDs; map one existing Make scenario. Windmill stays HOLD.
- **C — Common SRT**: port R9 `plan()` into an n8n Code node in front of the dedupe gate (§1 stage 2–3); wire ACK write before dispatch; no new registry.
- **D — Code Bank**: this file is the canonical index; append, never rewrite rows.
- **E — Golden Test**: run §5 once, all at once, after A–C are wired and approval given.

## 5. Golden Test map (plan + existing evidence only)

| ID | Test | Existing evidence | Gap before Golden |
|---|---|---|---|
| G01 | Variable GPT mission | AP 8ohU4K9s8gkTEYTgMtBGl (SKU JSON), CWuuKI96… | run through full pipeline |
| G02 | Claude expert review | AP wSNrzG1BCSonuEwcm8t33 | n8n Claude route 882 HOLD |
| G03 | Existing image production | Windmill 01a234a5-8796… + Sharp child 01a234a5-98c6… | Windmill quota HOLD |
| G04 | Rail switch | R8 registry fallback test 01a234b2… (plan only) | live switch n8n↔AP not run |
| G05 | Cost cap check | R9 tests fallback_cap / token_limit (01a234b3-e0aa…) | caps from ACK ledger counts |
| G06 | Duplicate mission block | n8n 883 HOLD_DUPLICATE; dock lookup R11 | atomic claim not verified |
| G07 | Durable result save | dock rows 39/40/41 | — |
| G08 | Real result readback | n8n 884 (3 ledgers) | — |
| G09 | Auto-fire certification | none | needs private trigger approval + atomic dedupe |
| G10 | CORE IP assetization | JOB_LEDGER_V2 R9 = CORE_IP_STORED | automate state transition |

## 6. Remaining bottlenecks

1. Atomic dedupe: n8n data table has no insert-if-absent → concurrent runs can double-dispatch. Auto parallel fire = HOLD.
2. Activepieces one-off runs not auditable → call-count gap.
3. Windmill free quota (1000) exhausted → image union & Windmill guards HOLD.
4. Claude n8n gateway 400 (882).
5. Daily counts: ledger date filters return 0 → count by full readback (as 883 does).
6. Codex: network allowlist + ChatGPT login → HOLD until PC approval.
7. Auto-fire needs a private (non-public) trigger → owner approval.

## 7. Source addresses

- n8n: https://dreamfactories.app.n8n.cloud/workflow/6Zsv2d0YbwuvVGsu · /workflow/pyCDSf4BGQ1Vfjkt · /workflow/gzpL6G78IMDjXwS6
- Windmill (workspace `dream-factories`): https://app.windmill.dev/scripts/get/u/biztradepros/nex_im06_sharp?workspace=dream-factories ; drafts under `u/biztradepros/nex_srt_*`
- Ledgers (n8n project CWN75IiIxwboggor): DOCK `Ss12qCVyRnjrs9OH` · JOB `zYxcCKvrxaXEzj2f` · ACK `lwQPNZJzbbUetks6`
