// P6.4 t2:p64-unwind (docs/parts/P6.4.md section 8; plan review D8, E8, E14): an error, a BREAK and an END at the bottom of a 5,000-deep (spilled) recursion. After each: the screen equals the shallow run's (the same
// error text and line: B3_ERRLINE reads VM_IP and WIN_CODE, never a frame), the editor works, SPILL_NB is 0, the free count and the manager's owner check are as before the run (the exit hook released every block), the
// next RUN gives the same screen and a session statement CALL works. The BREAK is the flag (VM_HALTED set at a VM_CALL3 fetch once three blocks are held, the way t2:p24-break sets it).
import { pathToFileURL } from 'node:url';
import { peek, poke, watchFetches } from '../../tools/machine.mjs';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';

const prog = (d, bottom) => [`CALL r(${d})`, 'PRINT "done"', 'END', 'PROC r(n):', 'IF n > 0 THEN', 'CALL r(n - 1)', 'ELSE', bottom, 'ENDIF', 'ENDP'];

export default async function run(ctx) {
  const bad = [], notes = []; let inits = 0, bad0 = 0;   // Q8 / M-4 (a): SPILL_NB must read 0 at every fetch of VM_INIT and VM_INIT_SESSION (the decision not to release there)
  for (const [name, bottom, brk] of [['error', 'PRINT 1 / 0', false], ['break', 'PRINT "bottom"', true], ['end', 'END', false]]) {
    const s = session(ctx), { F, run: go, byte, k, m, S } = s;
    // the shallow run first: the screen the deep one must equal
    let shallow, free0;
    { const s0 = session(ctx); s0.F.setProgram(prog(3, bottom)); shallow = s0.run().join('|'); free0 = s0.byte('MGR_FREE_CNT'); }   // free0: after a shallow run (the run keeps its code bank until the next edit)
    F.setProgram(prog(5000, bottom));
    watchFetches(m, [S('VM_INIT'), S('VM_INIT_SESSION')], () => { inits++; if (peek(m, S('SPILL_NB'))[0] !== 0) bad0++; });
    let held = 0;
    if (brk) watchFetches(m, [S('VM_CALL3')], () => { const nb = peek(m, S('SPILL_NB'))[0]; if (nb >= 3 && !held) { held = nb; poke(m, S('VM_HALTED'), [1]); } });
    const deep = go().join('|');
    if (brk && !held) bad.push(`${name}: the BREAK was never raised (no block held)`);
    if (!brk && deep !== shallow) bad.push(`${name}: the screen after a 5,000-deep run differs from the shallow run's: "${deep.slice(0, 80)}" against "${shallow.slice(0, 80)}"`);
    if (brk && /done|bottom/.test(deep)) bad.push(`${name}: the program ran on after the BREAK: "${deep.slice(0, 100)}"`);
    if (byte('SPILL_NB') !== 0) bad.push(`${name}: SPILL_NB ${byte('SPILL_NB')} after the exit`);
    if (byte('MGR_FREE_CNT') !== free0) bad.push(`${name}: free banks ${byte('MGR_FREE_CNT')}, were ${free0} before the run`);
    const why = k.rebuild(); if (why.length) bad.push(`${name}: manager: ${why[0].slice(0, 100)}`);
    // the editor works and a second RUN equals the first
    if (brk) { poke(m, S('VM_HALTED'), [0]); held = -1; }
    const again = go().join('|');
    if (!brk && again !== deep) bad.push(`${name}: the second RUN differs`);
    if (byte('SPILL_NB') !== 0 || byte('MGR_FREE_CNT') !== free0) bad.push(`${name}: after the second RUN SPILL_NB ${byte('SPILL_NB')}, free ${byte('MGR_FREE_CNT')} (was ${free0})`);
    for (let i = 0; i < 12; i++) s.key(S('KEY_PAGE_DOWN'));   // the editor's cursor to the append line (an error leaves it on the error line)
    const rows = (F.type(':PRINT 6 * 7'), F.rows().map((r) => r.trim()).filter(Boolean)); F.dismiss();
    if (!rows.includes('42')) bad.push(`${name}: a session statement after the run printed ${rows.slice(0, 2).join('/')}`);
    F.type(':CALL r(3)'); F.dismiss();   // a session CALL after the run: VM_INIT_SESSION again, with the blocks already back
    if (byte('SPILL_NB') !== 0) bad.push(`${name}: SPILL_NB ${byte('SPILL_NB')} after the session CALL`);
    notes.push(`${name} (${brk ? `BREAK with ${held < 0 ? 'blocks' : held} held` : 'deep screen = shallow screen'})`);
  }
  if (!inits) bad.push('VM_INIT / VM_INIT_SESSION were never fetched (the SPILL_NB = 0 check saw nothing)');
  if (bad0) bad.push(`SPILL_NB was not 0 at ${bad0} of ${inits} fetches of VM_INIT / VM_INIT_SESSION`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `${inits} fetches of VM_INIT / VM_INIT_SESSION all saw SPILL_NB 0; an error, a BREAK and an END at the bottom of a 5,000-deep spilled recursion: ${notes.join('; ')}; SPILL_NB 0, the free count and the owner check as before, the second RUN equal, a session statement works` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p64-unwind');
