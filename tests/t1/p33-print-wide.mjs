// P3.3 t1:p33-print-wide: the wide print path (B5_E_PRINT through the gate), called directly.
//  (a) Differential, mode 2 and mode 1, ink and paper 0-7: for 14 (string, position, flags) cases B5_PRINT and P3.1's GFX_PRINT_STRING_ATTR give the same B/C, the same chip picture and the same cell records,
//      and those records are what a model of the print rule written here says, including a string that wraps, a print at the last row (scroll), and positions off the screen.
//  (b) Modes 3-6, the 8-bit colours: a glyph at column 63 and at the last row, the wrap, the scroll through the nested far call (bank 5 -> slot 0 -> bank 4), the cell's ink and paper, INVERSE swapping the 8-bit pair,
//      BRIGHT before the 16-colour cut; expectations are computed here (glyph bytes from FONT_TABLE, colours from the cells), never from a recorded hash.
import { pathToFileURL } from 'node:url';
import { textKit, chipPicture, chipWide, chipState, peek, poke, portTrace, pollCheck } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const hex = (a) => [...a].map((b) => b.toString(16).padStart(2, '0')).join('');

export default async function run(ctx) {
  const bad = [], notes = [];
  const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const rom = ctx.file('out/build/leapnext-0.rom'), ft = S('FONT_TABLE'), glyph = (ch) => { const c = ch.charCodeAt(0); return [...rom.subarray(ft + 8 * (c - 54), ft + 8 * (c - 54) + 8)]; };
  const STUB = 0xF940, STUB2 = 0xF950, far = (at, bank, entry) => poke(m, at, [0xCD, S('FARCALL') & 255, S('FARCALL') >> 8, bank, entry & 255, entry >> 8, 0xC9]);
  far(STUB, 4, S('B4_E_MODE')); far(STUB2, 5, S('B5_E_PRINT'));
  const cell = (n) => peek(m, S(n), 1)[0], setc = (n, v) => poke(m, S(n), [v]);
  const mode = (n) => { K.call(STUB, { a: n }); K.call('GFX_CLS_ATTR', { a: 0x38 }); };
  const wide = (text, row, col, attr, over = 0) => { poke(m, K.STR, [...Buffer.from(text, 'latin1'), 0]); return K.call(STUB2, { h: K.STR >> 8, l: K.STR & 255, b: row, c: col, a: attr, d: over }); };
  // (a)
  const CASES = [['HELLO', 0, 0, 0x38], ['ABCDEFGHIJKLMNOPQRSTUVWXYZ012345', 0, 0, 0x07], ['0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghij', 3, 0, 0x2B], ['AB', 0, 31, 0x38], ['AB', 22, 31, 0x16],
    ['XYZ', 23, 30, 0x38], ['LAST', 23, 0, 0x45], ['FLASH', 4, 4, 0x8B], ['OFF', 24, 0, 0x38], ['OFF', 5, 40, 0x38], ['AB', 23, 32, 0x38], ['OV', 9, 9, 0x39], ['a\x90\x80z', 10, 10, 0x38], ['QQ', 0, 0, 0xC6]];
  // the records a print must leave: the print rule written out here (a row is 32 cells, a full row wraps, past row 23 scrolls, a position off the screen steps the column), over '....' at 9,9
  const model = (text, row, col, attr) => {
    const g = new Array(768).fill(0x38); let b = row, c = col, i = 0;
    const wrap = () => { c = 0; b++; if (b >= 24) { g.splice(0, 32); g.push(...new Array(32).fill(0x38)); b = 23; } };
    while (i < text.length) {
      if (b >= 24 || c >= 32) { i++; c++; if (c >= 32) wrap(); continue; }
      while (i < text.length && c < 32) { g[b * 32 + c] = attr; i++; c++; }
      if (c >= 32) wrap();
    }
    return (at) => g[at];
  };
  let n = 0;
  for (const md of [2, 1]) {
    for (const [text, row, col, attr] of CASES) {
      const over = /^OV/.test(text) ? 1 : 0;
      setc('TXT_INK8', attr & 7); setc('TXT_PAPER8', (attr >> 3) & 7);
      mode(md); K.put('....', 9, 9, 0x38); const r1 = K.put(text, row, col, attr, over);
      const A = { b: r1.b, c: r1.c, pic: hex(chipPicture(m)), off: K.attrsOff(model(text, row, col, attr)) };
      mode(md); K.put('....', 9, 9, 0x38); const r2 = wide(text, row, col, attr, over);
      const B = { b: r2.b, c: r2.c, pic: hex(chipPicture(m)), off: K.attrsOff(model(text, row, col, attr)) };
      n++;
      if (A.b !== B.b || A.c !== B.c) bad.push(`mode ${md} ${JSON.stringify(text)} @${row},${col}: B/C ${B.b},${B.c} want ${A.b},${A.c}`);
      if (A.pic !== B.pic) bad.push(`mode ${md} ${JSON.stringify(text)} @${row},${col} attr $${attr.toString(16)}: the picture or records differ from GFX_PRINT_STRING_ATTR`);
      if (A.off) bad.push(`mode ${md} ${JSON.stringify(text)} @${row},${col}: records after GFX_PRINT_STRING_ATTR: ${A.off}`);
      if (B.off) bad.push(`mode ${md} ${JSON.stringify(text)} @${row},${col}: records after the wide path: ${B.off}`);
    }
  }
  notes.push(`(a) ${n} string/position/mode cases (mode 2 and 1): B5_PRINT = GFX_PRINT_STRING_ATTR in B/C, picture, records, and both leave the attributes the print rule says`);
  // (b)
  setc('TXT_INK8', 200); setc('TXT_PAPER8', 9);
  for (const md of [3, 4, 5, 6]) {
    const cols = 64, rows = md >= 5 ? 48 : 24, mask = md % 2 ? 15 : 255;
    mode(md);
    const tr = portTrace(m);
    wide('AB', 1, cols - 2, 0x38); wide('C', 2, 0, 0x38);   // A, B on the last two columns of row 1, C on row 2: after the scroll they are on rows 0 and 1
    const t = wide('XY', rows - 1, cols - 1, 0x38);                     // X on the last cell, Y wraps: the scroll
    tr.stop();
    const w = chipWide(m);
    const exp = (ch, row, col, what) => { const c = w.cell(row, col); if (hex(c.bytes) !== hex(glyph(ch))) bad.push(`mode ${md}: ${what} at ${row},${col} reads ${hex(c.bytes)}, want ${hex(glyph(ch))}`); return c; };
    const a = exp('A', 0, cols - 2, 'A after the scroll'); exp('B', 0, cols - 1, 'B after the scroll'); exp('C', 1, 0, 'C after the scroll');
    if (a.ink !== (200 & mask) || a.paper !== (9 & mask)) bad.push(`mode ${md}: A's record ink ${a.ink} paper ${a.paper}, want ${200 & mask} and ${9 & mask}`);
    if (a.inkPx.join() !== String(200 & mask) || a.paperPx !== (9 & mask)) bad.push(`mode ${md}: A's pixels ink ${a.inkPx} paper ${a.paperPx}, want ${200 & mask} and ${9 & mask}`);
    // X was on row rows-1, col cols-1; Y wrapped to the next row, which scrolled one row up: X is on rows-2, Y at rows-1 col 0, and A, B, C are one row up
    exp('X', rows - 2, cols - 1, 'X after the scroll'); exp('Y', rows - 1, 0, 'Y on the new bottom row');
    if (t.b !== rows - 1 || t.c !== 1) bad.push(`mode ${md}: B/C after the scroll ${t.b},${t.c}, want ${rows - 1},1`);
    const pc = pollCheck(tr.ev); if (pc.bad.length) bad.push(`mode ${md}: ${pc.bad[0]}`);
    if (chipState(m).mode !== md) bad.push(`mode ${md}: the chip left the mode (${chipState(m).mode})`);
  }
  // INVERSE swaps the 8-bit pair; BRIGHT lifts 0-7 to 8-15 before the cut (flags from the attribute: bit 6)
  mode(4); setc('TXT_INK8', 200); setc('TXT_PAPER8', 9); poke(m, S('CURRENT_INVERSE'), [1]); wide('I', 2, 2, 0x38);
  { const c = chipWide(m).cell(2, 2); if (c.ink !== 9 || c.paper !== 200) bad.push(`INVERSE: record ink ${c.ink} paper ${c.paper}, want 9 and 200 (swapped)`); }
  poke(m, S('CURRENT_INVERSE'), [0]);
  mode(3); setc('TXT_INK8', 3); setc('TXT_PAPER8', 5); wide('b', 2, 2, 0x38 | 0x40);
  { const c = chipWide(m).cell(2, 2); if (c.inkPx.join() !== '11' || c.paperPx !== 13) bad.push(`BRIGHT in mode 3: ink pixel ${c.inkPx} paper ${c.paperPx}, want 11 and 13 (3 and 5 lifted by 8)`); }
  mode(3); setc('TXT_INK8', 9); setc('TXT_PAPER8', 12); wide('b', 2, 2, 0x38 | 0x40);
  { const c = chipWide(m).cell(2, 2); if (c.inkPx.join() !== '9' || c.paperPx !== 12) bad.push(`BRIGHT with colours above 7 in mode 3: ${c.inkPx} / ${c.paperPx}, want 9 and 12 (not lifted)`); }
  setc('TXT_INK8', 0); setc('TXT_PAPER8', 7); K.call(STUB, { a: 2 });
  notes.push('(b) modes 3-6: A, B on the last two columns, the wrap, X on the last cell and the scroll through the nested far call, the cell records and pixel colours, B/C returned, polled; INVERSE swaps the 8-bit pair; BRIGHT lifts 0-7 only');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p33-print-wide');
