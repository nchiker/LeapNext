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
const synth = (side, programs) => Object.fromEntries([...programs.map((p) => p.id), 'boot'].map((id, i) => [id, rec(side, id, i)]));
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
    need(Object.keys(leap.records).length === programs.length + 1, 'control: unmutated lock and leap.json pass');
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
    M.runUntil(m, [S('V2_COMPILE_RUN.compiled')], { maxInstr: 200_000_000 });
    M.runUntil(m, [S('V2_SHOW_MESSAGE'), S('V2_COMMAND_LOOP.loop'), S('IO_READ_KEY')], { maxInstr: 200_000_000 });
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
