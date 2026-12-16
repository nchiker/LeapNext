// P1.2: `node tests/speed.mjs --selftest`: planted faults for the speed tool's compare, guard, match and alignment logic, each with a control that
// shows the check can fail (the P0.3 convention). Works in a scratch directory inside LeapNext (LN_SPEED_DIR, LN_SPEED_LOCK, LN_SPEED_DOC and
// LN_TESTS_ROOT are redirected), and proves at the end that the real out/speed, speed.lock.json and docs/SPEED.md were not touched.
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as C from './core.mjs';
import { findExact } from './bench.mjs';
import { LN, abs, sha256 } from '../lib/inputs.mjs';

const SCRATCH = 'out/speed-selftest';
const REAL = ['out/speed/leap.json', 'out/speed/ln.json', 'speed.lock.json', 'docs/SPEED.md'];
const fileSha = (p) => (existsSync(abs(p)) ? sha256(readFileSync(abs(p))) : null);
const results = [];
function t(name, fn) {
  try { const d = fn(); results.push({ name, ok: true, detail: d ?? '' }); }
  catch (e) { results.push({ name, ok: false, detail: String((e && e.message) || e) }); }
}
async function ta(name, fn) {
  try { const d = await fn(); results.push({ name, ok: true, detail: d ?? '' }); }
  catch (e) { results.push({ name, ok: false, detail: String((e && e.message) || e) }); }
}
const need = (cond, msg) => { if (!cond) throw new Error(msg); };
const stops = (fn, re, what) => {   // fn must throw a Stop whose text matches re
  try { fn(); } catch (e) { need(e instanceof C.Stop, `${what}: threw ${e && e.message}, not a Stop`); need(re.test(e.message), `${what}: Stop text "${e.message}" does not match ${re}`); return; }
  throw new Error(`${what}: no Stop was raised`);
};

// ---- synthetic data ----
const programsReal = () => C.readPrograms();
const rec = (side, id, i) => (id === 'boot' ? { side, id, ticks: 31857624, instr: 831471, screenSha: 'b' } : { side, id, compile: 100_000_000, run: 200_000_000, instr: 1000 + i, framesSysvar: 1, screenSha: 's' + i });
const synth = (side, programs) => Object.fromEntries([...programs.filter((p) => side === 'ln' || p.oracle !== false).map((p) => p.id), 'boot'].map((id, i) => [id, rec(side, id, i)]));
const scale = (r, k, f) => ({ ...r, [k]: Math.round(r[k] * f) });

