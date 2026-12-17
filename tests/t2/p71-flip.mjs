// P7.1 t2:p71-flip: FLIP shows the old picture up to the latch and then the new one whole (never a half-drawn one), with $46 written both before and after line 39; at 1x and at the top speed.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, blocks, shownWrites } from '../lib/p71.mjs';

export default async function run(ctx) {
  const bad = [], lines = [];
  for (const [speed, delay] of [[1, ''], [1, 'PAUSE 1'], [1, 'FOR j = 1 TO 150 : NEXT j'], [8, ''], [8, 'PAUSE 1']]) {
    const k = kit(ctx), tag = `${speed}x ${delay || 'no delay'}`;
    k.program(['FLIP', 'FOR i = 1 TO 12', 'CLS', 'BLOCK i * 8, 0, i * 8 + 3, 3', delay || 'REM', 'FLIP', 'NEXT i', 'INPUT a$']);
    if (speed !== 1) k.m.setSpeed(speed);
    const writes = shownWrites(k);
    k.go();
    const all = k.frames(150, () => (k.v.mode === 2 ? blocks(k, k.v.shown).join(',') : 'x')), seen = all.slice(all.indexOf(''));
    const order = seen.filter((s, i) => s !== seen[i - 1]).filter((s) => s !== '');
    const want = Array.from({ length: 12 }, (_, i) => String(i + 1));
    if (order.join(' ') !== want.join(' ')) bad.push(`${tag}: shown pictures ${order.join(' | ')}`);
    lines.push(...writes);
  }
  const early = lines.filter((l) => l < 39).length, late = lines.length - early;
  if (!early || !late) bad.push(`$46 writes before line 39: ${early}, after: ${late}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `12 flips at 1x and 8x, with and without delays: each picture shown whole and in order (${early} $46 writes before line 39, ${late} after)` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p71-flip');
