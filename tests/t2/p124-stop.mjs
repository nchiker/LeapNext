// P12.4 t2:p124-stop (docs/parts/P12.4.md 5): every row of the table of what stops a tune and what does not, each "stops" row beside a case that keeps playing; the two exits.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, runFrames, pressKeys } from '../lib/p124.mjs';
import { runUntil, typeKeys } from '../../tools/machine.mjs';

const LONG = '"9cccccccccccccccccccccccc"', LOOP = '"c))"';   // long: 24 whole notes, 48 s, no "))"
const BREAK = [[0, 0], [7, 0]];                               // CAPS SHIFT + SPACE
export default async function run(ctx) {
  const bad = [], s = kit(ctx), m = s.m, S = s.S;
  // a note's first frame is silent (note 2.1): a sample taken in it is taken again one frame later
  const state = () => { runFrames(m, 4); if (s.on() === 1 && s.ay()[8] === 0) runFrames(m, 1); const a = s.ay(); return s.on() === 1 && a[8] > 0 ? 'plays' : s.on() === 0 && a[8] === 0 && a[9] === 0 && a[10] === 0 ? 'silent' : `PL_ON ${s.on()}, volumes ${a[8]} ${a[9]} ${a[10]}`; };
  const want = (what, w) => { const g = state(); if (g !== w) bad.push(`${what}: ${g}, wanted ${w === 'plays' ? 'a tune' : 'silence'}`); };
  const typed = (line) => s.out(line).join('|');
  const start = (t = LOOP) => { typed(`:PLAY ${t}`); want('a typed PLAY, the line ended', 'plays'); };
  // a stored run: the program, then its end
  const stored = (what, lines, w, ve = 0) => { s.prog(lines); s.run(); if (s.ve() !== ve || s.ce() !== 0) bad.push(`${what}: error ${s.ce()}/${s.ve()}`); want(what, w); };
  // the program's end
  stored('the last line, no loop', [`PLAY ${LONG}`], 'plays');
  stored('END, no loop', [`PLAY ${LONG}`, 'END', 'PRINT 1'], 'plays');
  stored('the last line, a loop', [`PLAY ${LOOP}`], 'silent');
  stored('END, a loop', [`PLAY ${LOOP}`, 'END', 'PRINT 1'], 'silent');
  stored('a loop in the third voice only', [`PLAY ${LONG}, "", ${LOOP}`], 'silent');
  stored('a loop replaced by a tune without one', [`PLAY ${LOOP}`, `PLAY ${LONG}`], 'plays');
  // run-time errors: stored (HOME and a bank), typed
  stored('an error in a stored run', [`PLAY ${LONG}`, 'x = 1 / 0'], 'silent', 5);
  s.prog([`PLAY ${LONG}`, 'x = FEOF(0)']); s.run(); if (!s.ve()) bad.push('FEOF(0) raised no error'); want('an error raised in a bank', 'silent');
  start(); typed(':x = 1 / 0'); want('a typed line with an error', 'silent');
  // trapped errors: the tune goes on; a bad PLAY has stopped it already
  stored('a trapped error', [`PLAY ${LONG}`, 'WHEN ERROR e', 'x = 1 / 0', 'ELSE', 'PRINT e', 'END WHEN'], 'plays');
  s.prog([`PLAY ${LOOP}`, 'WHEN ERROR e', 'x = FEOF(0)', 'ELSE', 'PRINT e', 'END WHEN', 'INPUT a$']); s.go(); want('a trapped error, the program still running', 'plays'); s.key(13); s.end();
  stored('a trapped bad PLAY', [`PLAY ${LONG}`, 'WHEN ERROR e', 'PLAY "x"', 'ELSE', 'PRINT e', 'END WHEN'], 'silent');
  // BREAK in a run and at the prompt
  s.prog([`PLAY ${LONG}`, 'FOR i = 1 TO 100000', 'NEXT i']); typeKeys(m, s.SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 600_000_000 }); runFrames(m, 40); want('before BREAK', 'plays');
  pressKeys(m, BREAK, true); runFrames(m, 6); pressKeys(m, BREAK, false); s.F.wait(); if (s.ve() !== 66) bad.push(`BREAK: error ${s.ve()}`); want('BREAK in a run', 'silent'); s.F.dismiss(); s.end();
  start(LONG); pressKeys(m, BREAK, true); runFrames(m, 6); pressKeys(m, BREAK, false); runFrames(m, 6); want('BREAK at the prompt', 'silent'); s.F.wait();
  // typed lines that end without error, a compile error, CLEAR, SAVE, LOAD, editing
  start(); typed(':PRINT 1'); want('a typed line', 'plays');
  typed(':PRINT ('); if (!s.ce()) bad.push('PRINT ( compiled'); want('a compile error in a typed line', 'plays');
  typed(':CLEAR'); want('CLEAR', 'plays');
  typed('SAVE "c:TUNE"'); want('SAVE', 'plays');
  typed('LOAD "c:TUNE"'); want('LOAD', 'plays');
  s.key(...Buffer.from('REM edit', 'latin1'), 13); want('editing a line', 'plays');
  // RUN stops first
  s.prog(['PRINT PLAY()']); start();
  { const r = s.run(); if (!r.startsWith('0')) bad.push(`RUN: PLAY() reads "${r}", wanted 0`); want('RUN', 'silent'); }
  start(); { const r = typed(':PRINT PLAY()'); if (r !== '1') bad.push(`the control: a typed PLAY() reads "${r}"`); }
  // NEW, Reset (RAM keeps the old PL_ON = 1 until the cold start clears it)
  want('before NEW', 'plays'); typed('NEW'); want('NEW', 'silent');
  start(); m.reset(); if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') bad.push('Reset did not reach the key wait'); want('Reset', 'silent');
  // P12.9 (named change): a typed line's end keeps SOUND 2, with a tune or without (PLAY "" silences the chip before the SOUND)
  s.F.wait(); typed(':PLAY ""');
  { typed(`:PLAY ${LOOP} : SOUND 2,10,12`); const a = s.ay()[10]; typed(':PLAY "" : SOUND 2,10,12'); const b = s.ay()[10]; if (a !== 12 || b !== 12) bad.push(`SOUND 2 on a free voice after a typed line: ${a} with a tune, ${b} without (wanted 12, 12)`); }
  // a tune that ends by itself after the program: PLAY() is 0 and the chip silent
  stored('a short tune after the program', ['PLAY "1cc", "1e"'], 'plays'); runFrames(m, 40); want('after it ended', 'silent');
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 5).join(' | ') : 'every row of the table: the end with and without a loop, errors, a trapped error, BREAK in a run and at the prompt, typed lines, CLEAR, SAVE, LOAD, editing, RUN, NEW, Reset; SOUND 2 on a free voice stays after a typed line' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p124-stop');
