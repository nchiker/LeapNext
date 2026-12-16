// P6.4 t1:p64-cost (docs/parts/P6.4.md section 8; plan review E3, D-N6; code review M-1): what the spill costs, in T-states (the machine's master tick count is 8 ticks to the T, so T = ticks(m) / 8), and the hot paths it must not touch.
// A 5,000-deep recursion (the ve6 shape; 7 spills and 7 refills) is run once with fetch watchers on the HOME stubs. Recorded in the detail line: the mean and the maximum of a spill (from the stub's first instruction to the next
// dispatch, VM_RUN.loop / VM_RUN.next, so the gate, the cut walk, the claim and BOTH copies are inside the span: SPILL_OUT calls CHIP_IDLE early, so CHIP_IDLE is not an end), a refill (SPILL_RET to the next dispatch), the release
// (V2_SPILL_EXIT to the fetch of MAP_POOL, after SPILL_FREE; per block too), and the whole run. Measured at the code review: spill about 587,500 T (design estimate 394,000 T), refill about 164,000 T, release 8,208 T for 16 blocks (513 T a block).
// Pinned: the shortest non-spilling VM_CALL3 and VM_RET3 (fetch of the label to the next dispatch) at 303 T and 213 T (the P6.3 profile figures; the P6.4 comparison against ref-p63 found compile ticks equal and run ticks +216 ticks = 27 T a row, which is the exit hook only), so the hot paths are unchanged.
// Bounds: a spill under 900,000 T, a refill under 300,000 T, a release under 1,000 T a block (about 1.5x each measured figure).
import { pathToFileURL } from 'node:url';
import { peek, watchFetches, ticks } from '../../tools/machine.mjs';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';

const HOT = { VM_CALL3: 303, VM_RET3: 213 };   // T (the P6.3 profile figures, confirmed at the P6.4 code review: the hot paths are unchanged to the T)
export default async function run(ctx) {
  const bad = [], s = session(ctx), { F, run: go, S, m } = s;
  const prog = (bottom) => ['CALL r(5000)', 'PRINT "done"', 'END', 'PROC r(n):', 'IF n > 0 THEN', 'CALL r(n - 1)', 'ELSE', bottom, 'ENDIF', 'ENDP'];
  F.setProgram(prog('PRINT 1'));
  const home = () => peek(m, S('GATE_SHOWN'))[0] === 0xFF;
  const nb = () => peek(m, S('SPILL_NB'))[0];
  const T = () => ticks(m) / 8;   // ticks are 8 to the T
  const next = S('VM_RUN.loop');   // the dispatch the handlers return to (jp (iy))
  let open = null;   // { kind, t0 }
  const spills = [], refills = [], exits = [], hot = { VM_CALL3: [], VM_RET3: [] };
  const start = (kind, cond = () => true) => () => { if (home() && cond()) open = { kind, t0: T() }; };
  for (const [lab, kind] of [['SPILL_CALL', 'spill'], ['SPILL_FOR', 'spill'], ['SPILL_PSP', 'spill'], ['SPILL_RET', 'refill']]) watchFetches(m, [S(lab)], start(kind));
  watchFetches(m, [S('V2_SPILL_EXIT')], () => { if (home() && nb() > 0) open = { kind: 'exit', t0: T(), nb: nb() }; });
  for (const lab of Object.keys(hot)) watchFetches(m, [S(lab)], () => { if (home() && !open) open = { kind: lab, t0: T() }; });
  watchFetches(m, [next, S('VM_RUN.next')], () => {
    if (!open || open.kind === 'exit') return;
    const d = T() - open.t0;
    if (open.kind === 'spill') spills.push(d); else if (open.kind === 'refill') refills.push(d); else hot[open.kind].push(d);
    open = null;
  });
  watchFetches(m, [S('MAP_POOL')], () => { if (open && open.kind === 'exit') { exits.push({ d: T() - open.t0, nb: open.nb }); open = null; } });   // the release ends where the shell puts the pool pair back, after SPILL_FREE and CHIP_IDLE
  const t0 = T(); let rows = go().join('|'); const total = T() - t0;
  s.F.setProgram(prog('PRINT 1 / 0')); rows += '#' + go().join('|');
  if (!/ERROR|DIVISION|ZERO|\//i.test(rows) && rows.length === 0) bad.push('no screen');
  const mean = (a) => Math.round(a.reduce((x, y) => x + y, 0) / (a.length || 1)), max = (a) => a.reduce((x, y) => Math.max(x, y), 0), min = (a) => a.reduce((x, y) => Math.min(x, y), Infinity);
  if (spills.length < 5) bad.push(`only ${spills.length} spills seen`);
  if (refills.length < 5) bad.push(`only ${refills.length} refills seen`);
  if (exits.length !== 1) bad.push(`${exits.length} releases seen, want 1 (the error at the bottom)`);
  if (max(spills) > 900_000) bad.push(`a spill took ${max(spills)} T (over 900,000)`);
  if (max(refills) > 300_000) bad.push(`a refill took ${max(refills)} T (over 300,000)`);
  for (const e of exits) if (e.d > 1000 * e.nb) bad.push(`a release of ${e.nb} blocks took ${e.d} T (over 1,000 a block)`);
  for (const [lab, want] of Object.entries(HOT)) if (min(hot[lab]) !== want) bad.push(`${lab} (shortest, ${hot[lab].length} seen) ${min(hot[lab])} T, want ${want}`);
  const detail = `5,000-deep run ${total} T; spill mean ${mean(spills)} max ${max(spills)} T (${spills.length}); refill mean ${mean(refills)} max ${max(refills)} T (${refills.length}); release ${exits[0]?.d} T for ${exits[0]?.nb} blocks; hot VM_CALL3 ${min(hot.VM_CALL3)} T, VM_RET3 ${min(hot.VM_RET3)} T`;
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') + ' || ' + detail : detail };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p64-cost');
