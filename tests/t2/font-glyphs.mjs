// FONT t2:font-glyphs (docs/parts/font.md 7, font_review.md): codes 32-127 come from the user font in modes 2 and 4 and in a window; block graphics, user characters and every other code are as without it; FONT 0 gives the ROM glyphs again.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker } from '../lib/p127.mjs';
import { stockPoke } from '../../tools/machine.mjs';

// a font with its own pattern for every code 32-127
const glyph = (c) => [c, c ^ 255, (c * 7) & 255, 0x81, c, 0x18, (c + 1) & 255, 0];
const FONT = Uint8Array.from({ length: 768 }, (_, i) => glyph(32 + (i >> 3))[i & 7]);

export default async function run(ctx) {
  const { bad, is, result } = checker();
  const k = kit(ctx); stockPoke(k.m, 30000, FONT);
  const grab = (lines, rows, cols = 32) => { const r = k.run(lines); is(lines.join(' / ') + ': errors', [r.ce, r.ve], [0, 0]); const o = []; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) o.push(k.cell(y, x).bytes); k.done(); return o; };
  const all = 'FOR i = 32 TO 127 : PRINT CHR$(i); : NEXT i';
  for (const [mode, cols] of [[2, 32], [4, 64]]) {
    const got = grab([`MODE ${mode}`, 'FONT 30000', all], Math.ceil(96 / cols), cols);
    for (let c = 32; c < 128; c++) is(`mode ${mode}: code ${c}`, got[c - 32], glyph(c));
  }
  // the other codes: the same cells with and without the font
  const other = 'FOR i = 1 TO 31 : PRINT CHR$(i); : NEXT i : FOR i = 128 TO 255 : PRINT CHR$(i); : NEXT i';
  is('codes 1-31 and 128-255 are unchanged', grab(['FONT 30000', other], 6), grab(['FONT 0', other], 6));
  const rom = grab(['FONT 0', all], 3);
  is('FONT 0 gives ROM glyphs', [rom[33].some((b) => b !== 0), JSON.stringify(rom[33]) === JSON.stringify(glyph(65))], [true, false]);
  is('FONT 30000 then FONT 0 in one line', grab(['FONT 30000 : FONT 0', all], 3), rom);
  {
    const r = k.run(['FONT 30000', 'WINDOW 1, 2, 2, 8, 3 : WINDOW 1', 'PRINT "Ab~";']);
    is('window', [r.ve, k.cell(2, 2).bytes, k.cell(2, 3).bytes, k.cell(2, 4).bytes], [0, glyph(65), glyph(98), glyph(126)]);
    k.done();
  }
  return result('32-127 from the font in modes 2, 4 and a window; other codes unchanged; FONT 0 restores');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:font-glyphs');
