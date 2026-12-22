// P6.4 t2:p64-exhaust (docs/parts/P6.4.md section 8; plan review Q3, M3, D-N4): the ways a spill is refused. (1) `corpus:proc.runaway` (the T3r case, 60 M instruction budget) still ends in error 6 with Leap's screen: the cap of
// SPILL_MAX = 16 banks is reached, error 6, the banks back. (2) The floor: with every free bank above the floor taken, a 5,000-deep run ends in error 6 (the claim is refused), the free count stays at the floor (the editor's and
// FILL's banks are untouched), SPILL_NB is 0, the editor works. (3) D-N4: the error is the same whichever push is refused. RT_LIMIT is planted at the first CALL so that H is under 128 B (no spill is possible) and the refused push is a
// CALL (room 2 left), a PARAM_BIND (room 4 left) or a FOR (room 5 left): ve 6, msg STACK, and for CALL and PARAM_BIND on the runaway program the line and the screen equal Leap's record (line 5); for FOR the line is the FOR statement's.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase, compare, describe } from '../lib/t3.mjs';
import { peek, poke, w16, watchFetches, ticks } from '../../tools/machine.mjs';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';

const RUNAWAY = ['CALL r(1)', 'END', 'PROC r(n):', 'CALL r(n + 1)', 'ENDP'];
const FORRUN = ['CALL r(1)', 'END', 'PROC r(n):', 'FOR i = 1 TO 1', 'CALL r(n + 1)', 'NEXT i', 'ENDP'];
const kase = (id, lines, maxi = 60_000_000) => ({ set: 'p64', id, lines, keys: [], maxi, packages: [], tags: [] });

