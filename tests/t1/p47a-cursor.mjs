// P4.7a t1:p47a-cursor: the cursor in mode 4 (GFX_INVERT_ATTR, GFX_CELL_DEFAULT) at columns 0, 31, 32 and 63, over a plain letter, a bold letter and a blank: ink and paper swap with FLASH, the pattern is kept, the restore is ink 0 on paper 7. Off the screen: nothing.
import { pathToFileURL } from 'node:url';
import { textKit, chipWide, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const STUB = 0xF980, entry = S('B4_E_ED_ROW') ?? 0x3FF9;
  poke(m, STUB, [0xF7, 4, entry & 255, entry >> 8, 0xC9]);
  const put = (ch, r, c, bold) => {            // one cell, drawn through the row entry at column 0 of a row, then by a run of spaces to reach column c
    poke(m, K.STR, [...Buffer.from(' '.repeat(c) + ch, 'latin1'), 0]); poke(m, S('KW_SPAN_COUNT'), [1]); poke(m, S('KW_SPAN_TABLE'), [c, 1]);
    K.call(STUB, { h: K.STR >> 8, l: K.STR & 255, b: r, c: c + 1, d: 0, e: bold });
  };
  const cell = (r, c) => chipWide(m).cell(r, c);
  K.call('GFX_CLS');
  let n = 0;
  for (const col of [0, 31, 32, 63]) for (const [ch, bold, r] of [['g', 0, 2], ['G', 1, 4], [' ', 0, 6]]) {
    put(ch, r, col, bold);
    const before = cell(r, col).bytes.join();
    if (ch !== ' ' && before === '0,0,0,0,0,0,0,0') bad.push(`${ch} at column ${col} drew nothing`);
    K.call('GFX_INVERT_ATTR', { b: r, c: col });
    let c = cell(r, col);
    if (c.ink !== 7 || c.paper !== 0 || c.flags !== 8 || c.bytes.join() !== before) bad.push(`INVERT "${ch}" column ${col}: ink ${c.ink} paper ${c.paper} flags ${c.flags}, pattern ${c.bytes.join() === before ? 'kept' : 'changed'}`);
    K.call('GFX_CELL_DEFAULT', { b: r, c: col });
    c = cell(r, col);
    if (c.ink !== 0 || c.paper !== 7 || c.flags !== 0 || c.bytes.join() !== before) bad.push(`CELL_DEFAULT "${ch}" column ${col}: ink ${c.ink} paper ${c.paper} flags ${c.flags}`);
    n++;
  }
  const pic = () => JSON.stringify(Array.from({ length: 24 }, (_, r) => [cell(r, 0), cell(r, 63)]));
  const was = pic();
  for (const [b, c] of [[24, 0], [0, 64], [200, 200]]) { K.call('GFX_INVERT_ATTR', { b, c }); K.call('GFX_CELL_DEFAULT', { b, c }); }
  if (pic() !== was) bad.push('a position off the screen changed a cell');
  notes.push(`${n} cells (columns 0, 31, 32, 63; plain, bold, blank): invert = ink 7 on 0 flashing with the pattern kept, restore = ink 0 on 7; positions off the screen change nothing`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p47a-cursor');
