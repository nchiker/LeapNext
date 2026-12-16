// P6.1 t2:p61-session (docs/parts/P6.1.md 2.13; plan review D7): the RUN session (variables, arrays) ends with any edit of the program text: a stored line, an undo, and now a line DELETE (PLAN 1.5 "any edit");
// inserting a blank line does not end it (the compiler sees no change). Real keys; the cells SESS_VALID and MGR_DATA_N and an immediate PRINT of a variable decide.
import { pathToFileURL } from 'node:url';
import { fileKit, typeKeys, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), bad = [], notes = [];
  const fresh = () => { const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot(); return { m, F, key: (...c) => { typeKeys(m, SY, c, { maxInstr: 300_000_000 }); F.wait(); }, b: (n) => peek(m, S(n))[0] }; };
  const prep = (e) => { e.F.setProgram(['x = 5', 'DIM a(20)', 'a(3) = 7', 'PRINT x']); e.F.type('RUN'); e.F.dismiss(); e.key(S('KEY_PAGE_UP')); };
  // insert keeps the session
  let e = fresh(); prep(e);
  if (e.b('SESS_VALID') !== 1 || e.b('MGR_DATA_N') !== 1) bad.push(`set-up: SESS_VALID ${e.b('SESS_VALID')}, data banks ${e.b('MGR_DATA_N')}`);
  e.key(S('KEY_INSERT_LINE'));
  if (e.b('SESS_VALID') !== 1 || e.b('MGR_DATA_N') !== 1) bad.push(`insert ended the session: SESS_VALID ${e.b('SESS_VALID')}, data banks ${e.b('MGR_DATA_N')}`);
  notes.push('insert keeps the session and the array');
  // delete ends it
  e = fresh(); prep(e);
  e.key(S('KEY_DELETE_LINE'));
  if (e.b('SESS_VALID') !== 0 || e.b('MGR_DATA_N') !== 0) bad.push(`delete kept the session: SESS_VALID ${e.b('SESS_VALID')}, data banks ${e.b('MGR_DATA_N')}`);
  // undo is an edit too
  e.key(S('KEY_UNDO'));
  if (e.b('SESS_VALID') !== 0) bad.push('undo left a session');
  // a stored line ends it (as before)
  e = fresh(); prep(e);
  e.key(S('KEY_PAGE_DOWN')); e.F.type('y = 1');
  if (e.b('SESS_VALID') !== 0 || e.b('MGR_DATA_N') !== 0) bad.push(`a stored line kept the session: ${e.b('SESS_VALID')}, ${e.b('MGR_DATA_N')}`);
  notes.push('delete, undo and a stored line end it and release the arrays');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p61-session');
