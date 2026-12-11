// P2.2 T4 t4:p22-shim-irq: interrupts are off through the whole boot shim. From reset, at every instruction boundary up to $0100, m.cpu.irq() returns false
// (it takes an interrupt only with IFF1 set; the shim runs between DI at $0000 and V2_COLD_START). The gate's cells are written by the shim, so no interrupt may
// see them half-set. On the three memory sizes.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const cold = ctx.sym('build-home', 'V2_COLD_START'), bad = [], notes = [];
  for (const memory of ['plus-128k', 'plus-512k', 'plus-1792k']) {
    const m = ctx.machine('full', { images: 'build', memory }), st = m.cpu.state;
    let n = 0, taken = 0;
    while (st.pc !== cold && n < 20000) {
      if (m.cpu.irq()) { taken++; break; }
      m.stepInstruction(); n++;
    }
    if (taken) bad.push(`${memory}: an interrupt was accepted at boundary ${n} (pc $${st.pc.toString(16)})`);
    if (st.pc !== cold) bad.push(`${memory}: $${cold.toString(16)} not reached after ${n} instructions`);
    notes.push(`${memory}: ${n} boundaries, 0 accepted`);
  }
  for (const l of notes) ctx.log(l);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : notes.join(' | ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't4:p22-shim-irq');
