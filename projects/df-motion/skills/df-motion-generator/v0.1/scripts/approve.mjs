#!/usr/bin/env node
// Human-only publish approval. Writes approval into the ledger for ONE job's exact content.
//   node scripts/approve.mjs --job <job.json> --approver "홍길동"
// Refuses: non-interactive shells (agents/CI), agent-like approver names, any HOLD claim or uncovered number,
// license not PASS, source URL not official. The reviewer must type the sourceId to confirm.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import {fileURLToPath} from 'node:url';
import {AGENT_NAMES, loadLedger, runGate} from './lib/gate.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEDGER = path.resolve(ROOT, '../../../verification/approval_ledger.json');
const a = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, arr) => (v.startsWith('--') ? [...acc, [v.slice(2), arr[i + 1]]] : acc), []));
if (!a.job || !a.approver) {
  console.error('usage: node scripts/approve.mjs --job <job.json> --approver "이름"');
  process.exit(2);
}
if (!process.stdin.isTTY || !process.stdout.isTTY) {
  console.error('[approve] 대화형 터미널에서 사람이 직접 실행해야 합니다 (non-TTY 거부).');
  process.exit(1);
}
if (AGENT_NAMES.test(a.approver)) {
  console.error('[approve] 에이전트 이름은 승인자가 될 수 없습니다.');
  process.exit(1);
}
const job = JSON.parse(fs.readFileSync(path.resolve(a.job), 'utf8'));
const ledger = loadLedger(LEDGER);
const entry = ledger.sources[job.source.sourceId];
if (!entry) {
  console.error(`[approve] 원장에 ${job.source.sourceId} 없음`);
  process.exit(1);
}
// evaluate everything except the approval itself
const probe = runGate({...job, verification: {...job.verification, status: 'VERIFIED'}}, {sources: {[job.source.sourceId]: {...entry, approval: {publishAllowed: true, approvedBy: a.approver, dataSha256: null}}}}, LEDGER);
const blocking = probe.reasons.filter((r) => !r.includes('dataSha256'));
if (blocking.length) {
  console.error('[approve] 승인 불가:\n  - ' + blocking.join('\n  - '));
  for (const u of probe.uncovered) console.error(`    · ${u.where} = ${u.value}`);
  process.exit(1);
}
const rl = readline.createInterface({input: process.stdin, output: process.stdout});
const typed = await rl.question(`공개 승인합니다. 확인을 위해 sourceId(${job.source.sourceId})를 입력하세요: `);
rl.close();
if (typed.trim() !== job.source.sourceId) {
  console.error('[approve] 불일치 — 취소');
  process.exit(1);
}
entry.approval = {publishAllowed: true, approvedBy: a.approver, approvedAt: new Date().toISOString(), dataSha256: probe.dataSha256, job: path.relative(path.dirname(LEDGER), path.resolve(a.job))};
fs.writeFileSync(LEDGER, JSON.stringify(ledger, null, 2) + '\n');
console.log(`[approve] 기록 완료: ${job.source.sourceId} dataSha256=${probe.dataSha256}`);
