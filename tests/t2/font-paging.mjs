// FONT t2:font-paging (docs/parts/font.md 7, font_review.md): FONT and PRINT inside a loop that writes and reads a large array, in a program that runs from a second code bank, with a tune playing: the sums, the font, the tune and the window shadows are right.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker } from '../lib/p127.mjs';
import { stockPoke, peek, slotState } from '../../tools/machine.mjs';

// a font with its own pattern for every code 32-127
const glyph = (c) => [c, c ^ 255, (c * 7) & 255, 0x81, c, 0x18, (c + 1) & 255, 0];
const FONT = Uint8Array.from({ length: 768 }, (_, i) => glyph(32 + (i >> 3))[i & 7]);

export default async function run(ctx) {
  const { bad, is, result } = checker();
  const k = kit(ctx), m = k.m, R = k.S('RAM_FONT');
  const inverted = Uint8Array.from(FONT, (b) => b ^ 255);
  stockPoke(m, 30000, FONT); stockPoke(m, 31000, inverted);
  const fill = Array.from({ length: 3600 }, () => 'f = f + 1');
  const r = k.run(['f = 0', 'PLAY "T60 cdefgab cdefgab cdefgab cdefgab cdefgab cdefgab))"', ...fill,
    'DIM a(6000)', 'FOR i = 0 TO 6000 : a(i) = i : NEXT i', 's = 0',
    'FOR i = 0 TO 6000 STEP 100', 'FONT 31000', 's = s + a(i)', 'FONT 30000', 's = s + a(6000 - i)', 'PRINT AT 1, 0; "A";', 'NEXT i',
    'PRINT AT 0, 0; "A"; f', 'p = PLAY()', 'PRINT AT 2, 0; p']);
  const sl = slotState(m).slots;
  is('errors, second code bank', [r.ce, r.ve, k.byte('CODE_NB') >= 1], [0, 0, true]);
  is('the font is the last one set', [k.byte('TXT_FONT'), [...peek(m, R, 768)]], [1, [...FONT]]);
  is('glyphs', [k.cell(0, 0).bytes, k.cell(1, 0).bytes, k.cell(0, 1).bytes], [glyph(65), glyph(65), glyph(51)]);
  is('the tune still plays', [k.byte('PL_ON') !== 0, k.cell(2, 0).bytes], [true, glyph(49)]);
  is('slots 2-4 equal the shadows', [0, 1, 2].filter((i) => m.memory.ram[k.S('WIN_SH') + i] !== sl[2 + i]), []);
  k.done();
  const s = k.run(['FONT 0', 'PRINT s']);
  is('the sum', [s.ve, k.screen()[0]], [0, String(61 * 6000)]);
  k.done();
  return result('FONT in a loop over a 6001-element array from a second code bank with PLAY on: sum, font, glyphs, tune and shadows right');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:font-paging');