export default async function run(ctx) {
  const bad = [], notes = [], env = ctxEnv(ctx), SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  const base = JSON.parse(Buffer.from(ctx.file('out/baseline/t3r.json')).toString('utf8'));
  // (1) the runaway, as the harness runs it. P10.2: the error's address is watched with HOME shown only (bank 5's exit code can lie at the same address)
  { let held = -1, t0 = -1, tEnd = -1, calls = 0, mach = null;   // M-2: the runaway's time, from the first CALL to the error (ticks are 8 to the T)
    const r = runCase(env, { set: 'corpus', id: 'proc.runaway', lines: RUNAWAY, keys: [], maxi: 60_000_000, packages: [], tags: [] }, 'run', { onRunMachine: (m) => { mach = m; watchFetches(m, [S('VM_CALL3')], () => { if (t0 < 0) t0 = ticks(m); calls++; }); watchFetches(m, [S('VM_ERR_CALL_STACK_OVERFLOW')], () => { if (peek(m, S('GATE_SHOWN'))[0] === 0xFF) { held = peek(m, S('SPILL_NB'))[0]; tEnd = ticks(m); } }); } }).t3r;
    const cmp = compare('t3r', kase('proc.runaway', RUNAWAY), base['corpus:proc.runaway'], r, 't2:p64-exhaust:runaway', []);
    if (!cmp.pass) bad.push(`corpus:proc.runaway differs from Leap's record: ${describe(cmp.diffs)}`);
    if (held !== 16) bad.push(`the runaway held ${held} banks at the error, want SPILL_MAX 16`);
    if (peek(mach, S('SPILL_NB'))[0] !== 0) bad.push('the runaway left SPILL_NB set');
    const tT = Math.round((tEnd - t0) / 8);
    if (t0 < 0 || tEnd < 0) bad.push('the runaway time could not be taken (no VM_CALL3 or error fetch)');
    else if (tT > 90_000_000) bad.push(`the runaway took ${tT} T (${(tT / 3_528_000).toFixed(1)} s), over the 90 M T pin (measured 44.7 M T, about 13 s)`);
    notes.push(`corpus:proc.runaway: error 6, line ${r.line}, the screen equals Leap's, 16 banks held at the error and given back; ${tT} T from the first CALL to the error (${(tT / 3_528_000).toFixed(1)} s at 3.528 MHz; pin 90 M T), ${calls} calls`); }
  // (3) the refused push, by kind
  // the watch counts with HOME shown only: a bank's code can lie at VM_CALL3's address and run first (the compiler, bank 3)
  const plant = (lines, X, want) => {
    let first = true;
    const r = runCase(env, kase(`exh.${want}`, lines), 'run', { onRunMachine: (m) => watchFetches(m, [S('VM_CALL3')], () => { if (first && peek(m, S('GATE_SHOWN'))[0] === 0xFF) { first = false; poke(m, S('RT_LIMIT'), [(w16(m, S('RT_BOT')) - X) & 255, (w16(m, S('RT_BOT')) - X) >> 8]); } }) }).t3r;
    return r;
  };
  // the lines reported are the last line of the program (the ENDP) for all three, as Leap reports line 5 for the runaway
  for (const [name, lines, X, line, vsLeap] of [['CALL', RUNAWAY, 41, 5, true], ['PARAM_BIND', RUNAWAY, 47, 5, true], ['CALL (FOR program)', FORRUN, 52, 7, false], ['PARAM_BIND (FOR program)', FORRUN, 58, 7, false], ['FOR', FORRUN, 68, 7, false]]) {
    const r = plant(lines, X, name);
    if (r.ve !== 6 || r.msg !== 'STACK') bad.push(`${name} refused: ve ${r.ve}, msg ${r.msg}`);
    if (r.line !== line) bad.push(`${name} refused: line ${r.line}, want ${line}`);
    if (vsLeap) { const cmp = compare('t3r', kase('x', lines), base['corpus:proc.runaway'], r, `t2:p64-exhaust:${name}`, []); if (!cmp.pass) bad.push(`${name} refused: differs from Leap's error 6: ${describe(cmp.diffs)}`); }
  }
  notes.push('error 6 with the same line and screen whether a CALL, a PARAM_BIND or a FOR push is refused (D-N4)');
  // (2) the floor
  { const s = session(ctx), { F, run: go, byte, m } = s;
    const floor = byte('MGR_FLOOR'); let n = 0;
    { const bm = S('MGR_BITMAP'), size = S('MGR_BITMAP_SIZE'), bytes = Array.from(peek(m, bm, size)); let cnt = byte('MGR_FREE_CNT');   // the banks above the floor are taken straight in the bitmap (a kit call would borrow the CPU and the machine stack)
      for (let b = 0; b < size * 8 && cnt > floor + 1; b++) if (bytes[b >> 3] & (1 << (b & 7))) { bytes[b >> 3] &= ~(1 << (b & 7)); cnt--; n++; }
      poke(m, bm, bytes); poke(m, S('MGR_FREE_CNT'), [cnt]); }
    if (byte('MGR_FREE_CNT') !== floor + 1) bad.push(`free ${byte('MGR_FREE_CNT')}, want the floor ${floor} + 1 (the one bank the run itself takes: with none a run cannot start at all)`);
    F.setProgram(['CALL r(5000)', 'PRINT "done"', 'END', 'PROC r(n):', 'IF n > 0 THEN', 'CALL r(n - 1)', 'ENDIF', 'ENDP']);
    const rows = go().join('|');
    if (!/STACK/.test(rows)) bad.push(`at the floor the run ended with "${rows.slice(0, 80)}", want error 6 (STACK)`);
    if (byte('SPILL_NB') !== 0 || byte('MGR_FREE_CNT') !== floor) bad.push(`at the floor after the run: SPILL_NB ${byte('SPILL_NB')}, free ${byte('MGR_FREE_CNT')} (floor ${floor})`);
    for (let i = 0; i < 12; i++) s.key(S('KEY_PAGE_DOWN'));
    F.type(':PRINT 6 * 7'); const r2 = F.rows().map((x) => x.trim()).filter(Boolean); F.dismiss();
    if (!r2.includes('42')) bad.push(`at the floor the editor does not take a statement: ${r2.slice(0, 2).join('/')}`);
    notes.push(`the floor: ${n} banks taken, a 5,000-deep run ends in error 6 with the claim refused, the floor banks untouched, the editor works`); void m; }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p64-exhaust');
