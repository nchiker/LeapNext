// FONT t2:font-same (docs/parts/font.md 7, font_review.md): a font that is a copy of the ROM glyphs gives the same cells (pattern, ink, paper, flags, colours) as no font, in modes 1-6, in a window, with INVERSE, OVER, BRIGHT, FLASH, INK above 7 and across a scroll. This checks the change of path in modes 1-2.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker } from '../lib/p127.mjs';
import { stockPoke } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const { bad, is, result } = checker();
  const k = kit(ctx);
  const rom = new Uint8Array(768);
  {
    k.run(['FONT 0', 'FOR i = 32 TO 127 : PRINT CHR$(i); : NEXT i']);
    for (let i = 0; i < 96; i++) rom.set(k.cell(i >> 5, i & 31).bytes, i * 8);
    k.done();
  }
  stockPoke(k.m, 30000, rom);
  const text = 'FOR i = 32 TO 127 : PRINT CHR$(i); : NEXT i : PRINT';
  const CASES = [
    ['plain', [text]],
    ['colours', ['INK 2 : PAPER 5', text, 'BRIGHT 1 : FLASH 1 : INK 3', 'PRINT "Ag1 ~{|}"', 'INVERSE 1', 'PRINT "Ag1"']],
    ['over', ['PRINT "abcdefgh"', 'OVER 1 : INK 1 : PAPER 6', 'AT 0, 0 : PRINT "ABCD"', 'INVERSE 1 : AT 0, 4 : PRINT "xy"']],
    ['high colours', ['INK 12 : PAPER 9', text]],
    ['scroll', ['FOR i = 1 TO 56 : PRINT "row "; i : NEXT i']],
    ['wrap at a position', ['AT 3, 28 : PRINT "wrapping text";', 'AT 30, 70 : PRINT "off";']],
    ['window', ['WINDOW 1, 1, 1, 9, 4 : WINDOW 1 : CLS', 'INK 1 : PAPER 6', text, 'OVER 1 : PRINT "Zq";']],
  ];
  const picture = (mode, font, lines) => {
    const r = k.run([`MODE ${mode}`, font, ...lines]);
    const cols = mode >= 3 ? 64 : 32, rows = mode >= 5 ? 48 : 24, o = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const c = k.cell(y, x); o.push(JSON.stringify([c.bytes, c.ink, c.paper, c.flags, c.paperPx, c.inkPx])); }
    const res = { o, e: [r.ce, r.ve], cols };
    k.done();
    return res;
  };
  let n = 0;
  for (const mode of [1, 2, 3, 4, 5, 6]) for (const [name, lines] of CASES) {
    if (mode >= 3 && name !== 'plain' && name !== 'window' && name !== 'colours') continue;   // modes 3-6 take the wide path either way
    const a = picture(mode, 'FONT 0', lines), b = picture(mode, 'FONT 30000', lines);
    is(`mode ${mode} ${name}: errors`, [a.e, b.e], [[0, 0], [0, 0]]);
    const at = a.o.findIndex((c, i) => c !== b.o[i]);
    if (at >= 0) bad.push(`mode ${mode} ${name}: row ${Math.floor(at / a.cols)} col ${at % a.cols}: ${b.o[at]} with the font, ${a.o[at]} without`);
    n++;
  }
  return result(`${n} pictures equal with and without a copy of the ROM font`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:font-same');
