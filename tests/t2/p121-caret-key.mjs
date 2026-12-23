// P12.1 / OD21-c t2:p121-caret-key: '^' is typed with SYMBOL SHIFT + H (real keys, on the key matrix): the editor takes it on a typed line and on a program line, shows it, LISTs, SAVEs and LOADs it, and INPUT takes it. The other characters are typed as codes.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, runFrames, pressKeys } from '../lib/p124.mjs';
import { typeKeys } from '../../tools/machine.mjs';

const CARET = [[7, 1], [6, 4]];                              // SYMBOL SHIFT + H
export default async function run(ctx) {
  const bad = [], s = kit(ctx), m = s.m;
  const type = (t) => { typeKeys(m, s.SY, [...Buffer.from(t, 'latin1')], { maxInstr: 600_000_000 }); s.F.wait(); };
  const caret = () => { pressKeys(m, CARET, true); runFrames(m, 6); pressKeys(m, CARET, false); runFrames(m, 6); s.F.wait(); };
  const want = (what, rows, re) => { const t = rows.join('|'); if (!re.test(t)) bad.push(`${what}: "${t.slice(0, 160)}"`); };
  const enter = () => { s.key(13); const r = s.rows(); s.F.dismiss(); return r; };
  // a typed line: on the screen while typed, then its value
  type(':PRINT 2'); caret(); type('10');
  want('the editor shows it', s.rows(), /:PRINT 2\^10/);
  want('a typed line', enter(), /1024/);
  // a program line: stored with the byte, listed, saved and loaded
  type('PRINT 3'); caret(); type('2'); s.key(13);
  const stored = () => Buffer.from(s.F.prog()).toString('latin1');
  want('stored', [stored()], /PRINT 3\^2/);
  want('listed', s.rows(), /PRINT 3\^2/);
  s.out('SAVE "c:CARET"'); s.out('NEW');
  if (/\^/.test(stored())) bad.push('NEW left the line');
  s.out('LOAD "c:CARET"');
  want('loaded', [stored()], /PRINT 3\^2/);
  want('run', [s.run()], /(^|\|)9(\||$)/);
  // INPUT
  s.prog(['INPUT a$', 'PRINT "<"; a$; ">"', 'INPUT z$']); s.go();
  type('7'); caret(); type('2'); s.key(13);
  want('INPUT', s.rows(), /<7\^2>/);
  s.key(13); s.end();
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : 'SYMBOL SHIFT + H gives ^ on a typed line (1024), a program line (stored, listed, SAVE, LOAD, RUN) and in INPUT' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p121-caret-key');
