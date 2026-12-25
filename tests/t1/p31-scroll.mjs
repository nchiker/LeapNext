// P3.1 t1:p31-scroll: the 24-row scroll: text and records follow, the bottom row is cleared to $38 (also after CLS: PAPER 2), all 768 records compared before and after.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks,  } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); K.progScreen(); return { S, m, K }; };   // P4.7a: the narrow driver runs on the program's screen (mode 2), not the editor's
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m, K } = SETUP(ctx);
  const text = (r) => `ROW${String(r).padStart(2, '0')}`;
  const fill = (a) => { K.call('GFX_CLS_ATTR', { a }); for (let r = 0; r < 24; r++) K.put(text(r), r, 0, 0x16 + (r & 1) * 8); };
  fill(0x38);
  const before = Array.from({ length: 24 }, (_, r) => chipRecord(m, r, 0));
  const first0 = K.attrs();
  { const off = K.attrsOff((i) => ((i & 31) < 5 ? 0x16 + ((i >> 5) & 1) * 8 : 0x38)); if (off) bad.push(`all records before the scroll: ${off}`); }
  const rep = K.call('GFX_SCROLL_OUTPUT_UP'), t = chipText(m);
  for (let r = 0; r < 23; r++) if (!t[r].startsWith(text(r + 1))) bad.push(`row ${r}: "${t[r].slice(0, 6)}", want ${text(r + 1)}`);
  if (t[23].trim() !== '') bad.push(`row 23 is not cleared: "${t[23]}"`);
  for (let r = 0; r < 23; r++) if (JSON.stringify(chipRecord(m, r, 0)) !== JSON.stringify(before[r + 1])) bad.push(`row ${r}: the records did not follow the scroll`);
  const last = chipRecord(m, 23, 5); if ((last.ink & 7) !== 0 || (last.paper & 7) !== 7 || last.flags !== 0) bad.push(`the cleared row reads ${JSON.stringify(last)}, want ink 0 paper 7`);
  { const off = K.attrsOff((i) => (i < 736 ? first0[i + 32] : 0x38)); if (off) bad.push(`all records after the scroll: ${off}`); }
  // after CLS with PAPER 2 the window record must be rewritten: the cleared row is still $38
  K.call('GFX_CLS_ATTR', { a: 0x10 }); K.put('KEEP', 22, 0, 0x10); K.call('GFX_SCROLL_OUTPUT_UP');
  const c2 = chipRecord(m, 23, 5), k2 = chipRecord(m, 21, 0);
  if ((c2.paper & 7) !== 7 || (c2.ink & 7) !== 0) bad.push(`after CLS with PAPER 2 the cleared row reads ${JSON.stringify(c2)}`);
  if ((k2.paper & 7) !== 2 || chipText(m)[21].slice(0, 4) !== 'KEEP') bad.push('after CLS with PAPER 2 the scrolled rows lost their records or text');
  // every cell its own attribute, the whole 768 (code review M5a/M5b: a move or bottom fill short by one cell): after one scroll the records are the old ones shifted up a row and row 23 is the default
  K.call('GFX_CLS');
  for (let i = 0; i < 768; i++) K.put('#', i >> 5, i & 31, (i * 5 + 1) & 255);
  // (the last letter, at 23,31, filled its row, so the screen has already scrolled once)
  { const off = K.attrsOff((i) => (i < 736 ? ((i + 32) * 5 + 1) & 255 : 0x38)); if (off) bad.push(`768 distinct attributes, before the scroll: ${off}`); }
  K.call('GFX_SCROLL_OUTPUT_UP');
  { const off = K.attrsOff((i) => (i < 704 ? ((i + 64) * 5 + 1) & 255 : 0x38)); if (off) bad.push(`768 distinct attributes, after the scroll: ${off}`); }
  notes.push(`24-row scroll in ${Math.round(rep.ticks / 8)} T: rows and records follow, row 23 cleared to ink 0 paper 7 (also after CLS with PAPER 2), all 768 records before and after`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-scroll');
