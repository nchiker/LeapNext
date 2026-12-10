// P1.1: slot 0 is write-protected after the shim: a routine that stores $55 to $0000, $0200 and $1FFF changes nothing the CPU sees.
import { pathToFileURL } from 'node:url';
import { runUntil, poke, callRoutine, readMapped } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const cold = ctx.sym('build-home', 'V2_COLD_START');
  const m = ctx.machine('full', { images: 'build' });
  if (runUntil(m, [cold], { maxInstr: 20000 }).status !== 'HIT') return { pass: false, detail: '$0100 not reached' };
  const at = [0x0000, 0x0200, 0x1FFF], before = at.map((a) => readMapped(m, a, 1)[0]);
  if (before.some((b) => b === 0x55)) return { pass: false, detail: 'a probe byte already holds $55: the test would prove nothing' };
  // ld a,$55; ld ($0000),a; ld ($0200),a; ld ($1FFF),a; jr $   (interrupts are still off: the DI at $0000)
  const code = [0x3E, 0x55, 0x32, 0x00, 0x00, 0x32, 0x00, 0x02, 0x32, 0xFF, 0x1F, 0x18, 0xFE], end = 0x8000 + code.length - 2;
  poke(m, 0x8000, code);
  callRoutine(m, 0x8000, { retTo: end });
  const r = runUntil(m, [end], { maxInstr: 100 });
  const after = at.map((a) => readMapped(m, a, 1)[0]);
  const same = before.every((b, i) => b === after[i]);
  return { pass: r.status === 'HIT' && same, detail: `${r.status}; bytes at $0000,$0200,$1FFF before ${before.map((b) => b.toString(16)).join(',')} after ${after.map((b) => b.toString(16)).join(',')}` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p1-shim-protect');