export async function selftest() {
  const before = REAL.map(fileSha);
  rmSync(abs(SCRATCH), { recursive: true, force: true });
  mkdirSync(abs(SCRATCH), { recursive: true });
  process.env.LN_SPEED_DIR = `${SCRATCH}/speed`; process.env.LN_SPEED_LOCK = `${SCRATCH}/speed.lock.json`;
  process.env.LN_SPEED_DOC = `${SCRATCH}/SPEED.md`; process.env.LN_TESTS_ROOT = `${SCRATCH}/tests`;
  const programs = programsReal(), budgets = C.readBudgets();
  const leapRecs = synth('leap', programs);
  const classOf = (cls) => programs.filter((p) => p.class === cls);

  // 5. speed-compare: every column and class, at the edges
  t('speed-compare: limit PASS, limit+0.02% OVER, limit+0.005% PASS (allowance), EDGE within 0.1%, every column and class', () => {
    let n = 0;
    for (const [column, col] of Object.entries(budgets.columns)) {
      for (const cls of budgets.classes) {
        const b = col[cls], target = classOf(cls)[0];
        const run = (pctOver) => {
          const ln = synth('ln', programs);
          const k = cls === 'compile' ? 'compile' : 'run';
          ln[target.id] = scale(ln[target.id], k, 1 + pctOver / 100);
          const res = C.compare({ leap: leapRecs, ln, programs, budgets, column });
          return res.rows.find((r) => r.id === `${target.id}.${k}`);
        };
        need(run(b).pass, `${column} ${cls}: exactly at +${b}% must PASS`);
        need(run(b + 0.005).pass, `${column} ${cls}: +${b + 0.005}% must PASS (allowance)`);
        need(!run(b + 0.02).pass, `${column} ${cls}: +${b + 0.02}% must be OVER`);
        need(run(b).edge, `${column} ${cls}: +${b}% is within 0.1% of the limit: EDGE`);
        if (b >= 3) need(!run(b - 0.5).edge, `${column} ${cls}: 0.5 points under the limit is not EDGE`);
        n += 4;
      }
    }
    // PRINT: +0.00% PASS, +0.05% OVER (explicit)
    const pr = classOf('print')[0];
    const one = (f) => { const ln = synth('ln', programs); ln[pr.id] = scale(ln[pr.id], 'run', f); return C.compare({ leap: leapRecs, ln, programs, budgets, column: 'P2-P4' }).rows.find((r) => r.id === `${pr.id}.run`); };
    need(one(1).pass && !one(1.0005).pass, 'PRINT +0.00% PASS and +0.05% OVER');
    // exactly at the limit, in integers: N*10000 == L*(10000+bp) must PASS and N+1 must be OVER (so `<=` changed to `<` fails here)
    for (const b of [3, 10]) {
      const L = 10_000_000, bp = Math.round((b + budgets.allowancePct) * 100), N = L * (10000 + bp) / 10000;
      need(Number.isInteger(N) && N * 10000 === L * (10000 + bp), `integer limit case for ${b}%`);
      need(C.check(L, N, b, { allowancePct: budgets.allowancePct }).pass, `exactly at the limit (${b}%, N=${N}) must PASS`);
      need(!C.check(L, N + 1, b, { allowancePct: budgets.allowancePct }).pass, `one tick over the limit (${b}%) must be OVER`);
      n += 2;
    }
    // control: the allowance mutated to 0 makes the +0.005% case OVER, so the check can fail
    need(!C.check(200_000_000, Math.round(200_000_000 * 1.00005), 0, { allowancePct: 0 }).pass && C.check(200_000_000, Math.round(200_000_000 * 1.00005), 0).pass, 'control: allowance 0 must turn the +0.005% PASS into OVER');
    return `${n} edge cases + PRINT + control`;
  });
  t('speed-compare: compile class is checked on compile-long and on the sum of 12 compile ticks; the other 11 compile phases are not checked one by one', () => {
    const cl = classOf('compile')[0], others = programs.filter((p) => p !== cl);
    const a = synth('ln', programs); a[cl.id] = scale(a[cl.id], 'compile', 1.1002);   // compile-long +10.02%
    const ra = C.compare({ leap: leapRecs, ln: a, programs, budgets, column: 'P2-P4' });
    need(ra.rows.find((r) => r.id === `${cl.id}.compile`).pass === false && ra.rows.find((r) => r.id === 'compile-sum').pass === true, 'compile-long OVER, sum PASS');
    const b = synth('ln', programs); for (const p of others) b[p.id] = scale(b[p.id], 'compile', 1.12);   // the other 11 +12%
    const rb = C.compare({ leap: leapRecs, ln: b, programs, budgets, column: 'P2-P4' });
    need(rb.rows.find((r) => r.id === `${cl.id}.compile`).pass === true && rb.rows.find((r) => r.id === 'compile-sum').pass === false, 'sum OVER, compile-long PASS');
    need(rb.rows.filter((r) => r.id.endsWith('.compile')).length === 1, 'only compile-long has a per-benchmark compile row');
    need(rb.lines.every((l) => /^(PASS|OVER|INFO) /.test(l)), 'every line starts with PASS, OVER or INFO (no unit status in the summary)');
    return 'both directions';
  });
  t('speed-over-report: int-for 5% slower in P2-P4 gives OVER int-for ... delta=+5.00% limit=+3.01%, CHECK OVER, exit 1; control: equal data PASS exit 0; information mode exit 0', () => {
    const ln = synth('ln', programs); ln['int-for'] = scale(ln['int-for'], 'run', 1.05);
    const res = C.compare({ leap: leapRecs, ln, programs, budgets, column: 'P2-P4' });
    const line = res.lines.find((l) => l.startsWith('OVER int-for.run'));
    need(line && /delta=\+5\.00% limit=\+3\.01%/.test(line), `OVER line: ${line}`);
    need(res.check('P2.6') === 'CHECK P2.6 column=P2-P4 OVER n=12/13', res.check('P2.6'));
    need(C.exitFor(res.ok, false) === 1, 'exit 1');
    const eq = C.compare({ leap: leapRecs, ln: synth('ln', programs), programs, budgets, column: 'P2-P4' });
    need(eq.ok && C.exitFor(eq.ok, false) === 0 && eq.check('P2.6') === 'CHECK P2.6 column=P2-P4 PASS n=13/13', 'control: equal data must PASS');
    const info = C.compare({ leap: leapRecs, ln, programs, budgets, column: 'P2-P4', info: true });
    need(info.lines.some((l) => l.startsWith('INFO int-for.run') && l.endsWith('would=OVER')) && C.exitFor(info.ok, true) === 0, 'information mode: INFO ... would=OVER, exit 0');
    return line;
  });
  t('speed-vs-p37 (P4.1): the "delta against P3.7" column reads exact ticks, is information only (the verdict does not change), and an equal reference reads 0', () => {
    const ln = synth('ln', programs), ref = { records: Object.fromEntries(Object.entries(ln).map(([id, r]) => [id, { compile: r.compile, run: r.run }])) };
    const zero = C.compare({ leap: leapRecs, ln, programs, budgets, column: 'P2-P4', ref });
    need(zero.rows.every((r) => r.dRef === 0 && r.dRefPct === 0) && zero.lines.every((l) => /^(PASS|OVER|INFO) /.test(l) && (!/^PASS /.test(l) || /vsP3\.7=\+0\.00% \(\+0 ticks, \+0\.000 pts of Leap\)$/.test(l))), 'control: an equal reference reads +0 ticks on every row');
    const slower = JSON.parse(JSON.stringify(ln));
    slower['int-for'].run += 1000;
    const res = C.compare({ leap: leapRecs, ln: slower, programs, budgets, column: 'P2-P4', ref });
    const row = res.rows.find((r) => r.id === 'int-for.run');
    need(row.dRef === 1000 && row.dRefPct > 0 && row.dRefPts > 0, `planted +1000 ticks reads ${row.dRef}`);
    need(res.rows.filter((r) => r.id !== 'int-for.run' && !r.id.startsWith('compile')).every((r) => r.dRef === 0), 'the other rows still read 0');
    need(res.ok === zero.ok && res.passed === zero.passed, 'information only: the verdict and the pass count do not change with the reference');
    const none = C.compare({ leap: leapRecs, ln, programs, budgets, column: 'P2-P4' });
    need(none.rows.every((r) => r.dRef === undefined) && none.lines.every((l) => !/vsP3\.7/.test(l)), 'with no reference file there is no column and the lines are as before');
    return `+1000 ticks on int-for.run: ${row.dRef} ticks, ${row.dRefPct.toFixed(5)}%, ${row.dRefPts.toFixed(5)} pts`;
  });
  t('speed-vs-p44 (P4.4-2 review M2): the per-part share stops a part - an equal reference reads vsP4.4=PASS; a reference with one row lowered past the share (planted) reads OVER in the row, the CHECK line and the verdict', () => {
    const ln = synth('ln', programs), records = Object.fromEntries(Object.entries(ln).map(([id, r]) => [id, { compile: r.compile, run: r.run }]));
    const res = C.compare({ leap: leapRecs, ln, programs, budgets, column: 'P2-P4', info: true });
    const eq = C.vsRef44(res, records, 0.1);
    need(!eq.over && eq.compared === res.rows.length && C.checkLine44(res.check('P4.4b'), eq).endsWith(`vsP4.4=PASS rows=${res.rows.length}`), `control: an equal reference must PASS (${eq.compared} rows)`);
    const low = JSON.parse(JSON.stringify(records));
    low['int-for'].run -= Math.ceil(leapRecs['int-for'].run * 0.002);   // 0.2 point, past the 0.1 share
    const v = C.vsRef44(res, low, 0.1);
    need(v.over && v.lines.filter((l) => l.includes('OVER the share 0.1')).length === 1 && v.lines.some((l) => l.startsWith('INFO vsP4.4 int-for.run') && l.includes('OVER')), 'the planted row is OVER, alone');
    need(C.checkLine44(res.check('P4.4b'), v).includes('vsP4.4=OVER'), 'the CHECK line says OVER');
    need(!C.vsRef44(res, low, 0.3).over, 'control: inside a larger share it passes');
    need(budgets.infoParts['P4.4b'] === 'P2-P4', 'P4.4b has a column in budgets.json');
    return C.checkLine44(res.check('P4.4b'), v);
  });
  t('speed-refs (owner 2026-12-13): each part is judged against the one closed before it (close order, not number order); P4.4b against P4.4; parts up to P4.4 are not judged; P4.6 has share 0', () => {
    const chain = ['P3.7', 'P4.4', 'P4.5', 'P4.6', 'P5.1'];
    for (const [part, want] of [['P4.4b', 'P4.4'], ['P4.5', 'P4.4'], ['P4.6', 'P4.5'], ['P5.1', 'P4.6'], ['P4.7a', 'P5.1'], ['P3.7', null]]) need(C.prevRefPart(chain, part) === want, `${part}: previous ${C.prevRefPart(chain, part)}, want ${want}`);
    need(['P4.4b', 'P4.5', 'P4.6', 'P4.7a', 'P5.2'].every(C.judgedByRef) && !['P1.2', 'P3.7', 'P4.1', 'P4.4'].some(C.judgedByRef), 'which parts are judged by a reference');
    need(C.PART_SHARE['P4.6'] === 0 && C.PART_SHARE['P5.2'] === undefined && C.SHARE_CAP === 2.0, 'shares and cap');
    return 'ok';
  });
  t('speed-share-per-row (P5.3): a share may be per program or class: the same points pass for a row with a larger share and stop one with the smaller', () => {
    const base = synth('ln', programs), records = Object.fromEntries(Object.entries(base).map(([id, r]) => [id, { compile: r.compile, run: r.run }]));
    const res = C.compare({ leap: leapRecs, ln: base, programs, budgets, column: 'P2-P4', info: true });
    const arr = res.rows.find((r) => r.cls === 'arrays' && r.id !== 'compile-sum'), other = res.rows.find((r) => r.id === 'int-for.run');
    need(arr && other, 'an arrays row and int-for.run');
    const share = C.PART_SHARE['P5.3'];
    need(C.shareOfRow(share, arr) === 8 && C.shareOfRow(share, { id: 'proc-fib.run', cls: 'proc' }) === 3 && C.shareOfRow(share, other) === 0.1 && C.shareOfRow(share, { id: 'compile-long.compile', cls: 'compile' }) === 5 && C.shareOfRow(0.5, arr) === 0.5, 'the shares of P5.3');
    { const sh = C.PART_SHARE['P5.4'], str = { id: 'str-concat.run', cls: 'strings' }, as = { id: 'arr-str.run', cls: 'arr-str' };
      need(C.shareOfRow(sh, str) === 6 && C.shareOfRow(sh, as) === 6 && C.shareOfRow(sh, other) === 0.1 && C.shareOfRow(sh, { id: 'compile-long.compile', cls: 'compile' }) === 5, 'the shares of P5.4'); }
    { const sh = C.PART_SHARE['P5.5'];   // P5.5: float 0.5, compile 5, every other run row 0.1
      need(C.shareOfRow(sh, { id: 'float-arith.run', cls: 'float' }) === 0.5 && C.shareOfRow(sh, { id: 'float-step.run', cls: 'float' }) === 0.5 && C.shareOfRow(sh, other) === 0.1 && C.shareOfRow(sh, { id: 'str-concat.run', cls: 'strings' }) === 0.1 && C.shareOfRow(sh, { id: 'compile-long.compile', cls: 'compile' }) === 5, 'the shares of P5.5'); }
    const lowered = (row, frac) => { const low = JSON.parse(JSON.stringify(records)), id = row.id.split('.')[0]; low[id].run -= Math.ceil(leapRecs[id].run * frac); return C.vsRef44(res, low, share); };
    need(!lowered(arr, 0.05).over, '5 points on an arrays row are inside its 8');
    need(lowered(arr, 0.09).over, '9 points on an arrays row are over');
    need(lowered(other, 0.002).over, '0.2 point on int-for.run is over its 0.1');
    return 'ok';
  });
  t('speed-share-p6 (Q1): the P6 shares: a program-id share (proc-fib at P6.3), a compile share (P6.2) and a * share (P6.1) each pass one row and stop another; a share inside its row can still fail the 2.0 cap against P3.7', () => {
    const base = synth('ln', programs), records = Object.fromEntries(Object.entries(base).map(([id, r]) => [id, { compile: r.compile, run: r.run }]));
    const res = C.compare({ leap: leapRecs, ln: base, programs, budgets, column: 'P2-P4', info: true });
    const row = (id) => res.rows.find((r) => r.id === id);
    const over = (id, pts, share) => { const r = row(id), low = JSON.parse(JSON.stringify(records)), k = id.split('.')[0], ph = id.endsWith('.compile') ? 'compile' : 'run'; low[k][ph] -= Math.ceil(r.leap * pts / 100); return C.vsRef44(res, low, share).over; };
    need(C.PART_SHARE['P6.0'] === 0 && C.PART_SHARE['P6.7'] === 0 && C.PART_SHARE['P5.2'] === undefined, 'P6.0 and P6.7 are 0; P5.2 stays unset');
    // (a) a program-id share: proc-fib at P6.3 is 0.75 (Opus P6.3 plan review 2026-12-16), proc-call 1, another loops row is 2
    const sh63 = C.PART_SHARE['P6.3'];
    need(C.shareOfRow(sh63, { id: 'proc-fib.run', cls: 'loops' }) === 0.75 && C.shareOfRow(sh63, { id: 'proc-call.run', cls: 'loops' }) === 1 && C.shareOfRow(sh63, { id: 'int-for.run', cls: 'loops' }) === 2 && C.shareOfRow(sh63, { id: 'str-concat.run', cls: 'strings' }) === 0.5, 'the shares of P6.3');
    need(!over('proc-fib.run', 0.6, sh63), 'proc-fib 0.6 point is inside 0.75');
    need(over('proc-fib.run', 1.0, sh63), 'proc-fib 1.0 point is over 0.75');
    need(!over('proc-call.run', 0.9, sh63) && over('proc-call.run', 1.2, sh63), 'proc-call 0.9 is inside 1, 1.2 is over');
    const sh64 = C.PART_SHARE['P6.4'];
    need(C.shareOfRow(sh64, { id: 'proc-call.run', cls: 'loops' }) === 0.5 && C.shareOfRow(sh64, { id: 'proc-fib.run', cls: 'loops' }) === 0.5 && C.shareOfRow(sh64, { id: 'compile-long.compile', cls: 'compile' }) === 0 && C.shareOfRow(sh64, { id: 'int-for.run', cls: 'loops' }) === 0.1, 'the shares of P6.4');
    need(!over('proc-fib.run', 0.4, sh64) && over('proc-fib.run', 0.6, sh64), 'P6.4 (D-N7): proc-fib 0.4 point is inside 0.5, 0.6 is over');
    // (b) a compile share: P6.2 is 0.35
    const sh62 = C.PART_SHARE['P6.2'];
    need(C.shareOfRow(sh62, { id: 'compile-long.compile', cls: 'compile' }) === 0.35 && C.shareOfRow(sh62, { id: 'compile-sum', cls: 'compile' }) === 0.35, 'the compile share of P6.2');
    need(!over('compile-long.compile', 0.3, sh62), 'compile-long 0.3 point is inside 0.35');
    need(over('compile-long.compile', 0.4, sh62), 'compile-long 0.4 point is over 0.35');
    // (c) a * share: P6.1 is 0.1 for the run rows and 0.25 for compile
    const sh61 = C.PART_SHARE['P6.1'];
    need(C.shareOfRow(sh61, { id: 'int-for.run', cls: 'loops' }) === 0.1 && C.shareOfRow(sh61, { id: 'compile-long.compile', cls: 'compile' }) === 0.25, 'the shares of P6.1');
    need(!over('int-for.run', 0.05, sh61), 'int-for 0.05 point is inside 0.1');
    need(over('int-for.run', 0.15, sh61), 'int-for 0.15 point is over 0.1');
    // (c2) P6.2b has an entry (provisional, set by its plan review): compile 0.5, every other row 0.1; no P6 part is left without one
    const sh62b = C.PART_SHARE['P6.2b'];
    need(C.shareOfRow(sh62b, { id: 'compile-long.compile', cls: 'compile' }) === 0.5 && C.shareOfRow(sh62b, { id: 'int-for.run', cls: 'loops' }) === 0.1, 'the shares of P6.2b');
    need(!over('compile-long.compile', 0.4, sh62b) && over('compile-long.compile', 0.6, sh62b), 'P6.2b compile 0.4 point is inside 0.5, 0.6 is over');
    // (c3) F-5 (Fable ruling 2026-12-16): the compile share of P6.5 is 0.40; P6.2 stays 0.35. P6.3's 0.40 became 0.50 by F-5 (2) at its close (measured 0.469, rounded up to the next 0.05; P6.3_makeref_ruling.md)
    need(C.shareOfRow(C.PART_SHARE['P6.3'], { id: 'compile-long.compile', cls: 'compile' }) === 0.5 && C.shareOfRow(C.PART_SHARE['P6.3'], { id: 'compile-sum', cls: 'compile' }) === 0.5 && C.shareOfRow(C.PART_SHARE['P6.5'], { id: 'compile-sum.compile', cls: 'compile' }) === 0.4 && C.shareOfRow(C.PART_SHARE['P6.2'], { id: 'compile-long.compile', cls: 'compile' }) === 0.35, 'compile shares: P6.3 0.50, P6.5 0.40, P6.2 0.35');
    need(!over('compile-long.compile', 0.47, C.PART_SHARE['P6.3']) && over('compile-long.compile', 0.55, C.PART_SHARE['P6.3']), 'P6.3 compile 0.47 is inside 0.50 and 0.55 is over (the F-5 share stops a larger overrun)');
    need(C.shareOfRow(C.PART_SHARE['P6.4'], { id: 'compile-sum', cls: 'compile' }) === 0 && over('compile-long.compile', 0.05, C.PART_SHARE['P6.4']), 'P6.4 compile share stays 0: 0.05 point over ref-p63 is over (no carried allowance)');
    need(C.shareOfRow(C.PART_SHARE['P6.5'], { id: 'int-for.run', cls: 'loops' }) === 0 && C.shareOfRow(C.PART_SHARE['P6.3'], { id: 'proc-fib.run', cls: 'loops' }) === 0.75 && !over('compile-long.compile', 0.4, C.PART_SHARE['P6.5']) && over('compile-long.compile', 0.45, C.PART_SHARE['P6.5']), 'P6.5 run share 0, P6.3 proc-fib 0.75, P6.5 compile 0.4 is inside and 0.45 is over');
    need(['P6.0', 'P6.1', 'P6.2', 'P6.2b', 'P6.3', 'P6.4', 'P6.5', 'P6.6', 'P6.7'].every((p) => C.PART_SHARE[p] !== undefined), 'every P6 part has a PART_SHARE entry');
    // (d) the cap: a share that passes while the row is over 2.0 points against P3.7 still stops the part
    const id = 'int-for', r0 = row('int-for.run');   // ln is 2.1 points slower than the P3.7 reference (records) and unchanged against the previous part (prev)
    const slow = JSON.parse(JSON.stringify(base)); slow[id].run += Math.ceil(r0.leap * 0.021);
    const res2 = C.compare({ leap: leapRecs, ln: slow, programs, budgets, column: 'P2-P4', ref: { records } });
    const prev = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(slow).map(([k, v]) => [k, { compile: v.compile, run: v.run }]))));
    const v = C.vsRef44(res2, prev, sh61);
    need(v.over && v.lines.some((l) => l.includes('int-for.run') && l.includes('OVER the 2.0 cap vs P3.7') && !l.includes('OVER the share')), 'the share passes (no change vs the previous part) but the 2.0 cap against P3.7 is over');
    return 'ok';
  });
  t('speed-cap-compile-p56 (owner Q4, 2026-12-15): in the P5-P6 column a compile row may be 5.0 points over ref-p37 and a run row 2.0; at 5.1 a compile row is over; the P2-P4 column keeps 2.0 for compile rows', () => {
    const base = synth('ln', programs), records = Object.fromEntries(Object.entries(base).map(([id, r]) => [id, { compile: r.compile, run: r.run }]));
    const cap = (id, phase, pts, column) => {
      const r0 = C.compare({ leap: leapRecs, ln: base, programs, budgets, column, info: true }).rows.find((r) => r.id === `${id}.${phase}`);
      const slow = JSON.parse(JSON.stringify(base)); slow[id][phase] += Math.ceil(r0.leap * pts / 100);
      const res = C.compare({ leap: leapRecs, ln: slow, programs, budgets, column, info: true, ref: { records } });
      const prev = Object.fromEntries(Object.entries(slow).map(([k, v]) => [k, { compile: v.compile, run: v.run }]));
      const v = C.vsRef44(res, prev, 100);   // a share that cannot be over: only the cap can stop it
      return { over: v.over, lines: v.lines.filter((l) => l.includes('cap')) };
    };
    need(C.COMPILE_CAP_P56 === 5.0 && C.SHARE_CAP === 2.0, 'the caps');
    need(!cap('compile-long', 'compile', 4.9, 'P5-P6').over, 'compile-long 4.9 points over ref-p37 passes in P5-P6');
    const o = cap('compile-long', 'compile', 5.1, 'P5-P6');
    need(o.over && o.lines.some((l) => l.includes('OVER the 5.0 cap vs P3.7')), 'compile-long 5.1 points is over the 5.0 cap');
    need(cap('int-for', 'run', 2.1, 'P5-P6').over && !cap('int-for', 'run', 1.9, 'P5-P6').over, 'a run row keeps 2.0 in P5-P6');
    need(cap('compile-long', 'compile', 2.1, 'P2-P4').over, 'the P2-P4 column keeps 2.0 for a compile row');
    return 'ok';
  });
  t('speed-share-and-cap: +1 tick on one row is over a share of 0; more than 2.0 points over P3.7 fails although the row is inside its share (both: CHECK OVER, exit 1); control: equal data passes; a part with no share is information only', () => {
    const base = synth('ln', programs), records = Object.fromEntries(Object.entries(base).map(([id, r]) => [id, { compile: r.compile, run: r.run }]));
    const judge = (ln, prev, p37, share) => { const res = C.compare({ leap: leapRecs, ln, programs, budgets, column: 'P2-P4', ref: { records: p37 } }); const v = C.vsRef44(res, prev, share, 'P4.5'); return { res, v, line: C.checkLine44(res.check('P4.6'), v), exit: C.exitPart(v, res.ok, false) }; };
    const eq = judge(base, records, records, 0);
    need(!eq.v.over && eq.exit === 0 && eq.line.endsWith(`vsP4.5=PASS rows=${eq.res.rows.length}`), `control: ${eq.line}, exit ${eq.exit}`);
    const plus = JSON.parse(JSON.stringify(base)); plus['int-for'].run += 1;
    const s = judge(plus, records, records, 0);
    need(s.res.ok && s.v.over && s.exit === 1 && s.line.includes('vsP4.5=OVER') && s.v.lines.filter((l) => l.includes('OVER the share 0')).length === 1 && !s.v.lines.some((l) => l.includes('cap')), `over the share only: ${s.line}, exit ${s.exit}`);
    const low37 = JSON.parse(JSON.stringify(records)); low37['int-for'].run -= Math.ceil(leapRecs['int-for'].run * 0.021);   // 2.1 points under today's ticks: over the cap, while the previous reference is equal
    const c = judge(base, records, low37, 0.1);
    need(c.res.ok && c.v.over && c.exit === 1 && c.line.includes('vsP4.5=OVER') && c.v.lines.filter((l) => l.includes('OVER the 2.0 cap')).length === 1 && !c.v.lines.some((l) => l.includes('OVER the share')), `over the cap only: ${c.line}, exit ${c.exit}`);
    const none = judge(plus, records, low37, undefined);
    need(!none.v.over && none.exit === 0 && none.line.includes('vsP4.5=INFO'), `no share: ${none.line}`);
    return `${s.line} | ${c.line}`;
  });
  t('speed-exact-match: the real bench.mjs findExact (and core tokenMatch) - 2005 is not found in a row 20050 (or 12005, or 2005.0000); control: a substring match would find it', () => {
    const good = [['2005', '2005'], ['n = 2005', '2005'], ['  2005  ', '2005'], ['LINE 200', 'LINE 200'], ['2005.0000', '2005.0000']];
    const bad = [['20050', '2005'], ['12005', '2005'], ['2005.0000', '2005'], ['LINE 2000', 'LINE 200'], ['item80', 'item8']];
    for (const [row, text] of good) need(findExact([row], text) && C.tokenMatch(row, text), `${JSON.stringify(row)} must contain ${text}`);
    for (const [row, text] of bad) need(!findExact([row], text) && !C.tokenMatch(row, text), `${JSON.stringify(row)} must NOT contain ${text}`);
    need(findExact(['', 'x', '  n = 2005'], '2005') && !findExact(['', 'x', '20050'], '2005'), 'findExact searches every row');
    need(bad.every(([row, text]) => row.includes(text)), 'control: the substring reading finds every bad row');
    return `${good.length} good, ${bad.length} bad`;
  });
  t('speed-doc: docs/SPEED.md blocks are rewritten without duplicates, parts stay in order, a second write is byte-identical', () => {
    const doc = C.readDoc();
    need(doc.includes('<!-- T5:leap:begin -->'), 'skeleton has markers');
    const d1 = C.setPart(C.setPart(doc, 'P2.6', 'x'), 'P1.2', 'y'), d2 = C.setPart(d1, 'P1.2', 'y');
    need(d1 === d2, 'second write identical');
    need(d1.indexOf('T5:part:P1.2:begin') < d1.indexOf('T5:part:P2.6:begin'), 'P1.2 before P2.6');
    const d3 = C.setPart(d1, 'P1.2', 'z');
    need(d3.includes('\nz\n') && !d3.includes('\ny\n') && d3.includes('\nx\n'), 'replace one block, keep the other');
    return 'ok';
  });

  // P3.7: information programs (class info, oracle:false): recorded, never compared, and a wiring fault is a Stop
  const infoProgs = programs.filter((p) => p.oracle === false);
  t('speed-info: information programs are never compared (a huge LN record gives no OVER and no row); control: the same inflation of a budget program is OVER; they sort after the budget classes', () => {
    need(infoProgs.length >= 1 && infoProgs.every((p) => p.class === 'info'), 'there are information programs of class info');
    const ln = synth('ln', programs);
    for (const p of infoProgs) ln[p.id] = { ...ln[p.id], compile: 9e12, run: 9e12 };
    const res = C.compare({ leap: leapRecs, ln, programs, budgets, column: 'P2-P4' });
    need(res.ok && res.rows.length === 13 && !res.lines.some((l) => infoProgs.some((p) => l.includes(p.id))), `information programs leaked into the compare: ${res.rows.length} rows`);
    const bad = synth('ln', programs); bad['int-for'] = scale(bad['int-for'], 'run', 1.05);
    need(!C.compare({ leap: leapRecs, ln: bad, programs, budgets, column: 'P2-P4' }).ok, 'control: +5% on int-for is OVER');
    need(programs.slice(-infoProgs.length).every((p) => p.class === 'info'), 'information programs sort last');
    return `${infoProgs.length} information programs, 13 rows`;
  });
  t('speed-gfx: gfxValidate stops for a mis-wired watch at SPEED 8 (no far call), a SPEED 1 tick change, a non-deterministic SPEED 8 run and a FRAMES gap; control: good data passes; a ceiling overrun is a flag, not a Stop', () => {
    const r = (o = {}) => ({ compile: 100_000, run: 469_504 * 10, framesSysvar: 10, far: 50, remaps: 100, ...o });
    const good = () => ({ s1: r(), s8: r({ far: 1500, remaps: 3000 }), s8again: r({ far: 1500, remaps: 3000 }) });
    const unit = { compile: 100_000, run: 469_504 * 10 };
    C.gfxValidate('gfx-x', good(), unit);   // control
    stops(() => C.gfxValidate('gfx-x', { ...good(), s8: r({ far: 0 }), s8again: r({ far: 0 }) }, unit), /no far call counted at SPEED 8/, 'zero far calls at SPEED 8');
    stops(() => C.gfxValidate('gfx-x', { ...good(), s1: r({ far: 0 }) }, unit), /no far call counted at SPEED 1/, 'zero far calls at SPEED 1');
    stops(() => C.gfxValidate('gfx-x', { ...good(), s1: r({ run: 469_504 * 10 + 1 }) }, unit), /differ from the unit record/, 'SPEED 1 ticks differ from the unit');
    stops(() => C.gfxValidate('gfx-x', { ...good(), s8again: r({ far: 1501 }) }, unit), /two fresh SPEED 8 machines differ/, 'SPEED 8 not deterministic');
    stops(() => C.gfxValidate('gfx-x', { ...good(), s1: r({ framesSysvar: 13 }) }, unit), /FRAMES delta/, 'FRAMES gap');
    stops(() => C.gfxValidate('gfx-x', good(), null), /no unit record/, 'no unit record');
    const f = C.gfxFigures(good());
    need(f.s8.over && !f.s1.over && Math.abs(f.s8.farPerFrame - 150) < 1e-9, `figures: S8 far/frame ${f.s8.farPerFrame}, over ${f.s8.over}`);
    const lines = C.gfxLines({ programs: { 'gfx-x': good() } });
    need(lines.length === 1 && /^INFO gfx-x /.test(lines[0]) && /above-ceiling-at-SPEED-8/.test(lines[0]) && !/above-ceiling-at-SPEED-1/.test(lines[0]) && !/^(PASS|OVER)/.test(lines[0]), `gfx line: ${lines[0]}`);
    need(C.exitFor(true, false, false) === 0 && C.gfxLines(null)[0].startsWith('INFO gfx n/a'), 'an INFO line has no pass or fail and no exit effect');
    return 'six Stops + control + flag';
  });
  t('speed-control: checkControl stops for each mis-wired counter reading (far call 0 or 2, remaps 1, near call 1 far or 1 remap); control: 1/2 and 0/0 pass', () => {
    const ok = [{ far: 1, remaps: 2 }, { far: 0, remaps: 0 }];
    C.checkControl(...ok, 'selftest control');   // control
    stops(() => C.checkControl({ far: 0, remaps: 2 }, ok[1], 'x'), /mis-wired/, 'stub far call counted 0');
    stops(() => C.checkControl({ far: 2, remaps: 2 }, ok[1], 'x'), /mis-wired/, 'stub far call counted 2');
    stops(() => C.checkControl({ far: 1, remaps: 1 }, ok[1], 'x'), /mis-wired/, 'far call remaps 1');
    stops(() => C.checkControl(ok[0], { far: 1, remaps: 0 }, 'x'), /mis-wired/, 'near call counted as far');
    stops(() => C.checkControl(ok[0], { far: 0, remaps: 1 }, 'x'), /mis-wired/, 'near call remapped');
    return 'five Stops + control';
  });
  t('speed-doc: the gfx block is in the skeleton, is rewritten without duplicates and a second write is byte-identical', () => {
    const doc = C.readDoc();
    need(doc.includes('<!-- T5:gfx:begin -->') && doc.includes('<!-- T5:gfx:end -->'), 'the doc has the gfx markers');
    const g = { host: 'h', build: 'b', programs: { 'gfx-x': { s1: { compile: 1, run: 469504 * 10, framesSysvar: 10, far: 50, remaps: 100 }, s8: { compile: 1, run: 469504 * 5, framesSysvar: 5, far: 500, remaps: 1000 } } } };
    const d1 = C.setBlock(doc, 'gfx', C.gfxBlock(g)), d2 = C.setBlock(d1, 'gfx', C.gfxBlock(g));
    need(d1 === d2 && d1.split('gfx-x').length === 2, 'identical on a second write, one row');
    return 'ok';
  });

  // 6. speed-lock-guard
  const writeScratch = (recs = leapRecs, progs = programs, lockOpts = {}) => {
    rmSync(abs(SCRATCH + '/speed'), { recursive: true, force: true });
    rmSync(abs(C.lockFile()), { force: true });
    C.writeLeap(recs);
    const lock = C.makeLock({ records: recs, programs: progs, reason: 'selftest', date: '2000-01-01' });
    C.writeJson(C.lockFile(), { ...lock, ...lockOpts });
  };
  t('speed-lock-guard: the guard stops for each fault; control: unmutated data passes', () => {
    writeScratch();
    const { leap } = C.loadLocked(programs);   // control
    need(Object.keys(leap.records).length === programs.filter((p) => p.oracle !== false).length + 1, 'control: unmutated lock and leap.json pass');
    // 1. one tick in leap.json
    const mutated = JSON.parse(JSON.stringify(leapRecs)); mutated['int-for'].run += 1;
    C.writeLeap(mutated);
    stops(() => C.loadLocked(programs), /does not match the lock/, 'a tick changed in leap.json');
    // 2. leap.json deleted while the lock exists
    rmSync(abs(C.leapFile()));
    stops(() => C.loadLocked(programs), /leap\.json is missing/, 'leap.json deleted');
    // 3. no lock
    writeScratch(); rmSync(abs(C.lockFile()));
    stops(() => C.loadLocked(programs), /run node tests\/speed\.mjs --baseline first/, 'no lock');
    // 4. a program edited (its program_sha differs)
    writeScratch();
    const edited = programs.map((p) => (p.id === 'int-for' ? { ...p, sha: sha256(JSON.stringify({ ...p, lines: [...p.lines, 'REM edited'] })) } : p));
    stops(() => C.loadLocked(edited), /program int-for changed since the lock/, 'a program edited');
    // 5. PINS content_sha not the current one
    writeScratch(leapRecs, programs, { pins: { ...C.pinsNow(), content_sha: 'f'.repeat(64) } });
    stops(() => C.loadLocked(programs), /core re-pin or Node change/, 'pins differ');
    // 6. a benchmark with a program file but no lock entry
    const lockOnly = Object.fromEntries(Object.entries(leapRecs).filter(([id]) => id !== 'str-slice'));
    writeScratch(lockOnly);
    stops(() => C.loadLocked(programs), /str-slice has no locked Leap record/, 'new benchmark without a lock entry');
    // 7. a fresh Leap unit whose numbers differ from the locked record
    writeScratch();
    const { leap: lk } = C.loadLocked(programs);
    C.checkFreshLeap(lk, { 'int-for': { ...leapRecs['int-for'] } });   // control: equal passes
    stops(() => C.checkFreshLeap(lk, { 'int-for': { ...leapRecs['int-for'], run: leapRecs['int-for'].run + 1 } }), /reran and run is/, 'a fresh Leap result differs');
    stops(() => C.checkFreshLeap(lk, { boot: { ...leapRecs.boot, ticks: leapRecs.boot.ticks + 1 } }), /Leap unit boot reran and ticks is/, 'a fresh Leap boot result differs');
    return '7 faults + control';
  });
  const speedCli = (args) => {
    try {
      const out = execFileSync('node', ['tests/speed.mjs', ...args], { cwd: LN, env: { ...process.env }, stdio: 'pipe' }).toString();
      return { code: 0, out, summary: existsSync(abs(C.summaryFile())) ? readFileSync(abs(C.summaryFile()), 'utf8') : '' };
    } catch (e) { return { code: e.status, out: String(e.stdout) + String(e.stderr), summary: existsSync(abs(C.summaryFile())) ? readFileSync(abs(C.summaryFile()), 'utf8') : '' }; }
  };
  t('speed-lock-guard (CLI): --baseline with a lock present refuses (exit 2)', () => {
    writeScratch();
    const r = speedCli(['--baseline']);
    need(r.code === 2 && /STOP .*exists/.test(r.summary), `exit ${r.code}, summary: ${r.summary.split('\n')[0]}`);
    return r.summary.split('\n')[0];
  });
  t('speed-lock-guard (CLI): --add-benchmark writes only the new record and lock entry; adding it again stops', () => {
    const lockOnly = Object.fromEntries(Object.entries(leapRecs).filter(([id]) => id !== 'str-slice'));
    writeScratch(lockOnly);
    const lock0 = C.readJson(C.lockFile()), leap0 = C.readJson(C.leapFile());
    const r = speedCli(['--add-benchmark', 'str-slice', '--reason', 'selftest']);
    need(r.code === 0 && /ADDED str-slice/.test(r.summary), `exit ${r.code}: ${r.summary.split('\n')[0]} ${r.out.split('\n').slice(-3).join(' | ')}`);
    const lock1 = C.readJson(C.lockFile()), leap1 = C.readJson(C.leapFile());
    for (const id of Object.keys(lock0.benchmarks)) need(JSON.stringify(lock1.benchmarks[id]) === JSON.stringify(lock0.benchmarks[id]) && JSON.stringify(leap1.records[id]) === JSON.stringify(leap0.records[id]), `entry ${id} changed`);
    need(Object.keys(lock1.benchmarks).length === Object.keys(lock0.benchmarks).length + 1 && lock1.benchmarks['str-slice'] && leap1.records['str-slice']?.run > 0, 'only str-slice was added');
    const realRec = existsSync(abs('out/speed/leap.json')) ? C.readJson('out/speed/leap.json').records['str-slice'] : null;
    if (realRec) need(JSON.stringify(leap1.records['str-slice']) === JSON.stringify(realRec), 'the new record equals the real baseline record (deterministic)');
    const again = speedCli(['--add-benchmark', 'str-slice', '--reason', 'selftest']);
    need(again.code === 2 && /already locked/.test(again.summary), 'adding it again is a stop');
    return 'ok';
  });

  t('speed-make-ref (CLI): a run over its share makes no reference (exit 2); a run within it is recorded and added to refs.json; a run of another part is refused', () => {
    writeScratch();
    const dir = `${SCRATCH}/refs`, build = sha256(readFileSync(abs('out/build/leapnext-0.rom'))).slice(0, 12);
    const ln = synth('ln', programs);   // equal to the scratch Leap records, so within every limit
    const flatRef = { records: Object.fromEntries(Object.entries(ln).map(([id, r]) => [id, { compile: r.compile, run: r.run }])) };
    mkdirSync(abs(dir), { recursive: true }); mkdirSync(abs(`${SCRATCH}/speed`), { recursive: true });
    C.writeJson(`${dir}/refs.json`, ['P3.7', 'P4.5']); C.writeJson(`${dir}/ref-p37.json`, flatRef); C.writeJson(`${dir}/ref-p45.json`, flatRef);
    process.env.LN_SPEED_REFDIR = dir; process.env.LN_SPEED_REF = `${dir}/ref-p37.json`;
    try {
      const run = (slow) => { const r = JSON.parse(JSON.stringify(ln)); r['int-for'].run += slow; C.writeJson(C.lnFile(), { build, part: 'P4.6', column: 'P2-P4', records: r }); };
      run(1);
      const over = speedCli(['--make-ref', 'P4.6']);
      need(over.code === 2 && /over the share or the cap/.test(over.summary) && !existsSync(abs(`${dir}/ref-p46.json`)), `over: exit ${over.code}: ${over.summary.split('\n')[0]}`);
      run(0);
      const other = speedCli(['--make-ref', 'P4.7']);
      need(other.code === 2 && /not P4\.7/.test(other.summary), `other part: exit ${other.code}: ${other.summary.split('\n')[0]}`);
      const good = speedCli(['--make-ref', 'P4.6']);
      need(good.code === 0 && C.readJson(`${dir}/ref-p46.json`).build === build && C.readJson(`${dir}/refs.json`).join() === 'P3.7,P4.5,P4.6', `good: exit ${good.code}: ${good.summary.split('\n')[0]}`);
      return over.summary.split('\n')[0];
    } finally { delete process.env.LN_SPEED_REFDIR; delete process.env.LN_SPEED_REF; }
  });

  // 4. machine checks: start phase and interrupts
  const M = await import('../../tools/machine.mjs'), B = await import('./bench.mjs');
  const S1 = M.syms(abs('vendor/leap/build/exrom.sym')), S = (n) => S1.get(n);
  const leapMachine = () => M.plainMachine({ home: M.ROMS.leap.home, ex: M.ROMS.leap.ex });
  const spread = (id, offsets, align) => {
    const prog = programs.find((p) => p.id === id);
    const v = offsets.map((extra) => { const r = B.measure(leapMachine(), S, prog, { align, extra }); need(r.ok, `${id}: ${r.why}`); return r.compile + r.run; });
    return (Math.max(...v) - Math.min(...v)) / Math.min(...v) * 100;
  };
  const wide = Array.from({ length: 12 }, (_, i) => Math.round(i * 333333 / 11));   // 0 to 333,333 instructions
  const oneFrame = Array.from({ length: 16 }, (_, i) => i * 400);                      // 0 to 6,000: a frame is about 6,070 instructions in the key wait
  const spreads = {};
  await ta('speed-phase-spread: aligned spread over 12 start offsets <= 0.01% on int-for and str-concat; control: unaligned over offsets spanning a frame exceeds 0.01% on at least one', () => {
    for (const id of ['int-for', 'str-concat']) spreads[id] = { aligned: spread(id, wide, true), unaligned: spread(id, oneFrame, false) };
    for (const id of Object.keys(spreads)) need(spreads[id].aligned <= 0.01, `${id}: aligned spread ${spreads[id].aligned.toFixed(5)}% is above 0.01%`);
    need(Object.values(spreads).some((s) => s.unaligned > 0.01), `control failed: unaligned spread was ${Object.entries(spreads).map(([k, s]) => `${k} ${s.unaligned.toFixed(5)}%`).join(', ')}, never above 0.01%`);
    return Object.entries(spreads).map(([k, s]) => `${k}: aligned ${s.aligned.toFixed(5)}%, unaligned ${s.unaligned.toFixed(5)}%`).join('; ');
  });
  await ta('speed-interrupts-on: a start inside the interrupt routine leaves interrupts off (planted fault) and the FRAMES cross-check sees it; measure() does not', () => {
    const prog = programs.find((p) => p.id === 'print-scroll');
    const good = B.measure(leapMachine(), S, prog);
    need(good.ok && Math.abs(good.framesSysvar - (good.compile + good.run) / C.TICKS_PER_FRAME) <= 1.5, `measure: FRAMES ${good.framesSysvar} vs ticks ${((good.compile + good.run) / C.TICKS_PER_FRAME).toFixed(2)}`);
    // planted fault: start the program the moment FRAMES changes (inside the interrupt routine, IFF1 = 0)
    const m = leapMachine(), st = m.cpu.state;
    B.bootTo(m, S);
    const FR = S('FRAMES'), f0 = M.w16(m, FR);
    while (M.w16(m, FR) === f0) m.stepInstruction();
    need(st.iff1 === 0, 'the planted start is inside the interrupt routine (IFF1 = 0)');
    B.putStore(m, S, prog.lines);
    M.callRoutine(m, S('V2_RUN_STORED'), { retTo: S('V2_COMMAND_LOOP.loop') });
    const t0 = M.ticks(m), fr0 = M.w16(m, FR);
    M.runUntil(m, [S('V2_COMPILE_RUN.compiled')], { maxInstr: 200_000_000, home: true });
    M.runUntil(m, [S('V2_SHOW_MESSAGE'), S('V2_COMMAND_LOOP.loop'), S('IO_READ_KEY')], { maxInstr: 200_000_000, home: true });
    const bad = (M.ticks(m) - t0) / C.TICKS_PER_FRAME, badFrames = (M.w16(m, FR) - fr0) & 0xFFFF;
    need(Math.abs(badFrames - bad) > 1.5, `control: the planted fault was not seen (FRAMES ${badFrames} vs ticks ${bad.toFixed(2)})`);
    return `measure: FRAMES ${good.framesSysvar} vs ${((good.compile + good.run) / C.TICKS_PER_FRAME).toFixed(2)} frames; planted fault: FRAMES ${badFrames} vs ${bad.toFixed(2)}`;
  });

  // the redirect worked: the real artifacts are untouched
  t('speed-redirect: out/speed/leap.json, ln.json, speed.lock.json and docs/SPEED.md are unchanged by this self-test', () => {
    const after = REAL.map(fileSha);
    need(JSON.stringify(before) === JSON.stringify(after), `changed: ${REAL.filter((_, i) => before[i] !== after[i]).join(', ')}`);
    return 'unchanged';
  });
  rmSync(abs(SCRATCH), { recursive: true, force: true });

  let fails = 0;
  for (const r of results) { if (!r.ok) fails++; console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.detail ? ' :: ' + r.detail : ''}`); }
  console.log(`selftest: ${results.length - fails} PASS, ${fails} FAIL`);
  return fails === 0;
}
