// P4.2 t2:p42-depth (docs/parts/P4.2.md 8.1): the run-time recursion maximum on LeapNext equals Leap's. `CALL r(n)` with an empty program (r(n) calls r(n-1) down to 0, so n + 1 frames) returns normally for n up to the
// maximum and ends in the same error above it; the maximum is found by a bisect on LeapNext and compared with the one tools/oracle-p42.mjs recorded from Leap's release ROM (out/baseline/p42.json, p42.lock.json: the unit never
// runs Leap); the records at the maximum and one above equal Leap's field by field (status, ce, ve, msg, line, rows 0-22, attrs, pixels). PLAN 5.1: "recursion depth 739 passes" = n 738, 739 frames of 12 B in the carve.
// P6.3: the call frame is 4 B (the return address is [lo][hi][bank]), so the maximum falls 1276 -> 1178 (plan review: about 1,177; the floor stays PLAN 5.1's 739).
// P4.4b: the control stack left the pool (n = 1266 on LeapNext at P4.4b, 1276 from P5.4: the string table rows are 3 B); this unit takes the place of the note's t2:p44b-depth.
// The lowest machine-stack SP over the maximum run and the stack headroom to $F800 are RECORDED (not budgets). Part A moves no carve, so the figure is the reference of Part B (P4.4b).
// Control: the same comparison, of the failing run against itself with the error code changed, must FAIL on that field (a unit that cannot fail proves nothing).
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
  // P4.4b: the control stack has its own region ($A000 to the tables), so the maximum is far above Leap's; the bisect's upper bound is raised, and the measured maximum may not fall below the 739 frames of PLAN 5.1
  // P6.4 (plan review L8): the maximum is the spill's cap; t2:p64-depth owns the bisect and the pin. Here two probes check it (N_CAP returns, N_CAP + 1 gives error 6) and the comparison with Leap stays at Leap's own n.
  const N_CAP = 10043, max = N_CAP;   // a copy of the pin in t2:p64-depth, whose bisect finds it (empty program, one parameter, 16 spill banks); keep the two equal
  { const a = go(max, true), b = go(max + 1); if (a.ve !== 0 || a.msg) bad.push(`n=${max} (N_CAP) did not return normally: ve ${a.ve} ${a.msg}`); if (b.ve !== 6) bad.push(`n=${max + 1} did not end in error 6: ve ${b.ve}`); }
  // P4.3 plan review M4: the pool is 9,216 B (Leap's 9,211 B + 5): the maximum must be at least Leap's and is recorded; a higher one (class L) is compared at Leap's own maximum and one above that
  if (max < rec.depth.max) bad.push(`the recursion maximum is n=${max}, below Leap's n=${rec.depth.max}`);
  // (the old pin of 1178, P6.3, is gone: with the spill the maximum is N_CAP)
  const cmpMax = Math.min(max, rec.depth.max);
  const at = go(cmpMax, true), above = go(cmpMax + 1);
  for (const [tag, want, got, n] of [['at the maximum', rec.depth.at, at, cmpMax], ['one above', rec.depth.above, above, cmpMax + 1]]) {
    if (max > rec.depth.max && tag === 'one above') continue;   // class L: the maximum rose, so Leap's max+1 is not an error here (checked as max+1 below)
    const res = compare('t3r', depthProgram(n), want, got, `t2:p42-depth:${n}`, []);
    if (!res.pass) bad.push(`${tag} (n=${n}): ${describe(res.diffs)}`);
  }
  if (max === rec.depth.max && above.ve === 0 && !above.msg) bad.push('one above the maximum returned normally');
  // P4.3 code review L3: when the maximum rose, max+1 itself must still fail (ve 6)
  let top = null;
  if (max > rec.depth.max) { top = go(max + 1); if (top.ve !== rec.depth.above.ve) bad.push(`n=${max + 1} (one above the raised maximum) did not fail like Leap above its maximum (ve ${rec.depth.above.ve}; got ${top.ve})`); }
  // the control: the failing run (one above the maximum) against itself with only the error code changed must differ, in ve alone (against Leap's record it would differ whatever the ROM does once the maximum has risen)
  const fail = top ?? above, ctl = compare('t3r', depthProgram(max + 1), { ...fail, ve: (fail.ve + 1) & 255 }, fail, 'control', []);
  if (ctl.pass || ctl.diffs.map((d) => d.field).join() !== 've') bad.push(`control: a changed error code was not detected alone (${ctl.diffs.map((d) => d.field).join() || 'no difference'})`);
  const headroom = minSp - 0xF800;
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `recursion maximum n=${max} (${max + 1} frames; Leap's n=${rec.depth.max}${max > rec.depth.max ? ', +' + (max - rec.depth.max) + ' = class L' : ''}); n=${max + 1} fails with ve ${rec.depth.above.ve}; at Leap's n=${cmpMax} and ${cmpMax + 1} the records are compared with Leap's; lowest machine SP $${minSp.toString(16)} at the maximum (${headroom} B above $F800) [record, not a budget]; ${runs} runs` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p42-depth');
