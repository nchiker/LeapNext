// P4.7a t1:p47a-row: B4_E_ED_ROW draws one wrapped editor row in mode 4: plain across columns 0-63, length 0 (nothing), bold keywords (upper case, widened glyph) by the row's offset in the line, ink 0 on paper 7, spaces not drawn.
import { pathToFileURL } from 'node:url';
import { textKit, editorText, chipWide, poke, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const STUB = 0xF980, entry = S('B4_E_ED_ROW') ?? 0x3FF9;
  poke(m, STUB, [0xF7, 4, entry & 255, entry >> 8, 0xC9]);                 // rst $30 / DB 4 / DW the entry / ret
  const row = (text, r, len, ofs = 0, bold = 0) => { poke(m, K.STR, [...Buffer.from(text, 'latin1'), 0]); K.call(STUB, { h: K.STR >> 8, l: K.STR & 255, b: r, c: len, d: ofs, e: bold }); };
  K.call('GFX_CLS');
  const full = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ012345abcdefghijklmnopqrstuvwxyz6789+-';
  row(full, 5, 64);
  let t = editorText(m);
  if (full.length !== 64 || t[5] !== full) bad.push(`64 characters: row 5 reads "${t[5]}"`);
  if (t[4] !== '' || t[6] !== '') bad.push('a neighbouring row was written');
  for (const col of [0, 31, 32, 63]) { const c = chipWide(m).cell(5, col); if (c.ink !== 0 || c.paper !== 7 || c.flags !== 0) bad.push(`column ${col}: ink ${c.ink} paper ${c.paper} flags ${c.flags}`); }
  row('ZZZZ', 7, 0);
  if (editorText(m)[7] !== '') bad.push('length 0 drew something');
  row('A B', 8, 3); row('qqq', 9, 3); row('   ', 9, 3);
  t = editorText(m);
  if (t[8] !== 'A B' || t[9] !== 'qqq') bad.push(`spaces: rows 8, 9 read "${t[8]}", "${t[9]}" (a space is not drawn: the caller clears first)`);
  // bold: a span at offset 40, length 5 of the line; the row starts at offset 38 and is drawn at column 0
  poke(m, S('KW_SPAN_COUNT'), [1]); poke(m, S('KW_SPAN_TABLE'), [40, 5]);
  row('x print y', 10, 9, 38, 1);                                          // offsets 40-44 = "print"
  row('X PRINT Y', 11, 9, 0, 0);
  const w = chipWide(m);
  for (let col = 0; col < 9; col++) {
    const b = w.cell(10, col).bytes, p = w.cell(11, col).bytes, inSpan = col >= 2 && col <= 6;
    const want = inSpan ? p.map((v) => v | (v >> 1)) : null;
    if (inSpan && b.join() !== want.join()) bad.push(`column ${col}: not the widened upper-case glyph`);
  }
  if (w.cell(10, 0).bytes.join() === w.cell(11, 0).bytes.join()) bad.push('column 0 (outside the span) was upper-cased');
  notes.push('64 characters drawn to column 63 in ink 0 on paper 7; length 0 draws nothing; spaces not drawn; a keyword span by offset is upper case and widened, the rest of the row plain');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p47a-row');
