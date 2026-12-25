// P3.1 t1:p31-bold: the widened glyph equals the font widened by or (a >> 1).
// P13.D: the slot-0 bold cell drawer (TXT_CELL_B) went with the box code; the one bold path left is the editor's keyword bold (bank 4, B4_E_ED_ROW, mode 4). So a keyword span is planted over A-Z typed in lower case:
// each cell must be the ROM font's capital widened by v | (v >> 1); a letter outside the span stays plain.
import { pathToFileURL } from 'node:url';
import { textKit, chipWide, poke, readMapped } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const STUB = 0xF980, entry = S('B4_E_ED_ROW') ?? 0x3FF9;
  poke(m, STUB, [0xF7, 4, entry & 255, entry >> 8, 0xC9]);                 // rst $30 / DB 4 / DW the entry / ret
  K.call('GFX_CLS');
  const glyph = (c) => { const g = K.call('TXT_GLYPH', { a: c.charCodeAt(0) }); return [...readMapped(m, (g.h << 8) | g.l, 8)]; };
  const widen = (v) => v | (v >> 1);
  const lower = 'abcdefghijklmnopqrstuvwxyz', want = [...lower].map((c) => glyph(c.toUpperCase()).map(widen)), plain = glyph('q');
  poke(m, S('KW_SPAN_COUNT'), [1]); poke(m, S('KW_SPAN_TABLE'), [0, 26]);
  poke(m, K.STR, [...Buffer.from(lower + ' q', 'latin1'), 0]);
  K.call(STUB, { h: K.STR >> 8, l: K.STR & 255, b: 5, c: 28, d: 0, e: 1 });   // row 5, 28 characters from offset 0, keywords on
  const w = chipWide(m);
  want.forEach((p, col) => { const got = [...w.cell(5, col).bytes]; if (!p.some((v) => v)) bad.push(`${lower[col]}: the font glyph is empty`); if (got.join() !== p.join()) bad.push(`${lower[col]}: ${got.join()} want ${p.join()}`); });
  const out = [...w.cell(5, 27).bytes];
  if (out.join() !== plain.join()) bad.push(`q outside the span: ${out.join()} want the plain glyph ${plain.join()}`);
  if (plain.join() === plain.map(widen).join()) bad.push('the plain control cannot tell bold from plain');
  notes.push('A-Z typed in lower case inside a keyword span: each the ROM font capital widened by v | (v >> 1); q outside the span plain');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-bold');
