// P4.2 t2:p42-depth (docs/parts/P4.2.md 8.1): the run-time recursion maximum on LeapNext equals Leap's. `CALL r(n)` with an empty program (r(n) calls r(n-1) down to 0, so n + 1 frames) returns normally for n up to the
// maximum and ends in the same error above it; the maximum is found by a bisect on LeapNext and compared with the one tools/oracle-p42.mjs recorded from Leap's release ROM (out/baseline/p42.json, p42.lock.json: the unit never
// runs Leap); the records at the maximum and one above equal Leap's field by field (status, ce, ve, msg, line, rows 0-22, attrs, pixels). PLAN 5.1: "recursion depth 739 passes" = n 738, 739 frames of 12 B in the carve.
// The lowest machine-stack SP over the maximum run and the stack headroom to $F800 are RECORDED (not budgets). Part A moves no carve, so the figure is the reference of Part B (P4.4b).
// Control: the same comparison against a record whose error code is changed must FAIL (a unit that cannot fail proves nothing).
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase, compare, describe } from '../lib/t3.mjs';
import { depthProgram, depthMax } from '../lib/p42-cases.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], text = Buffer.from(ctx.file('out/baseline/p42.json')), sha = (b) => createHash('sha256').update(b).digest('hex');
  const rec = JSON.parse(text.toString('utf8')), lock = JSON.parse(Buffer.from(ctx.file('p42.lock.json')).toString('utf8'));
  if (sha(text) !== lock.sha256) bad.push('out/baseline/p42.json does not match p42.lock.json');
  if (sha(Buffer.from(ctx.file('tests/lib/p42-cases.mjs'))) !== rec.cases_sha256) bad.push('tests/lib/p42-cases.mjs changed since the oracle was recorded: node tools/oracle-p42.mjs --rebuild --reason "..." --relock');
  const env = ctxEnv(ctx);
  let minSp = 0xFFFF, runs = 0;
  const track = { onMachine: (m) => { const orig = m.stepInstruction.bind(m), st = m.cpu.state; m.stepInstruction = () => { orig(); if (st.sp < minSp) minSp = st.sp; }; } };
  const go = (n, t) => { runs++; return runCase(env, depthProgram(n), 'run', t ? track : {}).t3r; };
  const max = depthMax((n) => go(n));
  if (max !== rec.depth.max) bad.push(`the recursion maximum is n=${max}, Leap's is n=${rec.depth.max}`);
  const at = go(max, true), above = go(max + 1);
  for (const [tag, want, got, n] of [['at the maximum', rec.depth.at, at, max], ['one above', rec.depth.above, above, max + 1]]) {
    const res = compare('t3r', depthProgram(n), want, got, `t2:p42-depth:${n}`, []);
    if (!res.pass) bad.push(`${tag} (n=${n}): ${describe(res.diffs)}`);
  }
  if (above.ve === 0 && !above.msg) bad.push('one above the maximum returned normally');
  // the control: the same comparison with the recorded error code changed must find a difference
  const ctl = compare('t3r', depthProgram(max + 1), { ...rec.depth.above, ve: (rec.depth.above.ve + 1) & 255 }, above, 'control', []);
  if (ctl.pass) bad.push('control: a changed error code was not detected');
  const headroom = minSp - 0xF800;
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `recursion maximum n=${max} (${max + 1} frames) = Leap's ${rec.depth.max}; above it error ve=${above.ve} msg=${above.msg}, equal to Leap; lowest machine SP $${minSp.toString(16)} at the maximum (${headroom} B above $F800) [record, not a budget]; ${runs} runs` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p42-depth');
