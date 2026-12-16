// P4.7b t2:p47b-page (docs/parts/P4.7b.md 2.2): Shift+up/down page 20 lines through 60 lines of mixed height, clamped to the first line and the append line; an uncommitted edit is kept (on a line and on the append line);
// PROGRAM FULL keeps the cursor and the typed line.
import { pathToFileURL } from 'node:url';
import { fileKit, typeKeys, runInterrupts, pressKeys, nativeKey, peek, w16 } from '../../tools/machine.mjs';
import { fullProgram } from '../lib/p61.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], notes = [], S = (n) => SY.get(n);
  const want = (what, got, exp) => { if (got !== exp) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(exp)}`); };
  const session = (lines) => {
    const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot(); F.setProgram(lines, { stay: true });
    const keys = (codes) => { typeKeys(m, SY, codes, { maxInstr: 200_000_000 }); F.wait(); };
    const up = () => keys([S('KEY_PAGE_UP')]), down = () => keys([S('KEY_PAGE_DOWN')]);
    const buf = () => { const b = Buffer.from(peek(m, S('EDIT_LINE_BUF'), 256)); return b.subarray(0, b.indexOf(0)).toString('latin1'); };
    const status = () => F.rows()[23].split('  ')[0];
    const stored = () => { const out = [], p = Buffer.from(F.prog()); for (let i = 0; i < p.length;) { const n = p[i] | (p[i + 1] << 8); out.push(p.subarray(i + 2, i + 1 + n).toString('latin1')); i += 2 + n; } return out; };
    return { m, F, keys, up, down, buf, status, stored };
  };
  const line = (i) => (i % 3 === 0 ? `n${i} = 1 : ${'w'.repeat(70)}` : `n${i} = ${i}`);
  const lines = Array.from({ length: 60 }, (_, i) => line(i + 1));
  let e = session(lines);
  // one real Shift+DOWN, the rest by code
  pressKeys(e.m, [[0, 0]], true); nativeKey(e.m, 3, true); runInterrupts(e.m, 3); nativeKey(e.m, 3, false); pressKeys(e.m, [[0, 0]], false); e.F.wait();
  const at = (what, n, total = 60) => { want(`${what}: status`, e.status(), `LINE ${n}/${total}`); want(`${what}: buffer`, e.buf(), n > total ? '' : e.stored()[n - 1]); const rows = e.F.rows(); if (n <= total && !rows.some((r) => r.startsWith(e.stored()[n - 1].slice(0, 9)))) bad.push(`${what}: line ${n} is not on the screen`); want(`${what}: cursor offset`, w16(e.m, S('EDIT_BUF_OFFSET')), 0); };
  at('Shift+DOWN (real keys)', 21);
  e.down(); at('page down', 41);
  e.down(); at('page down to the append line', 61);
  e.down(); at('page down at the end', 61);
  e.up(); at('page up', 41);
  e.up(); at('page up', 21);
  e.up(); at('page up to the first line', 1);
  e.up(); at('page up at the top', 1);
  want('paging changes no line', JSON.stringify(e.stored()), JSON.stringify(lines));
  e.keys([0x7A]); e.down(); at('page down after an edit', 21);
  want('the edit was kept', e.stored()[0], `z${lines[0]}`); want('and no other line changed', JSON.stringify(e.stored().slice(1)), JSON.stringify(lines.slice(1)));
  e.down(); e.down(); at('to the append line again', 61);
  e.keys([...Buffer.from('tail = 1', 'latin1')]); e.up();
  want('the append line was stored', e.stored()[60], 'tail = 1'); at('page up from the append line', 42, 61);
  // PROGRAM FULL (P6.1): every block the manager gives is in the chain and the first is exactly full (tests/lib/p61.mjs fullProgram)
  const full = fullProgram();
  e = session(full);
  e.down(); e.up(); want('full program: at line 1', e.status(), `LINE 1/${full.length}`);
  e.keys([...Buffer.from('zzzzz', 'latin1')]);
  e.down(); want('PROGRAM FULL: message', e.F.rows()[23].trim(), 'PROGRAM FULL');
  e.keys([32]);
  want('PROGRAM FULL: the cursor did not move', e.status(), `LINE 1/${full.length}`); want('PROGRAM FULL: the typed line is kept', e.buf(), `zzzzz${'f'.repeat(50)}`);
  want('PROGRAM FULL: the stored line unchanged', e.stored()[0], 'f'.repeat(50));
  notes.push('60 lines: page down 21, 41, 61 (append), clamp; page up 41, 21, 1, clamp; edits on a line and on the append line kept; PROGRAM FULL keeps cursor and line');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p47b-page');
