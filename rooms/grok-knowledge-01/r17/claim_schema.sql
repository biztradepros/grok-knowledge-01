-- NEX SRT R17 — atomic JOB claim + usage reservation (Postgres; target: existing Supabase project after owner restores it)
-- Call ledger (attempts) is separate from RESULT DOCK (n8n Ss12qCVyRnjrs9OH), which stays the result store.

CREATE TABLE IF NOT EXISTS nex_job_claim (
  job_id        text PRIMARY KEY,                 -- uniqueness = atomic dedupe
  attempt_id    text NOT NULL,
  star          text NOT NULL,
  route         text NOT NULL,                    -- n8n | activepieces | make | windmill
  model         text,
  request_sha256 text NOT NULL,
  state         text NOT NULL CHECK (state IN ('CLAIMED','DISPATCH_INTENT','DISPATCHED','CONFIRMED','FAILED','UNKNOWN')),
  execution_id  text,
  response_sha256 text,
  usage_tokens  integer,                          -- NULL = unknown, never invented
  cost_usd      numeric,                          -- NULL = unknown
  source_ref    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS nex_usage_budget (
  day       date NOT NULL,
  star      text NOT NULL,
  cap       integer NOT NULL CHECK (cap >= 0),
  reserved  integer NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  PRIMARY KEY (day, star),
  CHECK (reserved <= cap)                         -- over-cap reservation fails atomically
);

-- CLAIM (single statement each; run in one transaction):
-- 1) reserve budget — 0 rows updated => HOLD_QUOTA
--    UPDATE nex_usage_budget SET reserved = reserved + 1
--     WHERE day = (now() AT TIME ZONE 'Asia/Seoul')::date AND star = $star AND reserved < cap RETURNING reserved;
-- 2) claim job — 0 rows returned => HOLD_DUPLICATE (then ROLLBACK to release the reservation)
--    INSERT INTO nex_job_claim (job_id, attempt_id, star, route, model, request_sha256, state)
--    VALUES ($job_id, $attempt_id, $star, $route, $model, $req_sha, 'CLAIMED')
--    ON CONFLICT (job_id) DO NOTHING RETURNING job_id;
-- 3) COMMIT. Then: state=DISPATCH_INTENT before sending; DISPATCHED only with transport evidence;
--    CONFIRMED after readback + RESULT DOCK row; UNKNOWN if uncertain. Never auto-retry.
--    Failed/UNKNOWN attempts keep their reservation (conservative budget).
