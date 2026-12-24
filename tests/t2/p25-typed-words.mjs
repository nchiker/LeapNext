// P2.5 T2 t2:p25-typed-words (replaces t2:p21-typed-tape-words): the typed file commands on a fresh full machine, typed with typeKeys. `SAVE "A"` makes A.BAS, shows SAVED, stores nothing, FS_OWN 0; NEW; `LOAD "A"` brings the program back
// (LOADED); `VERIFY "A"` (VERIFIED). Kept from the P2.1 unit's second half: `:PRINT 7*6` runs and is not stored (row shows 42), a plain line is stored and LIST shows it. `save = 1`, `LOAD(3)` and `save"x"` are stored as text
// (PROG_END + length + 3); bare SAVE -> SYNTAX ERROR, nothing stored; `SAVE "Z" ALLX`, `... ARRAY x`, `... EXT` -> SYNTAX ERROR and no file made (P8.2: `... PICTURE` is a program line now); `LOAD "NONE"` -> RUNTIME ERROR 22.
import { pathToFileURL } from 'node:url';
import { fileKit, diskHost } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), d = diskHost(), m = ctx.machine('full', { images: 'build', disk: d.host }), F = fileKit(m, SY), bad = [], notes = [];
  F.boot();
  const start = F.START, has = (t) => F.rows().some((r) => r.trim() === t);
  F.type('PRINT 5'); F.type('PRINT "HI"');
  const end0 = F.end(), prog0 = Buffer.from(F.prog()).toString('latin1');
  if (end0 !== start + 7 + 3 + 10 + 3) bad.push(`set-up: PROG_END $${end0.toString(16)}`);
  let t = F.cmd('SAVE "A"');
  if (t !== 'SAVED') bad.push(`SAVE "A": row 23 "${t}"`);
  if (Buffer.from(d.get('A.BAS') ?? []).toString('latin1') !== 'PRINT 5\rPRINT "HI"\r') bad.push(`A.BAS holds ${JSON.stringify(Buffer.from(d.get('A.BAS') ?? []).toString('latin1'))}`);
  if (F.end() !== end0) bad.push('SAVE stored a line');
  if (F.own() !== 0) bad.push(`FS_OWN ${F.own()} after SAVE`);
  F.type('NEW'); if (F.end() !== start) bad.push('NEW did not empty the program');
  t = F.cmd('LOAD "A"'); if (t !== 'LOADED') bad.push(`LOAD "A": row 23 "${t}"`);
  if (F.end() !== end0 || Buffer.from(F.prog()).toString('latin1') !== prog0) bad.push('LOAD did not bring the program back');
  t = F.cmd('VERIFY "A"'); if (t !== 'VERIFIED') bad.push(`VERIFY "A": row 23 "${t}"`);
  notes.push('SAVE / NEW / LOAD / VERIFY "A": SAVED, LOADED, VERIFIED, the file holds the lines joined with CR, nothing stored by the commands');
  // kept from the P2.1 unit
  F.type('NEW');
  F.type(':PRINT 7*6'); if (F.end() !== start) bad.push(':PRINT 7*6 was stored'); if (!has('42')) bad.push(':PRINT 7*6: no row shows 42');
  F.dismiss(); F.type('PRINT 5'); if (F.end() !== start + 10) bad.push('a plain line was not stored');
  F.type('LIST'); if (!has('PRINT 5')) bad.push('LIST does not show the stored line');
  F.dismiss();   // LIST waits for a key at its end
  notes.push(':PRINT 7*6 runs (42, not stored), a plain line is stored and LISTed');
  // words that are not commands are stored as text
  for (const line of ['save = 1', 'LOAD(3)', 'save"x"']) {
    F.type('NEW'); F.type(line);
    if (F.end() !== start + line.length + 3) bad.push(`${line}: PROG_END $${F.end().toString(16)}, the line was not stored as text`);
  }
  notes.push('`save = 1`, `LOAD(3)`, `save"x"` stored as text');
  F.type('NEW');
  for (const [line, want] of [['SAVE', 'SYNTAX ERROR'], ['SAVE "Z" ALLX', 'SYNTAX ERROR'], ['SAVE "Z" ARRAY x', 'ARRAY NOT DIMD'], ['SAVE "Z" EXT', 'SYNTAX ERROR'], ['LOAD "NONE"', 'RUNTIME ERROR 22'], ['save "bad name"', 'RUNTIME ERROR 23'], ['verify', 'SYNTAX ERROR']]) {
    t = F.cmd(line);
    if (t !== want) bad.push(`${line}: row 23 "${t}", wanted "${want}"`);
    if (F.end() !== start) bad.push(`${line}: stored`);
    if (F.own() !== 0) bad.push(`${line}: FS_OWN ${F.own()}`);
  }
  if (d.names().some((n) => n.startsWith('Z'))) bad.push(`a file Z* was made: ${d.names()}`);
  notes.push('bare SAVE/VERIFY and ALLX/ARRAY/EXT -> SYNTAX ERROR, no file (P8.2: SAVE "Z" PICTURE is a stored program line, t2:p82-errors); missing file 22; bad name 23; nothing stored');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p25-typed-words');
