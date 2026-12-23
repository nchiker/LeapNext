// P6.4 t2:p64-depth (docs/parts/P6.4.md section 8; plan review D3, D-N3, M2, M6): the recursion maximum with the spill. `CALL r(n)` (the empty-program form of t2:p42-depth; one parameter = 13 B a level) returns for n up to the
// pinned N_CAP and ends in error 6 (the same screen as Leap's error 6) one above it, with SPILL_MAX banks held at the failure and none, and the free count as before, after it. 5,000 returns for one parameter. (A PROC takes exactly one parameter [D manual], so the two-parameter mix of the plan review cannot be built; P6.12.5/P12.5, OD17, must re-pin N_CAP.) H and N_CAP are recorded for the empty program and for one holding 250 numbers and 250 strings (M6: P6.2b re-rules the
// cap against its largest-table program). Control: a wrong pin is reported (the pinned value is compared with the bisect and a changed one must differ).
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase, compare, describe } from '../lib/t3.mjs';
import { depthMax } from '../lib/p42-cases.mjs';
import { peek, w16, watchFetches } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const N_CAP = 10043;   // P12.4: RT_FLOOR $A320 takes 800 B of the run region for PLAY's strings and cells (10,584 before). P12.5 note: P12.5: 8 float temporaries take 20 B of the run region (10,602 before; docs/parts/P12.5.md section 7 predicted 10,584); the measured maximum for the empty program, one parameter; this unit's own bisect must find it. The one place that pins it: t2:p42-depth carries a copy (a shared module needs an allow-list entry and p42-cases.mjs is oracle-locked; code review L-6). P6.12.5/P12.5 (OD17) must re-pin both.

const MAXI = 400_000_000;
const prog1 = (n, extra = []) => ({ set: 'p64', id: `depth1.${n}.${extra.length}`, lines: [...extra, `CALL r(${n})`, 'PRINT "ok"', 'END', 'PROC r(n):', 'IF n > 0 THEN', 'CALL r(n - 1)', 'ENDIF', 'ENDP'], keys: [], maxi: MAXI, packages: [], tags: [] });
const prog2 = (n) => ({ set: 'p64', id: `depthfor.${n}`, lines: [`CALL r(${n})`, 'PRINT "ok"', 'END', 'PROC r(n):', 'IF n > 0 THEN', 'FOR i = 1 TO 1', 'CALL r(n - 1)', 'NEXT i', 'ENDIF', 'ENDP'], keys: [], maxi: MAXI, packages: [], tags: [] });
const big = () => [...Array.from({ length: 250 }, (_, i) => `n${i} = ${i % 7}`), ...Array.from({ length: 250 }, (_, i) => `s${i}$ = "x"`)];

