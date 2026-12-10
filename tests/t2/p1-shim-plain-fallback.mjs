// P1.1: LeapNext's images on the PLAIN machine (no register pair: the probe reads $FF at $2F) go on as plain Leap (PLAN 1.3 step 1, P1-P3): $0100 is
// reached after a handful of instructions, nothing is copied, IO_READ_KEY is reached and row 23 shows LEAP V2. Only a missing pair is "plain Leap".
import { pathToFileURL } from 'node:url';
import { runUntil, screenText, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const cold = ctx.sym('build-home', 'V2_COLD_START'), iok = ctx.sym('build-home', 'IO_READ_KEY');
  const m = ctx.machine('plain', { images: 'build' });
  const a = runUntil(m, [cold], { maxInstr: 1000 });
  const zero = peek(m, 0x4000, 0x2000).every((x) => x === 0);
  const b = runUntil(m, [iok], { maxInstr: 80_000_000 });
  const rows = b.status === 'HIT' ? screenText(m) : [];
  const pass = a.status === 'HIT' && a.instr < 50 && zero && b.status === 'HIT' && !!rows[23]?.includes('LEAP V2');
  return { pass, detail: `$0100 ${a.status} after ${a.instr} instructions; $4000-$5FFF untouched=${zero}; IO_READ_KEY ${b.status} after ${a.instr + b.instr}; row 23 ${JSON.stringify(rows[23])}` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p1-shim-plain-fallback');
