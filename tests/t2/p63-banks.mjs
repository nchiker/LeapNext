// P6.3 t2:p63-banks (docs/parts/P6.3.md section 7; plan review H1, M1-M7): programs whose code crosses code-bank edges run right. Filler lines `f = f + 1` push the structures over the edges (a bank closes under $0500 bytes free,
// so each 1,000 lines cross at least one). Checked: a forward GOTO, a backward loop (IF ... GOTO), CALL/PROC across banks (forward call chain, the PROC skip patch, a call from one bank to another and a return), DEF FN, a FOR/NEXT
// whose body spans an edge (the FOR_NEXT fast and general paths across a bank), EXIT FOR out of a body that spans an edge, an IF/ELSE block spanning an edge; a run-time error in the second and third bank reports its
// own line (B3_ERRLINE per bank) and leaves slot 4 on the home picture (H1: WIN_CODE = CODE_HEAD); the slot-4 borrowers (POKE/PEEK, arrays, strings, PLOT) run in code bank 2 and return to it; a session statement after the run
// is compiled in the last bank and runs; a second RUN gives the same result and holds the same banks; an edit releases the chain (the manager's bitmap agrees: s.check()).
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';
import { bankBytes } from '../../tools/machine.mjs';

const K = 1800;   // lines of `f = f + 1` that cross a bank edge for certain (a bank holds about 1,700 of them: measured, 4,000 lines = 3 banks)
const fill = (n) => Array.from({ length: n }, () => 'f = f + 1');

