// DF NEWS verification gate. A watermark-free (public) render requires ALL of:
//   1. job.verification.status === 'VERIFIED'            (necessary, never sufficient)
//   2. a ledger entry for job.source.sourceId with evidence (Drive doc id + revision, or local snapshot + sha256)
//   3. job.source.url is one of the entry's officialUrls  (no press re-reports as the source)
//   4. license.status === 'PASS'
//   5. every number shown on screen is covered by a PASS claim (derived deltas/% from covered pairs allowed)
//   6. approval.publishAllowed === true by a named human (not an agent), and approval.dataSha256 equals the
//      sha256 of the job's content now (any content edit after approval re-opens the gate)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const AGENT_NAMES = /\b(claude|gpt|chatgpt|openai|gemini|bard|copilot|grok|llm|bot|agent|ai|assistant|anthropic)\b/i;

const UNIT = {'만': 1e4, '천': 1e3, '억': 1e8, '조': 1e12};
const unitMul = (unit = '') => {
  const u = unit.replace(/\s/g, '');
  if (u.startsWith('만')) return 1e4;
  if (u.startsWith('억')) return 1e8;
  if (u.startsWith('조')) return 1e12;
  if (u.startsWith('천')) return 1e3;
  return 1;
};

/** Extract every number in Korean text as an absolute value ("5만 6천" -> 56000, "1,132억" -> 1.132e11, "35만" -> 350000). */
export const numbersInText = (raw) => {
  const out = [];
  // dates like "2027.1~" / "2026.11.27" are year + month (+ day), not a decimal number
  const text = raw.replace(/(?<![\d,.])((?:19|20)\d{2})\.(\d{1,2})(?:\.(\d{1,2}))?(?![\d.]|\s*[만천억조])/g, (_, y, m, d) => `${y}년 ${m}월${d ? ` ${d}일` : ''}`);
  const re = /(\d[\d,]*(?:\.\d+)?)\s*(만|천|억|조)?(?:\s*(\d[\d,]*(?:\.\d+)?)\s*(천|만))?/g;
  let m;
  while ((m = re.exec(text))) {
    let v = parseFloat(m[1].replace(/,/g, '')) * (m[2] ? UNIT[m[2]] : 1);
    if (m[3] && m[4] && UNIT[m[4]] < (UNIT[m[2]] ?? Infinity)) v += parseFloat(m[3].replace(/,/g, '')) * UNIT[m[4]];
    else if (m[3]) out.push(parseFloat(m[3].replace(/,/g, '')) * (m[4] ? UNIT[m[4]] : 1));
    out.push(v);
  }
  return out;
};

/** Content that makes claims (style/palette excluded). Approval is bound to its hash. */
export const contentOf = (job) => ({
  source: job.source,
  hook: {kicker: job.hook.kicker, title: job.hook.title, subtitle: job.hook.subtitle, sticker: job.hook.sticker},
  scenes: job.scenes,
  thumbnails: job.thumbnails,
  disclaimer: job.disclaimer ?? null,
  narration: job.narration ? job.narration.segments : null,
  publish: job.publish?.summary ?? null,
});
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
export const dataSha256 = (job) => crypto.createHash('sha256').update(JSON.stringify(canon(contentOf(job)))).digest('hex');

