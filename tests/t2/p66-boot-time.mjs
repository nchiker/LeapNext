// P6.6 t2:p66-boot-time (docs/parts/P6.6.md 4, 6): the cold start stays within 90 frames with no program (the owner's limit); with 1,000 and 10,000 lines to recover the time is reported.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { fileKit, runUntil, ticks } from '../../tools/machine.mjs';
import { putSource } from '../../tools/srcstore.mjs';
import { reset, cells, TICKS_PER_FRAME } from '../lib/p66.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY), S = F.sym;
  F.boot();
  const cold = ticks(m) / TICKS_PER_FRAME;
  if (cold > 90) bad.push(`power on: ${cold.toFixed(2)} frames, over 90`);
  const again = reset(m, S, { noise: false }) / TICKS_PER_FRAME;
  if (again > 90) bad.push(`Reset, no program: ${again.toFixed(2)} frames, over 90`);
  notes.push(`power on ${cold.toFixed(2)} frames, Reset with no program ${again.toFixed(2)}`);
  for (const n of [1000, 10000]) {
    if (!putSource(m, S, Array.from({ length: n }, (_, i) => 'PRINT "line ' + String(i).padStart(5, '0') + '"'))) bad.push(`${n} lines did not fit`);
    const t = reset(m, S) / TICKS_PER_FRAME;
    if (cells(m, S).lines !== n) bad.push(`${n} lines: ${cells(m, S).lines} came back`);
    notes.push(`${n} lines: ${t.toFixed(2)} frames`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p66-boot-time');
