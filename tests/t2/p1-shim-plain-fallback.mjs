// P1.1 / P2.3: LeapNext's images on the PLAIN machine (no register pair: the probe reads $FF at $2F). Until P2.2 the shim went on as plain Leap (PLAN 1.3 step 1); from P2.3 the name tables
// are in bank 2, so plain Leap cannot run: the shim HALTS at SHIM_HALT after a handful of instructions, interrupts off, never reaching $0100 or IO_READ_KEY, with $4000-$5FFF untouched.
import { pathToFileURL } from 'node:url';
import { runUntil, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const halt = ctx.sym('build-home', 'SHIM_HALT'), cold = ctx.sym('build-home', 'V2_COLD_START'), iok = ctx.sym('build-home', 'IO_READ_KEY');
  const m = ctx.machine('plain', { images: 'build' }), st = m.cpu.state;
  const a = runUntil(m, [halt], { maxInstr: 1000 });
  const atHalt = a.instr;
  let reached = false;
  for (let i = 0; i < 5000; i++) { m.stepInstruction(); if (st.pc === cold || st.pc === iok) reached = true; }
  const zero = peek(m, 0x4000, 0x2000).every((x) => x === 0);
  const problems = [];
  if (a.status !== 'HIT') problems.push(`SHIM_HALT not reached: ${a.status}`);
  if (a.instr >= 50) problems.push(`SHIM_HALT took ${a.instr} instructions`);
  if (!st.halted) problems.push('the CPU is not halted');
  if (st.pc !== halt && st.pc !== halt + 1) problems.push(`stopped at $${st.pc.toString(16)}, not at SHIM_HALT $${halt.toString(16)}`);
  if (reached) problems.push('$0100 or IO_READ_KEY was reached after the halt');
  if (!zero) problems.push('$4000-$5FFF was written');
  return { pass: problems.length === 0, detail: problems.length ? problems.join('; ') : `SHIM_HALT $${halt.toString(16)} reached after ${atHalt} instructions; halted and stayed halted for 5000 more; $0100 not reached; $4000-$5FFF untouched` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p1-shim-plain-fallback');
