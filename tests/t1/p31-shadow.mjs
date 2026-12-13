// P3.1 t1:p31-shadow: I1 after a long mixed sequence: the stock attribute memory equals the chip records read back, after every call.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); K.progScreen(); return { S, m, K }; };   // P4.7a: the narrow driver runs on the program's screen (mode 2), not the editor's
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m, K } = SETUP(ctx);
  const check = (what) => { const n = K.i1(); if (n) bad.push(`${what}: I1 fails for ${n} cells`); };
  K.call('GFX_CLS'); check('CLS');
  let seed = 12345; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7FFFFFFF; return (seed >> 8) % n; };
  for (let i = 0; i < 60; i++) {
    const k = rnd(8), row = rnd(23), col = rnd(32);
    if (k < 3) K.put('MIX' + i, row, col, rnd(256), rnd(2));
    else if (k === 3) K.call('GFX_PUTCHAR', { a: 32 + rnd(95), b: row, c: col });
    else if (k === 4) K.call('GFX_INVERT_ATTR', { b: row, c: col });
    else if (k === 5) K.call('GFX_SCROLL_OUTPUT_UP');
    else if (k === 6) K.call('GFX_CLEAR_ROW', { b: row });
    else K.call('GFX_CELL_DEFAULT', { b: row, c: col });
    check(`step ${i} (op ${k})`);
  }
  K.call('GFX_CLS_ATTR', { a: 0x2D }); check('CLS_ATTR');
  notes.push('60 random operations (PRINT, PUTCHAR, INVERT, scroll, CLEAR_ROW, CELL_DEFAULT) and two CLS: after each, the 768 stock attribute bytes equal the chip records (I1)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-shadow');
