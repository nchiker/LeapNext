// FONT t2:font-range (docs/parts/font.md 7, font_review.md): 16384 and 40192 are accepted; every other address but 0 gives error 15 and leaves the font, its bytes and the slots as they were, also when trapped with a window open.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker } from '../lib/p127.mjs';
import { stockPoke, stockPeek, peek, slotState } from '../../tools/machine.mjs';

// a font with its own pattern for every code 32-127
const glyph = (c) => [c, c ^ 255, (c * 7) & 255, 0x81, c, 0x18, (c + 1) & 255, 0];
const FONT = Uint8Array.from({ length: 768 }, (_, i) => glyph(32 + (i >> 3))[i & 7]);

export default async function run(ctx) {
  const { bad, is, result } = checker();
  const k = kit(ctx), m = k.m, R = k.S('RAM_FONT');
  const buf = () => Array.from(peek(m, R, 768)), on = () => k.byte('TXT_FONT');
  const shadows = () => { const sl = slotState(m).slots; return [0, 1, 2].map((i) => [m.memory.ram[k.S('WIN_SH') + i], sl[2 + i]]); };
  for (const a of [16384, 40192]) {
    stockPoke(m, a, FONT);
    const r = k.run([`FONT ${a}`]);
    is(`FONT ${a}`, [r.ce, r.ve, on(), buf()], [0, 0, 1, [...stockPeek(m, a, 768)]]);
    k.done();
  }
  stockPoke(m, 30000, FONT);
  for (const a of [1, 16383, 40193, 40960, 61824, 65280, 65535, 65536, -1]) {
    k.run(['FONT 30000']); k.done();
    const r = k.exec([`FONT ${a}`]);
    is(`FONT ${a}`, [r.ce, r.ve, on(), buf()], [0, 15, 1, [...FONT]]);
  }
  { const r = k.exec(['FONT 0', 'FONT 1']); is('a refused FONT leaves it off', [r.ve, on()], [15, 0]); }
  {
    const r = k.run(['FONT 30000', 'WINDOW 1, 2, 2, 8, 3 : WINDOW 1', 'WHEN ERROR c, n', 'FONT 40193', 'ELSE', 'PRINT c', 'END WHEN', 'PRINT "A";']);
    is('a trapped error 15', [r.ve, on(), buf(), k.byte('UW_CUR'), k.cell(2, 2).bytes, k.cell(3, 2).bytes, shadows().filter(([a, b]) => a !== b)], [0, 1, [...FONT], 1, glyph(49), glyph(65), []]);
    k.done();
  }
  return result('16384 and 40192 accepted; 9 addresses give error 15 with the font, its bytes and the window as they were');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:font-range');
