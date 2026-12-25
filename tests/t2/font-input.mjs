// FONT t2:font-input (docs/parts/font.md, code review): with a font set, INPUT's echo and DELETE's blank and the FILES listing use it (the manual's promise). Control: a ROM whose VM_SETX ignores TXT_FONT shows none of the three in the font.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker, diskHost } from '../lib/p127.mjs';
import { stockPoke, typeKeys } from '../../tools/machine.mjs';

// a font with its own pattern for every code 32-127 (the space is not blank, so DELETE's blank shows which font printed it)
const glyph = (c) => [c, c ^ 255, (c * 7) & 255, 0x81, c, 0x18, (c + 1) & 255, 0];
const FONT = Uint8Array.from({ length: 768 }, (_, i) => glyph(32 + (i >> 3))[i & 7]);
const CODE = new Map(Array.from({ length: 96 }, (_, i) => [String(glyph(32 + i)), String.fromCharCode(32 + i)]));

export default async function run(ctx) {
  const { bad, is, result } = checker();
  const session = (patch) => {
    const k = kit(ctx, { patch, disk: diskHost({ files: { 'ABC.TXT': new Uint8Array(5) } }) }), m = k.m;
    stockPoke(m, 30000, FONT);
    const keys = (codes) => { typeKeys(m, k.SY, codes, { maxInstr: 600_000_000 }); k.F.wait(); };
    const run_ = (lines) => { k.prog(lines); keys([...Buffer.from('RUN', 'latin1'), 13]); };
    // the cells of one row read back through the font: a cell that is not one of its glyphs is '.'
    const row = (y, n) => Array.from({ length: n }, (_, x) => CODE.get(String(k.cell(y, x).bytes)) ?? '.').join('');
    const input = () => {
      run_(['FONT 30000', 'INPUT a$', 'AT 2, 0 : PRINT a$;', 'INPUT b$']);
      keys([...Buffer.from('Ab', 'latin1')]); const echo = row(0, 3);
      keys([k.S('KEY_DELETE')]); const del = row(0, 2);
      keys([13]); const got = row(2, 1);
      const e = k.ve();
      keys([13]); k.end();
      return { echo: echo.slice(0, 2), del, got, e };
    };
    const files = () => { run_(['FONT 30000', 'FILES']); const r = [row(0, 3), k.ve()]; k.F.dismiss(); k.end(); return r; };
    return { input, files };
  };
  const s = session();
  is('INPUT: the echo, DELETE (the second cell is the font\'s space) and the value', s.input(), { echo: 'Ab', del: 'A ', got: 'A', e: 0 });
  is('FILES: the name', s.files(), ['ABC', 0]);
  {
    const c = session((banks, home, x, S) => {
      const f = S('TXT_FONT'), pat = [0x21, f & 255, f >> 8, 0xB6];
      const at = home.findIndex((_, i) => pat.every((b, j) => home[i + j] === b));
      if (at < 0) throw new Error('mutant pattern not found');
      home.fill(0, at, at + 4);
    });
    const i = c.input(), f = c.files();
    if (i.echo === 'Ab' || i.del === 'A ' || f[0] === 'ABC') bad.push(`control: without the font in VM_SETX the unit still reads it: ${JSON.stringify([i, f])}`);
  }
  return result('INPUT echo, DELETE and FILES print in the set font; control seen');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:font-input');