export default async function run(ctx) {
  const bad = [], notes = [];
  const s = session(ctx), { F, run: go, out, byte, m } = s;
  const prog = (name, lines, want, minBanks = 1) => {
    F.setProgram(lines);
    const rows = go().join('|');
    const nb = byte('CODE_NB');
    if (!rows.includes(want)) bad.push(`${name}: printed "${rows.slice(-90)}", want "${want}"`);
    if (nb < minBanks) bad.push(`${name}: ${nb} banks held beyond the first, want ${minBanks} or more`);
    if (byte('WIN_CODE') !== byte('CODE_HEAD')) bad.push(`${name}: WIN_CODE ${byte('WIN_CODE')} is not CODE_HEAD ${byte('CODE_HEAD')} after the run (H1)`);
    const why = s.check(); if (why.length) bad.push(`${name}: ${why[0]}`);
    return nb;
  };
  // forward GOTO over a bank edge, then a backward loop whose body is more than a bank
  prog('goto', ['f = 0', 'n = 0', 'GOTO a1', ...fill(2 * K), 'a1:', 'top:', 'n = n + 1', ...fill(K), 'IF n < 3 THEN GOTO top', 'PRINT "j "; f; " "; n'], `j ${3 * K} 3`, 2);
  // PROC called forward from bank 0, calling a second PROC in a later bank, DEF FN, FOR with a body over an edge, IF/ELSE spanning an edge
  const pr = ['f = 0', 'DEF FN d(x) = x * 2', 'CALL a(2)', 'FOR i = 1 TO 3', ...fill(K), 'NEXT i', 'IF f > 5 THEN', ...fill(K), 'ELSE', 'PRINT "bad"', 'ENDIF',
    'PRINT "p "; f; " "; FN d(21); " "; s', 'END', 'PROC a(n):', 's = n * 5', ...fill(K), 'CALL b(n)', 'ENDP', 'PROC b(n):', ...fill(K), 's = s + n', 'ENDP'];
  const nb1 = prog('proc-for-if', pr, `p ${6 * K} 42 12`, 4);
  // a second RUN: the same result, the same banks (M7: released at the compile start and claimed again)
  const rows2 = go().join('|');
  if (!rows2.includes(`p ${6 * K} 42 12`) || byte('CODE_NB') !== nb1) bad.push(`second RUN: "${rows2.slice(-60)}", ${byte('CODE_NB')} banks, was ${nb1}`);
  // a session statement after the run (compiled where the program ended)
  const r3 = out(':PRINT "s "; s + 1').at(-1);
  if (r3 !== 's 13') bad.push(`a session statement after the run printed "${r3}", want "s 13"`);
  // EXIT FOR out of a body that spans an edge
  prog('exit-for', ['f = 0', 'FOR i = 1 TO 10', 'IF i > 2 THEN', 'EXIT FOR', 'ENDIF', ...fill(K), 'NEXT i', 'PRINT "x "; i; " "; f'], `x 3 ${2 * K}`, 1);
  // chains whose nodes sit in different banks (code review M-2): CALL p from three banks (the UDF chain), a label referenced forward from three banks, EXIT FOR from two banks of one loop in both orders
  prog('call-chain', ['f = 0', 's = 0', 'CALL p(1)', ...fill(2 * K), 'CALL p(1)', ...fill(2 * K), 'CALL p(1)', 'PRINT "b "; s; " "; f', 'END', 'PROC p(n):', 's = s + n', 'ENDP'], `b 3 ${4 * K}`, 2);
  prog('label-chain', ['f = 0', 'IF f < 0 THEN', 'GOTO fin', 'ENDIF', ...fill(2 * K), 'IF f < 0 THEN', 'GOTO fin', 'ENDIF', ...fill(2 * K), 'IF f < 0 THEN', 'GOTO fin', 'ENDIF', 'PRINT "c "; f', 'GOTO fin', 'PRINT "bad"', 'fin:', 'PRINT "e"'], `c ${4 * K}`, 2);
  prog('exit-2banks-a', ['f = 0', 'FOR i = 1 TO 10', 'IF i > 5 THEN', 'EXIT FOR', 'ENDIF', ...fill(2 * K), 'IF i > 0 THEN', 'EXIT FOR', 'ENDIF', 'NEXT i', 'PRINT "x "; i; " "; f'], `x 1 ${2 * K}`, 1);
  prog('exit-2banks-b', ['f = 0', 'FOR i = 1 TO 10', 'IF i > 0 THEN', 'EXIT FOR', 'ENDIF', ...fill(2 * K), 'IF i > 5 THEN', 'EXIT FOR', 'ENDIF', 'NEXT i', 'PRINT "x "; i; " "; f'], 'x 1 0', 1);
  // run-time errors report their own line in the 1st, 2nd and 3rd bank, and leave the home picture
  for (const n of [100, 2000, 4000]) {
    F.setProgram(['f = 0', ...fill(n), 'x = 1 / 0', 'PRINT "after"']);
    const rows = go().join('|');
    if (!rows.includes(`RUNTIME ERROR 5 LINE ${n + 2}`)) bad.push(`error after ${n} fillers: "${rows.slice(-60)}", want LINE ${n + 2}`);
    if (byte('WIN_CODE') !== byte('CODE_HEAD')) bad.push(`error after ${n} fillers: WIN_CODE ${byte('WIN_CODE')}, CODE_HEAD ${byte('CODE_HEAD')} (H1)`);
    const r4 = out(':PRINT 7').at(-1);
    if (r4 !== '7') bad.push(`error after ${n} fillers: an immediate statement then printed "${r4}"`);
    const why = s.check(); if (why.length) bad.push(`error after ${n} fillers: ${why[0]}`);
  }
  // the slot-4 borrowers while the VM runs in a code bank other than the first
  prog('borrowers', ['f = 0', ...fill(2000), 'PRINT "start"', 'POKE 40000, 77', 'IF PEEK(40000) = 77 THEN', 'PRINT "ok pk"', 'ENDIF', 'POKE 40000, 201', 'u = USR(40000)', 'DIM x(100)', 'x(5) = 3', 'PRINT "a "; x(5)', 'a$ = "ab" + "cd"', 'PRINT a$', 'PLOT 5, 5', 'PRINT "end "; f'], 'end 2000', 1);
  const rowsB = go().join('|');
  for (const w of ['ok pk', 'a 3', 'abcd', 'tart']) if (!rowsB.includes(w)) bad.push(`borrowers: "${w}" missing from "${rowsB.slice(-80)}"`);
  // H-1 (code review): a compile error that remaps slot 4 (a numeric literal beyond the float range in a session statement: NUM_PARSE_GUARD -> VM_ERR_COMMON -> WIN_RESHOW -> MAP_P4 shows WIN_CODE = F-8)
  // while the compiler emits into the program's last bank must not leave bytes in F-8: the session code kept for the next statement stays intact
  {
    const pr3 = ['f = 0', 's = 0', 'GOTO st', 'PROC p(n):', ...fill(1000), 's = n * 7', 'ENDP', 'st:', ...fill(900), 'PRINT "n "; f', 'END'];
    F.setProgram(pr3); go();
    if (byte('CODE_NB') < 1) bad.push(`H-1 program: ${byte('CODE_NB')} banks beyond the first, want 1 or more`);
    const head = () => Buffer.from(bankBytes(m, byte('CODE_HEAD')));
    const before = head();
    const ctl = out(':f = 0 : CALL p(3) : PRINT f; " "; s').join('|');
    const r = out(':x = 2 + ' + '9'.repeat(40)).join('|');
    if (!/UNEXPECTED TOKEN|ERROR 64/.test(r)) bad.push(`H-1: the overflow literal printed "${r.slice(-50)}", want compile error 64`);
    const after = head();
    let diff = 0; for (let i = 0; i < 0x2000; i++) if (before[i] !== after[i]) diff++;
    // the control statement above ran code (its own session bytes are in the LAST bank, not F-8): F-8 must be identical after the failed compile
    if (diff) bad.push(`H-1: the failed session compile changed ${diff} bytes of F-8 (the first code bank)`);
    const again = out(':f = 0 : CALL p(3) : PRINT f; " "; s').join('|');
    if (again !== ctl || !/21/.test(again)) bad.push(`H-1: the session CALL printed "${again.slice(-30)}" after the failed compile, "${ctl.slice(-30)}" before`);
  }
  // an edit releases the chain (the bitmap agrees; no code bank is held)
  F.type('x = 1'); F.dismiss();
  if (byte('CODE_NB') !== 0) bad.push(`after an edit ${byte('CODE_NB')} code banks are held`);
  const why2 = s.check(); if (why2.length) bad.push(`after the edit: ${why2[0]}`);
  notes.push(`goto/loop, PROC across banks (${nb1} banks beyond the first), DEF FN, FOR, IF/ELSE, EXIT FOR, errors in 3 banks with their own lines, borrowers in a later bank, a session statement, a second RUN with the same banks, release on an edit`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p63-banks');
