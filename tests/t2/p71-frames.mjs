// P7.1 t2:p71-frames: FRAMES() counts with PAUSE; 32767 goes to 32768 and 65535 wraps to 0 (the cell poked).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit } from '../lib/p71.mjs';
import { poke } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [];
  const nums = (k) => k.text().map((r) => r.trim()).filter((r) => /^-?\d+$/.test(r)).map(Number);
  const k = kit(ctx); k.program(['a = FRAMES()', 'PAUSE 100', 'PRINT FRAMES() - a']); k.run();
  const n = nums(k)[0];
  if (!(n >= 100 && n <= 103)) bad.push(`PAUSE 100 counted ${n}`);
  for (const [at, ok] of [[32767, (x) => x >= 32770 && x <= 32790], [65535, (x) => x >= 0 && x <= 20]]) {
    const w = kit(ctx); w.program(['INPUT a$', 'PAUSE 3', 'PRINT FRAMES()']); w.run();
    poke(w.m, w.S('FRAMES'), [at & 255, at >> 8]);
    w.enter();
    const got = nums(w).pop();
    if (!ok(got)) bad.push(`after ${at}: FRAMES() = ${got}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.join('; ') : `PAUSE 100 counts ${n}; 32767 gives 32768+ and 65535 wraps to 0` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p71-frames');