export default async function run(ctx) {
  const bad = [], notes = [], text = Buffer.from(ctx.file('out/baseline/p42.json')), sha = (b) => createHash('sha256').update(b).digest('hex');
  const rec = JSON.parse(text.toString('utf8')), lock = JSON.parse(Buffer.from(ctx.file('p42.lock.json')).toString('utf8'));
  if (sha(text) !== lock.sha256) bad.push('out/baseline/p42.json does not match p42.lock.json');
  const env = ctxEnv(ctx), SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  // one run with the watchers: the spills (entries of SPILL_OUT that carried on), the banks held when error 6 is raised, H at the first call, the free count before and after
  const go = (kase) => {
    const o = { spills: 0, held: -1, H: 0, free0: 0, free1: 0, nb1: -1, mach: null };
    const r = runCase(env, kase, 'run', { onRunMachine: (m) => {
      o.mach = m; o.free0 = peek(m, S('MGR_FREE_CNT'))[0];
      let first = true;
      watchFetches(m, [S('VM_CALL3')], () => { if (first) { first = false; o.H = w16(m, S('RT_BOT')) - w16(m, S('RT_LIMIT')); } });
      for (const n of ['SPILL_CALL', 'SPILL_FOR', 'SPILL_PSP']) watchFetches(m, [S(n)], () => { if (peek(m, S('GATE_SHOWN'))[0] === 0xFF) o.spills++; });   // the HOME stubs, HOME shown (the compile bank has other code at the same addresses)
      watchFetches(m, [S('VM_ERR_CALL_STACK_OVERFLOW')], () => { if (peek(m, S('GATE_SHOWN'))[0] === 0xFF) o.held = peek(m, S('SPILL_NB'))[0]; });   // P10.2: HOME shown only (a bank's code can lie at the same address: bank 5's exit does since P10.2)
    } }).t3r;
    o.rec = r; o.free1 = peek(o.mach, S('MGR_FREE_CNT'))[0]; o.nb1 = peek(o.mach, S('SPILL_NB'))[0];
    return o;
  };
  const ok = (o) => o.rec.status === 'OK' && o.rec.ce === 0 && o.rec.ve === 0 && !o.rec.msg;
  const cap = (mk, lo, hi) => depthMax((n) => go(mk(n)).rec, lo, hi);
  // (1) the empty program, one parameter: the bisect finds the pin
  const nCap = cap(prog1, 5000, 12000);
  if (nCap !== N_CAP) bad.push(`N_CAP is ${nCap}, the unit pins ${N_CAP} (control: a changed pin would have been reported the same way)`);
  const at = go(prog1(nCap)), above = go(prog1(nCap + 1));
  if (!ok(at)) bad.push(`n=${nCap} did not return normally`);
  if (above.rec.ve !== 6 || above.held !== 16) bad.push(`n=${nCap + 1}: ve ${above.rec.ve}, banks held at the error ${above.held} (want 6 and SPILL_MAX 16)`);
  const cmp = compare('t3r', prog1(nCap + 1), rec.depth.above, above.rec, `t2:p64-depth:${nCap + 1}`, []);
  if (!cmp.pass) bad.push(`error 6 above the cap differs from Leap's: ${describe(cmp.diffs)}`);
  for (const [tag, o] of [['at the cap', at], ['above the cap', above]]) {
    if (o.nb1 !== 0 || o.free1 !== o.free0) bad.push(`${tag}: after the run SPILL_NB ${o.nb1}, free banks ${o.free1} (was ${o.free0})`);
  }
  // (2) 5,000 deep: one parameter, FOR round the call (25 B a level)
  const d1 = go(prog1(5000)), d2 = go(prog2(5000));
  if (!ok(d1) || d1.spills < 1) bad.push(`5,000 deep, one parameter: ve ${d1.rec.ve}, ${d1.spills} spills`);
  if (!ok(d2) || d2.spills < 1) bad.push(`5,000 deep, FOR round the call: ve ${d2.rec.ve}, ${d2.spills} spills`);
  for (const [tag, o] of [['one parameter', d1], ['FOR round the call', d2]]) if (o.nb1 !== 0 || o.free1 !== o.free0) bad.push(`5,000 deep, ${tag}: after the run SPILL_NB ${o.nb1}, free ${o.free1} (was ${o.free0})`);
  if (!d1.rec.rows.some((r) => r.trim() === 'ok') || !d2.rec.rows.some((r) => r.trim() === 'ok')) bad.push('the 5,000-deep runs did not print ok');
  // the FOR-mix cap, recorded (and: it must hold 5,000)
  const cap2 = cap(prog2, 5000, 12000);
  if (cap2 < 5000) bad.push(`FOR-mix cap ${cap2} is below 5,000`);
  // (3) M6: H and N_CAP of a program with 250 numbers and 250 strings
  const capBig = cap((n) => prog1(n, big()), 1500, 12000), hBig = go(prog1(10, big())).H;
  notes.push(`empty program: H ${at.H} B, N_CAP ${nCap} (one parameter, 13 B a level; ${at.spills} spills at the cap, 16 banks at error 6); FOR round the call: N_CAP ${cap2}; 250 numbers + 250 strings: H ${hBig} B, N_CAP ${capBig}`);
  if (capBig < 5000) bad.push(`with 250 numbers and 250 strings N_CAP is ${capBig}: below 5,000 (P6.2b must re-rule the cap, M6)`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `${notes.join('; ')}; 5,000 returns for one parameter and with a FOR round the call (${d1.spills} and ${d2.spills} spills); error 6 one above the cap equals Leap's screen; the banks and the free count are back` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p64-depth');
