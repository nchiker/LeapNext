// P5.1 t2:p51-boot: on a 512K and a 1,792K machine, after the boot and before any claim, the shim's copy bank and the three window banks are owned, nothing else is (step b: FILL's old four, F-2..F-5, are free); the map is $FF, the counts 0, the floor 0 (P13.D 6b).
// With every added bank pre-filled $A5 and claims left standing, Reset gives the same state again (banks and RAM survive a Reset; the cold start must not trust them).
import { pathToFileURL } from 'node:url';
import { poke, poisonAddedRam, resetMachine, runUntil, slotState, mgrKit } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  for (const [memory, F] of [['plus-512k', 64], ['plus-1792k', 224]]) {
    const k = mgrKit(ctx.machine('full', { images: 'build', memory }), ctx.syms('build-exrom', 'build-home')), { m, S } = k, tag = memory;
    const state = () => {
      const why = k.rebuild(), o = k.owners(), free = k.freeSet();
      if (o.F !== F) why.push(`WIN_FIT ${o.F}, want ${F}`);
      const shim = slotState(m).slots[0];
      if (shim !== F - 1) why.push(`slot 0 shows bank ${shim}, the manager takes ${F - 1} for the shim`);
      for (const b of [shim, k.byte('WIN_POOL_LO'), k.byte('WIN_POOL_HI'), k.byte('WIN_CODE')]) if (free.has(b)) why.push(`bank ${b} is in use and marked free`);
      if (free.size !== F - 4 || k.byte('MGR_FREE_CNT') !== F - 4) why.push(`${free.size} free (cell ${k.byte('MGR_FREE_CNT')}), want ${F - 4}`);
      if (o.cells.d || o.cells.c || k.byte('MGR_FLOOR') !== 0) why.push(`counts ${o.cells.d},${o.cells.c}, floor ${k.byte('MGR_FLOOR')}`);
      return why;
    };
    bad.push(...state().map((w) => `${tag} boot: ${w}`));
    const first = k.snap();
    if (k.data(30).carry || k.csp(7).carry) bad.push(`${tag}: the claims before the Reset failed`);
    poke(m, S('MGR_FLOOR'), [5]);   // a floor left over: the cold start must set it again
    poisonAddedRam(m, 0xA5);
    resetMachine(m);
    if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error(`${tag}: no key wait after Reset`);
    bad.push(...state().map((w) => `${tag} after Reset: ${w}`));
    if (k.snap() !== first) bad.push(`${tag}: the manager's state after Reset differs from the first boot`);
    notes.push(`${tag}: ${F} banks, ${F - 4} free, the shim's and the window banks owned; the same after Reset with dirty banks and standing claims`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p51-boot');
