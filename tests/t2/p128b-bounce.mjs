// P12.8b t2:p128b-bounce: four columns move by dx, dy and bounce at the screen's edges (modes 1-2, 3-4, 5-6), all four written back, a fifth column kept. Mutant: the right edge at the screen's width.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, fill, show, patchBank, runFrames } from '../lib/p128.mjs';

// [x, y, dx, dy] -> [x, y, dx, dy] after one MOVE, for a screen of width w and height h (sprites are 16 x 16)
const cases = (w, h) => {
  const X = w - 16, Y = h - 16;
  return [
    [[100, 50, 3, -4], [103, 46, 3, -4]],
    [[2, 2, -5, -5], [0, 0, 5, 5]],
    [[X - 2, Y - 2, 5, 5], [X, Y, -5, -5]],
    [[X - 5, Y - 5, 5, 5], [X, Y, 5, 5]],              // on an edge is not past it
    [[5, 5, -5, -5], [0, 0, -5, -5]],
    [[-10, -10, 3, 3], [0, 0, 3, 3]],                  // outside, already coming back: the change stays
    [[X + 60, Y + 60, -3, -3], [X, Y, -3, -3]],
    [[X + 60, Y + 60, 3, 3], [X, Y, -3, -3]],
  ];
};

export default async function run(ctx) {
  const bad = [];
  const check = (mode, w, h, patch = null) => {
    const k = kit(ctx, { patch }), C = cases(w, h), found = [];
    const prog = [...(mode ? [`MODE ${mode}`] : []), ...fill('s', C.map(([a]) => [...a, '12.25'])), 'MOVE s(,)'];
    // the records, read while the program waits in its own mode; then the array, printed after MODE 0 (which clears the sprites)
    k.prog([...prog, 'INPUT q$']); k.go(); runFrames(k.m, 3);
    if (k.ce() || k.ve()) found.push(`mode ${mode}: ce ${k.ce()} ve ${k.ve()}`);
    C.forEach(([, want], i) => { const got = k.rec(i).slice(0, 2); if (got.join() !== want.slice(0, 2).join()) found.push(`mode ${mode} row ${i}: record ${got}, want ${want.slice(0, 2)}`); });
    const j = kit(ctx, { patch }), r = j.run([...prog, 'MODE 0', ...C.map((_, i) => show('s', i, 5))]);
    C.forEach(([, want], i) => { const line = [...want, '12.25'].join(' '); if (!r.rows.includes(line)) found.push(`mode ${mode} row ${i}: the array does not read "${line}"`); });
    return found;
  };
  for (const [mode, w, h] of [[0, 256, 176], [1, 256, 176], [2, 256, 176], [3, 512, 176], [4, 512, 176], [5, 512, 368], [6, 512, 368]]) bad.push(...check(mode, w, h));
  if (!check(0, 256, 176, patchBank(1, 'B1_SPRS', 320, [0x21, 0xF0, 0x00], [0x21, 0x00, 0x01])).length) bad.push('the mutant that bounces at the screen width passes');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : 'moved and bounced at the edges of modes 0-6, written back, a fifth column kept; the wrong-edge mutant is seen' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p128b-bounce');
