// P3.1 t1:p31-shadow: the chip's cell records after a long mixed sequence equal a plain model, after every call.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); K.progScreen(); return { S, m, K }; };   // P4.7a: the narrow driver runs on the program's screen (mode 2), not the editor's
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m, K } = SETUP(ctx);
  // P13.D 2a (owner Q4, review change 3): GFX_PUTCHAR is removed, and the cursor no longer writes the attribute copy, so the records are compared with a plain model written here.
  const rec = (a) => ({ ink: a & 7, paper: (a >> 3) & 7, flags: ((a & 0x40) ? 4 : 0) | ((a & 0x80) ? 8 : 0) });
  let model = Array.from({ length: 768 }, () => rec(0x38));
  const print = (text, row, col, attr) => { for (let i = 0; i < text.length; i++) model[row * 32 + col + i] = rec(attr); };
  const check = (what) => { let n = 0; for (let i = 0; i < 768; i++) { const r = chipRecord(m, i >> 5, i & 31), w = model[i]; if ((r.ink & 7) !== w.ink || (r.paper & 7) !== w.paper || r.flags !== w.flags) n++; } if (n) bad.push(`${what}: ${n} cell records differ from the model`); };
  K.call('GFX_CLS'); check('CLS');
  let seed = 12345; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7FFFFFFF; return (seed >> 8) % n; };
  for (let i = 0; i < 60; i++) {
    const k = rnd(8), row = rnd(23), col = rnd(32), at = row * 32 + col;
    if (k < 3) { const a = rnd(256), over = rnd(2); K.put('MIX' + i, row, col, a, over); print('MIX' + i, row, col, a); }
    else if (k === 3) { K.put(String.fromCharCode(32 + rnd(95)), row, col, 0x38); print('x', row, col, 0x38); }
    else if (k === 4) { K.call('GFX_INVERT_ATTR', { b: row, c: col }); const o = model[at]; model[at] = { ink: o.paper, paper: o.ink, flags: (o.flags & 4) | 8 }; }
    else if (k === 5) { K.call('GFX_SCROLL_OUTPUT_UP'); model = model.slice(32).concat(Array.from({ length: 32 }, () => rec(0x38))); }
    else if (k === 6) { K.call('GFX_CLEAR_ROW', { b: row }); print(' '.repeat(32), row, 0, 0x38); }
    else { K.call('GFX_CELL_DEFAULT', { b: row, c: col }); model[at] = rec(0x38); }
    check(`step ${i} (op ${k})`);
  }
  K.call('GFX_CLS_ATTR', { a: 0x2D }); model = Array.from({ length: 768 }, () => rec(0x2D)); check('CLS_ATTR');
  notes.push('60 random operations (strings, one letter, INVERT, scroll, CLEAR_ROW, CELL_DEFAULT) and two CLS: after each, the 768 chip cell records equal a plain model');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-shadow');
