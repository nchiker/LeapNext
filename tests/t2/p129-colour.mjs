// P12.9 t2:p129-colour (docs/parts/P12.9.md 1, 5): a built-in function name before '(' shows in capitals, ink 44, not bold, on settled lines and in LIST; the '$' stays; the typed line is plain and the stored text is unchanged.
import { pathToFileURL } from 'node:url';
import { fileKit, typeKeys, chipWide, editorText } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [];
  const want = (what, got, exp) => { if (got !== exp) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(exp)}`); };
  const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot();
  const keys = (codes) => { typeKeys(m, SY, codes, { maxInstr: 300_000_000 }); F.wait(); };
  // one mark per cell: 0 black, K keyword, S string, F function, '.' a space
  const inks = (row, from, n) => { const w = chipWide(m), t = editorText(m)[row] ?? ''; return Array.from({ length: n }, (_, i) => { const c = from + i; return (t[c] ?? ' ') === ' ' ? '.' : ({ 0: '0', 1: 'K', 2: 'S', 44: 'F' })[w.cell(row, c).ink] ?? '?'; }).join(''); };
  const at = (row, from, text, marks, what = text) => { want(`${what}: text`, (editorText(m)[row] ?? '').slice(from, from + text.length), text); want(`${what}: inks`, inks(row, from, text.length), marks); };
  const first = 'a = abs(2) + left(3) + val(chr$ (65))';
  const wrapped = `print "${'b'.repeat(56)}" + str$(1)`;   // str$ starts at offset 67: the second row
  const long = 'y = int(1)' + '+1'.repeat(36);                 // 64 and more characters after a function name
  F.setProgram([first, wrapped, long, 'a = 1'], { stay: true });
  keys([2, 2, 2, 2, 2, 2, 2, 2]);                      // DOWN to the append line: every stored line is settled
  const listed = (where) => {
    const t = editorText(m), row = (re) => t.findIndex((x) => re.test(x));
    const r = row(/^a = /i);
    at(r, 0, 'a = ABS(2) + left(3) + VAL(CHR$ (65))', '0.0.FFF000.0.0000000.0.FFF0FFFF.00000', `${where} first line`);
    const w = row(/^STR\$\(1\)/);                       // the line wraps at its spaces
    at(w, 0, 'STR$(1)', 'FFFF000', `${where} a wrapped function past column 64`);
    const l = row(/^INT\(1\)/);
    at(l, 0, 'INT(1)+1', 'FFF00000', `${where} long line`);
    want(`${where}: nothing green after the function on the long line`, /F/.test(inks(l, 3, 61) + inks(l + 1, 0, 14)), false);
    return { r };
  };
  const { r } = listed('editor');
  // the plain glyph: the green A is the typed-line A (the append line holds what is typed), not the bold one
  keys([...Buffer.from('A', 'latin1')]);
  { const w = chipWide(m), t = editorText(m), cur = t.findIndex((x) => x === 'A');
    want('typed A found', cur >= 0, true);
    if (cur >= 0) { want('plain glyph', w.cell(r, 4).bytes.join(), w.cell(cur, 0).bytes.join()); want('ink 44', w.cell(r, 4).ink, 44); } }
  keys([...Buffer.from('bs(1)', 'latin1')]);
  { const t = editorText(m), cur = t.findIndex((x) => x === 'Abs(1)'); want('the typed line stays as typed', cur >= 0, true); if (cur >= 0) want('the typed line is plain', inks(cur, 0, 6), '000000'); }
  keys([8, 8, 8, 8, 8, 8]);                            // DELETE: the append line empty again
  // LIST (F2 on an empty line)
  typeKeys(m, SY, [SY.get('KEY_F1') + 1], { maxInstr: 300_000_000 }); F.wait();
  listed('LIST');
  keys([32]);
  // the stored text is unchanged: the cursor on the first line shows it as typed
  keys([SY.get('KEY_PAGE_UP'), 3, 3, 3, 3, 3]);
  { const t = editorText(m); want('the stored text keeps its case', t.some((x) => x === first), true); }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : 'ABS( VAL( CHR$ ( STR$( INT( green (ink 44), capitals, plain glyph, in the editor and in LIST, past column 64 too; left( and the typed line plain; the stored text unchanged' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p129-colour');
