// P1.1: the register pair is present but no RAM is added (`$18` = 0): the shim HALTS (plan review finding 4; "plain Leap" would leave every door live
// and Leap would crash on its first run). Interrupts are off, so the CPU stays halted: it never reaches $0100, slot 0 stays stock and $4000-$5FFF is untouched.
import { pathToFileURL } from 'node:url';
import { slotState, peek, doorCounts } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const halt = ctx.sym('build-home', 'SHIM_HALT'), cold = ctx.sym('build-home', 'V2_COLD_START');
  // the shim copies nothing here, so there is no slot-0 copy and no invariant to check
  const m = ctx.machine('full', { images: 'build', memory: 'stock-48k', invariant: { off: 'no added RAM: the shim halts' } }), st = m.cpu.state;
  let n = 0, reached = false;
  while (!st.halted && n < 500) { m.stepInstruction(); n++; if (st.pc === cold) reached = true; }
  const haltedAt = st.pc, atN = n;
  for (let i = 0; i < 2000; i++) { m.stepInstruction(); n++; if (st.pc === cold) reached = true; }
  const s = slotState(m), d = doorCounts(m);
  const problems = [];
  if (!st.halted) problems.push('the CPU is not halted');
  if (haltedAt !== halt && haltedAt !== halt + 1) problems.push(`halted at $${haltedAt.toString(16)}, not at SHIM_HALT $${halt.toString(16)}`);
  if (st.pc !== haltedAt) problems.push('the PC moved while halted');
  if (reached) problems.push('$0100 was reached');
  if (s.slots.some((x) => x !== 0xFF) || s.protect !== 0) problems.push(`a slot is mapped or $19 is set: ${s.slots.join(',')} / ${s.protect}`);
  if (!peek(m, 0x4000, 0x2000).every((x) => x === 0)) problems.push('$4000-$5FFF was written');
  if (d.startups !== 0 || d.vectors !== 0 || d.errors !== 0 || d.entries.some((x) => x !== 0) || d.command !== null) problems.push('a door counter is not 0');
  return { pass: problems.length === 0, detail: problems.length ? problems.join('; ') : `halted at $${haltedAt.toString(16)} after ${atN} instructions and stayed halted for 2000 more; slots all stock, $4000-$5FFF zero, doors 0` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p1-shim-no-banks');
