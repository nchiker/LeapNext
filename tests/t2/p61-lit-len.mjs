// P6.1 t2:p61-lit-len (docs/parts/P6.1.md 2.12; plan review H2, D8; the P5.4 12b carry): the compiler's reader copies at most 255 text characters of a record; a record over that (a corrupt block, or a P6.6 image) raises compile
// error 70 and the compile stops, with the refill still putting slot 3 back. Planted records (tools/srcstore.mjs putRaw): a 256-, a 300- and a 1,000-character record as the first record (the known edge: the priming refill runs
// before COMPILER_INIT, which must not clear the error), as a middle record and as the last; a record of exactly 255 characters is not an error (control); the chunk buffer never holds more than 264 B, the editor's 256 B buffers are not overrun by the failing line (the machine's end-of-unit invariant) and slot 3 shows the pool pair afterwards.
import { pathToFileURL } from 'node:url';
import { fileKit, peek, slotState } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';
import * as ss from '../../tools/srcstore.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), bad = [], notes = [];
  const cases = [
    ['256 first', [ss.rawRecord('REM ' + 'a'.repeat(252))], 70],
    ['300 first', [ss.rawRecord('REM ' + 'a'.repeat(296))], 70],
    ['1000 first', [ss.rawRecord('REM ' + 'a'.repeat(996))], 70],
    ['256 in the middle', [ss.rawRecord('x = 1'), ss.rawRecord('REM ' + 'a'.repeat(252)), ss.rawRecord('y = 2')], 70],
    ['256 last', [ss.rawRecord('x = 1'), ss.rawRecord('y = 2'), ss.rawRecord('REM ' + 'b'.repeat(252))], 70],
    ['255 first (control)', [ss.rawRecord('REM ' + 'a'.repeat(251)), ss.rawRecord('x = 1')], 0],
    ['255 last (control)', [ss.rawRecord('x = 1'), ss.rawRecord('REM ' + 'a'.repeat(251))], 0],
  ];
  for (const [name, recs, want] of cases) {
    const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot();
    ss.putRaw(m, S, recs);
    F.type('RUN'); if (/ERROR/.test(F.row23())) F.dismiss();
    const ce = peek(m, S('COMPILE_ERROR_CODE'))[0];
    if (ce !== want) bad.push(`${name}: compile error ${ce}, want ${want}`);
    const fp = peek(m, S('CHUNK_FILL_PTR'), 2), fill = fp[0] | (fp[1] << 8);
    if (fill - S('CHUNK_BUF') > 264) bad.push(`${name}: the chunk buffer holds ${fill - S('CHUNK_BUF')} B (CHUNK_SIZE 264)`);
    const sl = slotState(m).slots;
    if (sl[3] !== peek(m, S('WIN_POOL_HI'))[0] || sl[2] !== peek(m, S('WIN_POOL_LO'))[0]) bad.push(`${name}: slots 2,3 show ${sl[2]},${sl[3]}, not the pool pair`);
    if (want === 70 && /LINE|ERROR|MEMORY/.test(F.rows()[23] ?? '') === false) notes.push(`${name}: no message row`);
    notes.push(`${name}: error ${ce}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.filter((n) => !/no message/.test(n)).join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p61-lit-len');
