// P6.1 t2:p61-undo-255 (docs/parts/P6.1.md 7; plan review L-list "V2_NAV_UNDO runtime check"): Shift+EDIT puts back a deleted line of 255 characters (the undo copy is 258 B, UNDO_MAX) at the first line, in the middle,
// at the end, and across a block edge, and the store equals its model after each key; a line of 255 characters whose neighbours are 255 too does not need a merge to come back (an undo is an insert: a split is allowed).
import { pathToFileURL } from 'node:url';
import { fileKit, typeKeys } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';
import * as ss from '../../tools/srcstore.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), bad = [], notes = [];
  const u = (i, len = 255) => ('REM ' + String(i).padStart(3, '0')).padEnd(len, 'x');
  const fresh = (program) => { const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot(); F.setProgram(program, { stay: true });
    const key = (...c) => { typeKeys(m, SY, c, { maxInstr: 400_000_000 }); F.wait(); };
    const idx = () => peek2(m, 'CUR_EDIT_INDEX');
    const to = (i) => { for (let g = 0; g < 500 && idx() !== i; g++) key(S(idx() < i ? 'KEY_CURSOR_DOWN' : 'KEY_CURSOR_UP')); };
    return { m, F, key, to, lines: () => ss.readLines(m, S), idx }; };
  const peek2 = (m, n) => m.memory.ram[S(n)] | (m.memory.ram[S(n) + 1] << 8);
  const want = (what, got, exp) => { if (JSON.stringify(got) !== JSON.stringify(exp)) bad.push(`${what}: ${JSON.stringify(got).slice(0, 100)}, want ${JSON.stringify(exp).slice(0, 100)}`); };
  const base = Array.from({ length: 36 }, (_, i) => u(i));   // two blocks (31 + 5)
  for (const [name, at] of [['first line', 0], ['middle', 10], ['last line of block 0', 30], ['first line of block 1', 31], ['last line', 35]]) {
    const e = fresh(base); e.to(at); e.key(S('KEY_DELETE_LINE'));
    const model = base.slice(); model.splice(at, 1); want(`${name}: after the delete`, e.lines(), model);
    e.key(S('KEY_UNDO')); want(`${name}: after UNDO`, e.lines(), base);
    const ch = ss.chain(e.m, S); for (let i = 1; i < ch.headers.length; i++) if (ch.headers[i - 1].used + ch.headers[i].used <= 7926) bad.push(`${name}: pair invariant broken`);
    e.key(S('KEY_UNDO')); want(`${name}: a second UNDO does nothing`, e.lines(), base);
  }
  notes.push('a deleted 255-character line comes back from the first, a middle, a block-edge and the last position; one level');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p61-undo-255');