/** All on-screen numbers: [{where, value, derivedFrom?}] */
export const shownNumbers = (job) => {
  const list = [];
  const txt = (where, s) => s && numbersInText(s).forEach((value) => list.push({where, value}));
  txt('hook.kicker', job.hook.kicker);
  txt('hook.title', job.hook.title);
  txt('hook.subtitle', job.hook.subtitle);
  txt('hook.sticker', job.hook.sticker);
  txt('disclaimer', job.disclaimer);
  job.scenes.forEach((s, i) => {
    const w = `scenes.${i}`;
    for (const k of ['kicker', 'title', 'label', 'callout', 'beforeLabel', 'afterLabel']) txt(`${w}.${k}`, s[k]);
    for (const k of ['lines', 'caption']) (s[k] ?? []).forEach((l, j) => txt(`${w}.${k}.${j}`, l));
    if (s.type === 'compare_bars')
      s.items.forEach((it, j) => {
        const mul = unitMul(s.unit);
        txt(`${w}.items.${j}.label`, it.label);
        list.push({where: `${w}.items.${j}.before`, value: it.before * mul});
        list.push({where: `${w}.items.${j}.after`, value: it.after * mul});
        list.push({where: `${w}.items.${j}.delta`, value: Math.abs(it.after - it.before) * mul, derivedFrom: [it.before * mul, it.after * mul]});
      });
    if (s.type === 'counter') {
      const mul = unitMul(s.unit);
      list.push({where: `${w}.value`, value: s.value * mul});
      if (s.from !== undefined) list.push({where: `${w}.from`, value: s.from * mul});
    }
    if (s.type === 'bars') {
      const mul = unitMul(s.unit);
      s.items.forEach((it, j) => list.push({where: `${w}.items.${j}`, value: it.value * mul}));
      if (s.total) list.push({where: `${w}.total`, value: s.total.value * mul});
    }
  });
  job.thumbnails.forEach((t, i) => {
    txt(`thumbnails.${i}.title`, t.title);
    txt(`thumbnails.${i}.bigText`, t.bigText);
    txt(`thumbnails.${i}.sub`, t.sub);
  });
  (job.narration?.segments ?? []).forEach((s, i) => txt(`narration.${i}`, s.text));
  txt('publish.summary', job.publish?.summary);
  return list;
};

const near = (a, b) => Math.abs(a - b) <= Math.max(1e-9, Math.abs(b) * 1e-9);

export const loadLedger = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

export const runGate = (job, ledger, ledgerPath) => {
  const reasons = [];
  const e = ledger.sources?.[job.source.sourceId];
  if (job.verification.status !== 'VERIFIED') reasons.push(`verification.status=${job.verification.status} (VERIFIED 필요, 단독으로는 불충분)`);
  if (!e) {
    reasons.push(`승인 원장에 ${job.source.sourceId} 항목 없음`);
    return {status: 'HOLD', approved: false, reasons, uncovered: [], holdClaimsUsed: [], dataSha256: dataSha256(job)};
  }
  // evidence
  const ev = (e.evidence ?? []).filter((x) => {
    if (x.snapshotPath) {
      const abs = path.resolve(path.dirname(ledgerPath), x.snapshotPath);
      return fs.existsSync(abs) && crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex') === x.sha256;
    }
    return Boolean(x.driveDocId && x.modifiedTime);
  });
  if (!ev.length) reasons.push('원천자료 근거(evidence) 없음 또는 스냅샷 해시 불일치');
  if (!(e.officialUrls ?? []).includes(job.source.url)) reasons.push(`출처 URL이 원장의 공식 원문 목록에 없음: ${job.source.url}`);
  if (e.license?.status !== 'PASS') reasons.push(`이용조건 ${e.license?.status ?? '미기록'}: ${e.license?.note ?? ''}`);
  // numbers
  const pass = (e.claims ?? []).filter((c) => c.status === 'PASS').flatMap((c) => c.values);
  const hold = (e.claims ?? []).filter((c) => c.status !== 'PASS');
  const uncovered = [];
  const holdClaimsUsed = new Set();
  for (const n of shownNumbers(job)) {
    const ok = n.derivedFrom ? n.derivedFrom.every((d) => pass.some((v) => near(v, d))) : pass.some((v) => near(v, n.value));
    if (!ok) {
      uncovered.push(n);
      hold.filter((c) => c.values.some((v) => near(v, n.value))).forEach((c) => holdClaimsUsed.add(c.id));
    }
  }
  if (uncovered.length) reasons.push(`PASS 근거 없는 수치 ${uncovered.length}건 (HOLD claim: ${[...holdClaimsUsed].join(', ') || '원장에 없음'})`);
  // human approval bound to content
  const a = e.approval ?? {};
  const sha = dataSha256(job);
  if (a.publishAllowed !== true) reasons.push('공개 승인(publishAllowed) 없음');
  if (!a.approvedBy || AGENT_NAMES.test(a.approvedBy)) reasons.push('사람 승인자(approvedBy) 없음 또는 에이전트 이름');
  if (a.publishAllowed === true && a.dataSha256 !== sha) reasons.push('승인 이후 내용이 바뀜 (dataSha256 불일치)');
  const approved = reasons.length === 0;
  return {status: approved ? 'PASS' : 'HOLD', approved, reasons, uncovered, holdClaimsUsed: [...holdClaimsUsed], dataSha256: sha};
};
