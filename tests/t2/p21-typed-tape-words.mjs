// P2.1 (plan review finding 5): a typed SAVE / LOAD / VERIFY is not a command any more (V2_DISPATCH no longer matches it, so the editor stores the line as program text).
// Per line, on a fresh full machine, typed with typeKeys: (1) the line is stored (PROG_END grows by len + 3); (2) NEW clears the program; (3) typed again, RUN stops at the
// compile error with its message (2 for the quoted forms, 64 for the bare word) and no runtime error. [After a RUN error the editor puts the cursor in the bad line, so NEW is typed before RUN.]
// P2.1 code review finding 2: also the join the part edited in V2_DISPATCH: after the SAVE/LOAD/VERIFY matches left, `.not_new` falls into the `:` test, so on one fresh
// machine a typed `:PRINT 7*6` must run as an immediate statement (nothing stored, row 0 shows 42), and a stored line must still be stored and shown by LIST.
// Lifetime: P2.5 gives SAVE/LOAD/VERIFY back as commands on c:; its note replaces this unit.
import { pathToFileURL } from 'node:url';
import { typeKeys, runUntil, peek, screenText } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const CASES = [['SAVE "A"', 2], ['LOAD "A"', 2], ['VERIFY "A"', 2], ['LOAD "X" CODE 30720', 2], ['SAVE "A" ALL', 2], ['SAVE', 64]];   // [line, compile error at RUN]
const w16 = (m, a) => { const [l, h] = peek(m, a, 2); return l | (h << 8); };

export default async function run(ctx) {
  const S = ctx.syms('build-exrom', 'build-home'), iok = S.get('IO_READ_KEY'), start = S.get('PROG_AREA_START'), problems = [], seen = [];
  const keys = (s) => [...Buffer.from(s, 'latin1'), 13];
  for (const [line, ce] of CASES) {
    const m = ctx.machine('full', { images: 'build' });
    const type = (s) => { typeKeys(m, S, keys(s), { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
    if (runUntil(m, [iok], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('boot did not reach IO_READ_KEY');
    const end = () => w16(m, S.get('PROG_END'));
    if (end() !== start) problems.push(`${line}: the program is not empty at boot`);
    type(line);
    if (end() !== start + line.length + 3) problems.push(`${line}: PROG_END is $${end().toString(16)}, expected $${(start + line.length + 3).toString(16)} (the line is not stored as text)`);
    type('NEW');
    if (end() !== start) problems.push(`${line}: NEW left PROG_END at $${end().toString(16)}, not $${start.toString(16)}`);
    type(line); type('RUN');
    const got = peek(m, S.get('COMPILE_ERROR_CODE'))[0], ve = peek(m, S.get('VM_ERROR_CODE'))[0], text = screenText(m).join('\n');
    if (got !== ce) problems.push(`${line}: RUN gave compile error ${got}, expected ${ce}`);
    if (ve !== 0) problems.push(`${line}: runtime error ${ve} after the compile error`);
    if (!(ce === 2 ? /SYNTAX ERROR 2/.test(text) : /UNEXPECTED/.test(text))) problems.push(`${line}: the screen does not show the message`);
    seen.push(`${line} -> ${ce}`);
  }
  // the dispatcher join: an immediate statement (`:`) is run, not stored; a plain line is stored; LIST shows it
  {
    const m = ctx.machine('full', { images: 'build' }), row = (t) => screenText(m).some((r) => r.trim() === t);
    const type = (s) => { typeKeys(m, S, keys(s), { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
    if (runUntil(m, [iok], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('boot did not reach IO_READ_KEY');
    const end = () => w16(m, S.get('PROG_END'));
    type(':PRINT 7*6');
    if (end() !== start) problems.push(`:PRINT 7*6: PROG_END is $${end().toString(16)}, the immediate statement was stored (expected $${start.toString(16)})`);
    if (!row('42')) problems.push(':PRINT 7*6: no screen row shows 42 (the immediate statement did not run)');
    typeKeys(m, S, [32], { maxInstr: 200_000_000 }); runUntil(m, [iok], { maxInstr: 200_000_000 });   // the first key after an immediate result only dismisses it
    type('PRINT 5');
    if (end() !== start + 7 + 3) problems.push(`PRINT 5: PROG_END is $${end().toString(16)}, expected $${(start + 10).toString(16)} (a plain line is stored)`);
    type('LIST');
    if (!row('PRINT 5')) problems.push('LIST: no screen row shows the stored line PRINT 5');
  }
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') : `${CASES.length} typed lines: each stored as text (+len+3), NEW clears it, RUN stops at the compile error (${seen.join(', ')}); :PRINT 7*6 runs (42, not stored), a plain line is stored and LISTed` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p21-typed-tape-words');
