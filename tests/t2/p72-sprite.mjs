// P7.2 t2:p72-sprite (mirrors HW tests/scld2-sprites.mjs, sprites-words.mjs; anchor top left): records and pixels, flips, off screen, 17 on a line, MOVE/HIDE/SHOW keep the layer (mutant: and 4), an error switches the layer off.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, hideLayer, shape } from '../lib/p71.mjs';
import { runFrames } from '../../tools/machine.mjs';

// shape 5: a 4 x 4 corner block at the top left of an otherwise see-through (colour 0) 16 x 16
const MAKE = ['PAPER 0 : CLS : INK 2 : BLOCK 0, 0, 3, 3', 'GRAB 5, 0, 0', 'PAPER 7 : INK 0 : CLS'];
const rec = (k, n) => { const r = k.v.sprite(n, true); return [r[0] | (r[1] << 8), r[2] | (r[3] << 8), r[4], r[5]].join(); };

export default async function run(ctx) {
  const bad = [];
  const scr = (k, x, y) => { const f = k.m.video.frame(), at = (24 + y) * f.width + 64 + 2 * x; return f.rgba[at]; };
  const drawn = (k, x, y) => scr(k, x, y) !== scr(k, 250, 170);
  const go = (lines, patch) => { const k = kit(ctx, { patch }); k.program([...MAKE, ...lines, 'INPUT a$']); k.run(); runFrames(k.m, 2); return k; };
  {
    const k = go(['SPRITE 0, 100, 50, 5', 'SPRITE 1, 40, 60, 5, 1', 'SPRITE 2, 60, 60, 5, 2', 'SPRITE 3, 80, 60, 5, 3', 'SPRITE 4, 0 - 8, 0 - 8, 5', 'SPRITE 63, 300, 0, 5']);
    for (const [n, want] of [[0, '100,50,5,1'], [1, '40,60,5,3'], [2, '60,60,5,5'], [3, '80,60,5,7'], [4, '65528,65528,5,1'], [63, '300,0,5,1']]) if (rec(k, n) !== want) bad.push(`sprite ${n}: ${rec(k, n)} want ${want}`);
    const s = k.v.sprites;
    if (!s.on || s.see !== 0 || s.background !== 7) bad.push(`layer ${s.on}, see ${s.see}, background ${s.background}`);
    if (shape(k, 5)[0] !== 2 || shape(k, 5)[15] !== 0) bad.push('shape 5 bytes');
    for (const [x, y, on] of [[100, 50, true], [115, 50, false], [55, 60, true], [40, 60, false], [60, 75, true], [60, 60, false], [95, 75, true], [80, 60, false]]) if (drawn(k, x, y) !== on) bad.push(`pixel ${x},${y}: drawn ${!on}`);
  }
  {
    const k = go(['FOR n = 0 TO 16', 'SPRITE n, n * 14, 100, 5', 'NEXT n']);
    if (!drawn(k, 0, 100) || !drawn(k, 210, 100) || drawn(k, 224, 100)) bad.push('16 a line: sprites 0 and 15 drawn, 16 not');
  }
  const layer = (patch) => go(['SPRITE 0, 100, 50, 5 : SPRITE 1, 40, 60, 5, 1 : PAUSE 2', 'HIDE 1 : PAUSE 2', 'MOVE 1, 40, 80'], patch);
  {
    const k = layer();
    if (!k.v.sprites.on || !drawn(k, 100, 50) || drawn(k, 55, 80) || rec(k, 1) !== '40,80,5,2') bad.push(`HIDE, MOVE: layer ${k.v.sprites.on}, sprite 1 ${rec(k, 1)}`);
    const m = layer(hideLayer);
    if (m.v.sprites.on && drawn(m, 100, 50)) bad.push('the mutant that drops the layer bit passes');
    const s = go(['SPRITE 1, 40, 60, 5, 1 : PAUSE 2', 'HIDE 1 : PAUSE 2', 'SHOW 1']);
    if (!drawn(s, 55, 60) || rec(s, 1) !== '40,60,5,3') bad.push(`SHOW: ${rec(s, 1)}`);
  }
  {
    const k = kit(ctx); k.program([...MAKE, 'SPRITE 0, 1, 1, 5', 'a = 1 / 0']); k.run(); runFrames(k.m, 2);
    if (k.v.sprites.on || (k.reg(0x64) & 7)) bad.push(`after an error: layer ${k.v.sprites.on}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : 'records and pixels, the three flips, off screen, 16 a line, HIDE/MOVE/SHOW keep the layer (mutant fails), an error switches it off' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p72-sprite');
