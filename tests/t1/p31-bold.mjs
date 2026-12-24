// P3.1 t1:p31-bold: the widened glyph equals the font widened by or (a >> 1).
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); K.progScreen(); return { S, m, K }; };   // P4.7a: the narrow driver runs on the program's screen (mode 2), not the editor's
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m, K } = SETUP(ctx);
  K.call('GFX_CLS');
  const widen = (v) => (v | (v >> 1) | ((v & 1) << 7)) & 255;   // Leap's rrca / or c: bit 0 wraps into bit 7 (harmless for the font, whose bit 0 is 0)
  const codes = [65, 87, 109, 48, 59, 33, 126, 32, 129, 143];
  // P13.D 2a: GFX_PUTCHAR and GFX_PUTCHAR_BOLD are removed. Plain glyphs by GFX_PRINT_STRING_ATTR; bold by the slot-0 cell drawer TXT_CELL_B with NZ (F = 0), its only bold path.
  codes.forEach((c, i) => { K.put(String.fromCharCode(c), 4, i, 0x38); const g = K.call('TXT_GLYPH', { a: c }); K.call('TXT_CELL_B', { h: g.h, l: g.l, b: 5, c: i, f: 0 }); });
  const img = chipPicture(m);
  codes.forEach((c, i) => { const p = cellOf(img, 4, i), q = cellOf(img, 5, i); p.forEach((v, k) => { if (q[k] !== widen(v)) bad.push(`code ${c} line ${k}: bold $${q[k].toString(16)}, want $${widen(v).toString(16)}`); }); });
  if (K.i1()) bad.push(`I1 ${K.i1()}`);
  notes.push(`${codes.length} glyphs: the bold pattern is the plain one rotated right by one (as Leap's rrca) and or-ed with itself, line by line`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-bold');
