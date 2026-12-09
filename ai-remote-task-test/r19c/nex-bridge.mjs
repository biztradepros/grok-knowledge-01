#!/usr/bin/env node
// DREAM NEX ONE R19-C — thin bidirectional bridge (Claude <-> Codex).
// Assembles official CLIs only; builds nothing that the official tools already do.
//   Claude target : `claude -p --output-format json [--resume <session_id>]`   (Claude Code headless)
//   Codex target  : `codex exec --json [resume <thread_id>]`                    (OpenAI Codex CLI)
// Adds only the common envelope (BLOCK 4): ACK, MESSAGE_ID dedupe, SHA256, rework cap.
//
// Usage: node nex-bridge.mjs dispatch <envelope.json> [--state <dir>]
//        node nex-bridge.mjs verify   <result.json>
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const MAX_REWORK = 1; // BLOCK 4: auto-fix / reverse-verify capped at 1 on first trial
const REQUIRED = ["JOB_ID", "MESSAGE_ID", "SOURCE_AI", "TARGET_AI", "TASK"];

const sha256 = (s) => crypto.createHash("sha256").update(s, "utf8").digest("hex");
const now = () => new Date().toISOString();
const newId = (p) => `${p}-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : def;
}

function writeJson(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(obj, null, 2) + "\n");
}

function which(bin) {
  const r = spawnSync("sh", ["-c", `command -v ${bin}`], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : null;
}

// ---------- adapters ----------
function runClaude(env) {
  const args = ["-p", env.TASK, "--output-format", "json", "--max-turns", String(env.MAX_TURNS ?? 1)];
  if (env.SESSION_ID) args.push("--resume", env.SESSION_ID);
  if (env.READ_ONLY !== false) args.push("--disallowedTools", "Bash", "Edit", "Write", "NotebookEdit");
  const r = spawnSync("claude", args, { encoding: "utf8", timeout: 300_000 });
  if (r.status !== 0) return { STATUS: "ERROR", ERROR: (r.stderr || r.error?.message || "").slice(0, 2000) };
  const out = JSON.parse(r.stdout);
  return {
    STATUS: out.is_error ? "ERROR" : "DONE",
    SESSION_ID: out.session_id,
    RESULT: out.result,
    COST_STATUS: { billed_to: "existing Claude auth", total_cost_usd_list: out.total_cost_usd },
    NATIVE: true,
  };
}

function runCodex(env) {
  const bin = which("codex");
  const authed = !!process.env.OPENAI_API_KEY || fs.existsSync(path.join(process.env.CODEX_HOME || `${process.env.HOME}/.codex`, "auth.json"));
  if (!bin || !authed) {
    return {
      STATUS: "HOLD",
      HOLD_REASON: [!bin && "codex CLI not installed", !authed && "no Codex auth (OPENAI_API_KEY or ~/.codex/auth.json)"].filter(Boolean),
      RESOLVE_WITH: [
        "npm install -g @openai/codex   (user-approved install)",
        "codex login   (ChatGPT plan) or set OPENAI_API_KEY via environment secret",
        "optional in Claude Code: /plugin marketplace add openai/codex-plugin-cc && /plugin install codex@openai-codex && /codex:setup",
      ],
      COST_STATUS: "NOT_INCURRED",
      NATIVE: false,
    };
  }
  const args = ["exec", "--json", "--skip-git-repo-check", "--sandbox", "read-only"];
  if (env.SESSION_ID) args.push("resume", env.SESSION_ID);
  args.push(env.TASK);
  const r = spawnSync(bin, args, { encoding: "utf8", timeout: 600_000 });
  if (r.status !== 0) return { STATUS: "ERROR", ERROR: (r.stderr || "").slice(0, 2000) };
  let thread = env.SESSION_ID ?? null, text = "", usage = null;
  for (const line of r.stdout.split("\n").filter(Boolean)) {
    const ev = JSON.parse(line);
    if (ev.type === "thread.started") thread = ev.thread_id;
    if (ev.type === "item.completed" && ev.item?.type === "agent_message") text = ev.item.text;
    if (ev.type === "turn.completed") usage = ev.usage;
  }
  return { STATUS: "DONE", SESSION_ID: thread, RESULT: text, COST_STATUS: { billed_to: "existing Codex auth", usage }, NATIVE: true };
}

const ADAPTERS = { CLAUDE: runClaude, CODEX: runCodex };

// ---------- dispatch ----------
function dispatch(file, stateDir) {
  const env = JSON.parse(fs.readFileSync(file, "utf8"));
  const missing = REQUIRED.filter((k) => !env[k]);
  if (missing.length) throw new Error(`envelope missing: ${missing.join(",")}`);
  const target = env.TARGET_AI.toUpperCase();
  if (!ADAPTERS[target]) throw new Error(`unknown TARGET_AI ${env.TARGET_AI}`);
  if ((env.REWORK_COUNT ?? 0) > MAX_REWORK) {
    return emit(stateDir, env, { STATUS: "REJECTED", ERROR: `REWORK_COUNT>${MAX_REWORK}` }, null);
  }

  // Dedupe: O_EXCL lock per MESSAGE_ID. Second delivery never executes.
  const lock = path.join(stateDir, "ledger", `${env.MESSAGE_ID}.lock`);
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  let fd;
  try {
    fd = fs.openSync(lock, "wx");
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
    const ack = { MESSAGE_ID: env.MESSAGE_ID, ACK: "DUPLICATE_REJECTED", AT: now(), FIRST_SEEN: fs.readFileSync(lock, "utf8") };
    writeJson(path.join(stateDir, "acks", `${env.MESSAGE_ID}.dup-${Date.now()}.json`), ack);
    console.log(JSON.stringify(ack));
    return ack;
  }
  const EXECUTION_ID = newId("EXE");
  fs.writeSync(fd, JSON.stringify({ EXECUTION_ID, AT: now() }));
  fs.closeSync(fd);

  // ACK is returned before any work starts.
  const ack = {
    JOB_ID: env.JOB_ID, MESSAGE_ID: newId("MSG"), PARENT_MESSAGE_ID: env.MESSAGE_ID,
    SOURCE_AI: target, TARGET_AI: env.SOURCE_AI, ACK: "RECEIVED", EXECUTION_ID, AT: now(),
  };
  writeJson(path.join(stateDir, "acks", `${env.MESSAGE_ID}.ack.json`), ack);
  console.log(JSON.stringify(ack));

  const t0 = Date.now();
  const out = ADAPTERS[target](env);
  return emit(stateDir, env, { ...out, DURATION_MS: Date.now() - t0 }, EXECUTION_ID);
}

function emit(stateDir, env, out, EXECUTION_ID) {
  const result = {
    JOB_ID: env.JOB_ID,
    MESSAGE_ID: newId("MSG"),
    PARENT_MESSAGE_ID: env.MESSAGE_ID,
    SOURCE_AI: env.TARGET_AI,
    TARGET_AI: env.SOURCE_AI,
    SESSION_ID: out.SESSION_ID ?? env.SESSION_ID ?? null,
    EXECUTION_ID,
    ACK: EXECUTION_ID ? "RECEIVED" : "NOT_EXECUTED",
    STATUS: out.STATUS,
    RESULT: out.RESULT ?? null,
    SHA256: out.RESULT != null ? sha256(out.RESULT) : null,
    COST_STATUS: out.COST_STATUS ?? "UNKNOWN",
    NATIVE: out.NATIVE ?? false,
    REWORK_COUNT: env.REWORK_COUNT ?? 0,
    ...(out.HOLD_REASON && { HOLD_REASON: out.HOLD_REASON, RESOLVE_WITH: out.RESOLVE_WITH }),
    ...(out.ERROR && { ERROR: out.ERROR }),
    DURATION_MS: out.DURATION_MS,
    AT: now(),
  };
  writeJson(path.join(stateDir, "outbox", `${env.MESSAGE_ID}.result.json`), result);
  console.log(JSON.stringify(result));
  return result;
}

function verify(file) {
  const r = JSON.parse(fs.readFileSync(file, "utf8"));
  const ok = r.RESULT == null ? r.SHA256 == null : sha256(r.RESULT) === r.SHA256;
  console.log(JSON.stringify({ MESSAGE_ID: r.MESSAGE_ID, SHA256_MATCH: ok }));
  process.exitCode = ok ? 0 : 1;
}

const [cmd, file] = process.argv.slice(2);
const stateDir = arg("--state", path.join(process.cwd(), "state"));
if (cmd === "dispatch") dispatch(file, stateDir);
else if (cmd === "verify") verify(file);
else {
  console.error("usage: nex-bridge.mjs dispatch <envelope.json> [--state dir] | verify <result.json>");
  process.exitCode = 2;
}
