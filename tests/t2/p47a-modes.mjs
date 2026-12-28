// P4.7a t2:p47a-modes: the chip mode: 4 at boot and after every return to the editor; 2 while a RUN or an immediate statement runs and waits for its key; 4 with the message on row 23 at a compile error; back to 4 after MODE 5, STOP, BREAK and a run-time error.
import { pathToFileURL } from 'node:url';
import { editorText, chipState, chipText, chipWide, peek, typeKeys, runUntil, runFrames, pressKeys } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), IOK = S('IO_READ_KEY'), m = ctx.machine('full', { images: 'build' });
  const go = () => { if (runUntil(m, [IOK], { maxInstr: 600_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
  go();
  const type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 300_000_000 }); go(); };
  const key = () => { typeKeys(m, SY, [13], { maxInstr: 300_000_000 }); go(); };
  const cells = () => ['TXT_MODE', 'TXT_COLS', 'TXT_ROWS'].map((n) => peek(m, S(n), 1)[0]).join('/');
  const mode = (what, want) => { const got = chipState(m).mode; if (got !== want) bad.push(`${what}: mode ${got}, want ${want}`); };
  const editor = (what) => { mode(what, 4); if (cells() !== '4/64/24') bad.push(`${what}: cells ${cells()}`); };
  editor('boot');
  type(':PRINT "run here"'); mode('immediate PRINT, waiting', 2); if (cells() !== '2/32/24') bad.push(`immediate PRINT: cells ${cells()}`);
  if (chipText(m)[0] !== 'run here') bad.push(`immediate PRINT: row 0 "${chipText(m)[0]}"`);
  key(); editor('after immediate PRINT');
  type(':a = 1'); mode('an immediate statement that prints nothing', 2); if (chipText(m).join('') !== 'OK' || chipText(m)[23] !== 'OK') bad.push(`its screen is not blank with OK on row 23: ${JSON.stringify(chipText(m).filter((x) => x))}`);
  key(); editor('after it');
  type('PRINT "p"'); editor('after a stored line');
  type('RUN'); mode('RUN', 2); if (chipText(m)[0] !== 'p') bad.push(`RUN: row 0 "${chipText(m)[0]}"`);
  key(); editor('after RUN');
  type(':PRINT )'); editor('compile error');
  if (!/^SYNTAX ERROR \d+/.test(editorText(m)[23])) bad.push(`compile error: row 23 "${editorText(m)[23]}"`);
  key(); editor('after the compile error');
  type('NEW');
  type(':MODE 5: PRINT "wide"'); mode('MODE 5 program, waiting', 5); key(); editor('after MODE 5');
  if (editorText(m).slice(0, 23).join('') !== '') bad.push('the MODE 5 program left text on the editor screen');
  type(':MODE 4: PRINT "same mode"'); key(); editor('after MODE 4'); if (editorText(m).join(' ').includes('same mode')) bad.push('the MODE 4 program left its text on the editor screen');
  type(':PRINT "s": STOP'); mode('STOP', 2); key(); editor('after STOP');
  type(':PRINT 1/0'); mode('run-time error', 2); if (!/^RUNTIME ERROR \d+/.test(chipText(m)[23])) bad.push(`run-time error: row 23 "${chipText(m)[23]}"`);
  key(); editor('after the run-time error');
  typeKeys(m, SY, [...Buffer.from(':FOR i = 1 TO 100000: NEXT i', 'latin1'), 13], { maxInstr: 300_000_000 }); runFrames(m, 20);
  mode('a loop before BREAK', 2);
  pressKeys(m, [[0, 0], [7, 0]], true); runFrames(m, 5); go(); pressKeys(m, [[0, 0], [7, 0]], false);
  if (chipState(m).mode === 2) key();                                      // a BREAK message waits for a key
  editor('after BREAK');
  notes.push('mode 4 (64 x 24) at boot and after every return; mode 2 (32 x 24) while RUN or an immediate statement runs; a compile error stays in mode 4; MODE 4 and 5 programs, STOP, a run-time error and BREAK all return to mode 4');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p47a-modes');
