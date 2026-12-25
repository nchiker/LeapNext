// P3.1 t1:p31-letter: GFX_PRINT_STRING_ATTR over codes 0-255 against the font (read back by the chip picture), block graphics and the spaces; the cell record keeps its attribute.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); K.progScreen(); return { S, m, K }; };   // P4.7a: the narrow driver runs on the program's screen (mode 2), not the editor's
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { S, m, K } = SETUP(ctx);
  // codes 0-255, one GFX_PRINT_STRING_ATTR each (P13.D 2a: GFX_PUTCHAR is removed; code 0 ends the string and draws nothing), 32 to a row on rows 0-7, default attribute
  K.call('GFX_CLS');
  for (let c = 0; c < 256; c++) K.put(String.fromCharCode(c), c >> 5, c & 31, 0x38);
  const rows = chipText(m), img = chipPicture(m);
  for (let c = 32; c < 127; c++) if (rows[c >> 5][c & 31] !== String.fromCharCode(c) && !(c === 32)) bad.push(`code ${c} reads "${rows[c >> 5][c & 31]}"`);
  for (const c of [...Array(32).keys(), 127, ...Array.from({ length: 91 }, (_, i) => 165 + i)]) if (cellOf(img, c >> 5, c & 31).some((b) => b)) bad.push(`code ${c} is not a space`);
  let blocks = 0; for (let c = 129; c < 144; c++) if (cellOf(img, c >> 5, c & 31).some((b) => b)) blocks++;
  if (blocks !== 15) bad.push(`block graphics 129-143: ${blocks} of 15 drawn`);
  for (let c = 0; c < 256; c++) { const r = chipRecord(m, c >> 5, c & 31); if (r.ink !== 0 || r.paper !== 7 || r.flags !== 0) bad.push(`code ${c}: record ${JSON.stringify(r)}`); }
  // UDGs 144-164 (code review finding 8): a pattern poked into UDG_TABLE comes back through the string entry; 165 is a space
  const U = S('UDG_TABLE'); K.call('GFX_CLS');
  const pat = (u) => Array.from({ length: 8 }, (_, k) => (u * 29 + k * 37 + 1) & 255);
  for (let u = 0; u < 21; u++) poke(m, U + u * 8, pat(u));
  for (let u = 0; u < 21; u++) K.put(String.fromCharCode(144 + u), 10 + (u >> 5), u & 31, 0x38);
  const img2 = chipPicture(m); let udg = 0;
  for (let u = 0; u < 21; u++) if (cellOf(img2, 10, u).join() === pat(u).join()) udg++; else bad.push(`UDG ${144 + u}: reads ${cellOf(img2, 10, u).join(' ')}, want ${pat(u).join(' ')}`);
  // LOW_FONT (the inline 32-64 path) against Leap's LOW_CHAR_TABLE: every entry FONT_TABLE + 8 * index
  const home = ctx.file('out/build/leapnext-0.rom'), LF = S('LOW_FONT'), LC = S('LOW_CHAR_TABLE'), FT = S('FONT_TABLE');
  let lowBad = 0; for (let i = 0; i < 33; i++) if ((home[LF + 2 * i] | (home[LF + 2 * i + 1] << 8)) !== FT + 8 * home[LC + i]) lowBad++;
  if (lowBad) bad.push(`LOW_FONT differs from LOW_CHAR_TABLE in ${lowBad} entries`);
  { const off = K.attrsOff(0x38); if (off) bad.push(`records after the UDGs: ${off}`); }
  notes.push(`UDGs 144-164: ${udg} of 21 patterns read back; LOW_FONT equals LOW_CHAR_TABLE for codes 32-64`);
  notes.push('codes 0-255: 32-126 the font, 0-31 127 165-255 spaces, 129-143 block graphics drawn, every record ink 0 paper 7 (all 768 after the UDGs too)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-letter');
