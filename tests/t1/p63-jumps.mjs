// P6.3 t1:p63-jumps (docs/parts/P6.3.md section 7): every jump and call form of the VM, taken and not taken, near (no filler) and far (1,800 filler lines between the jump and its target, so the target is in a later code bank):
// GOTO (JMP 6), IF (JMPZ 12; CMP_JMPZ 74 and CMP_VAR_JMPZ 77 are the fused forms of `IF a < b` and `IF a = 1`), IF/ELSE (JMP_ELSE 47), AND/OR short circuit (72, 73), FOR/NEXT (13, 14: the loop body spans the edge, the fast and
// the general step), PROC call and return (15, 16, CALL_UDF 53), DEF FN (JMP_DEFFN 52, RET_DEFFN 54). Each form is run and its printed result checked against the closed form; after every run the shadow of slot 4 equals its
// register (the P4.3 invariant: WIN_CODE = CODE_HEAD again, and the bank held in WIN_SH+2 is the picture the machine expects); BREAK is polled at the far jump (the VM_RUN.loop rule) - a program that loops forever across an edge stops on BREAK.
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { typeKeys, runUntil, runFrames, pressKeys } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const fill = (n) => Array.from({ length: n }, () => 'f = f + 1');
export default async function run(ctx) {
  const bad = [], s = session(ctx), { F, run: go, byte } = s;
  let runs = 0;
  const forms = (g, v) => ({
    'JMP': { lines: ['f = 0', 'GOTO l1', ...fill(g), 'l1:', 'PRINT "r "; f'], want: 'r 0' },
    'JMPZ': { lines: ['f = 0', `a = ${v}`, 'IF a THEN', 'PRINT "t"', ...fill(g), 'ENDIF', 'PRINT "r "; f'], want: `r ${v ? g : 0}` },
    'CMP_JMPZ': { lines: ['f = 0', `a = ${v}`, 'b = 1', 'IF a < b THEN', ...fill(g), 'ENDIF', 'PRINT "r "; f'], want: `r ${v ? 0 : g}` },
    'CMP_VAR_JMPZ': { lines: ['f = 0', `a = ${v}`, 'IF a = 1 THEN', ...fill(g), 'ENDIF', 'PRINT "r "; f'], want: `r ${v ? g : 0}` },
    'JMP_ELSE': { lines: ['f = 0', `a = ${v}`, 'IF a = 1 THEN', ...fill(g), 'ELSE', ...fill(g), 'f = f + 1000', 'ENDIF', 'PRINT "r "; f'], want: `r ${v ? g : g + 1000}` },
    'AND_SC': { lines: ['f = 0', `a = ${v}`, 'IF a = 1 AND f = 0 THEN', ...fill(g), 'ENDIF', 'PRINT "r "; f'], want: `r ${v ? g : 0}` },
    'OR_SC': { lines: ['f = 0', `a = ${v}`, 'IF a = 1 OR f = 0 THEN', ...fill(g), 'ENDIF', 'PRINT "r "; f'], want: `r ${g}` },
    'FOR': { lines: ['f = 0', 'FOR i = 1 TO 3', ...fill(g), 'NEXT i', 'PRINT "r "; f; " "; i'], want: `r ${3 * g} 4` },
    'FOR-step': { lines: ['f = 0', 'FOR i = 10 TO 1 STEP -4', ...fill(g), 'NEXT i', 'PRINT "r "; f; " "; i'], want: `r ${3 * g} -2` },
    'CALL/RET': { lines: ['f = 0', 'CALL p(2)', 'PRINT "r "; f; " "; s', 'END', 'PROC p(n):', ...fill(g), 's = n * 7', 'ENDP'], want: `r ${g} 14` },
    'FN': { lines: ['f = 0', 'DEF FN d(x) = x * 2', ...fill(g), 'PRINT "r "; f; " "; FN d(21)'], want: `r ${g} 42` },
  });
  for (const g of [0, 1800]) for (const v of [0, 1]) {
    for (const [name, f] of Object.entries(forms(g, v))) {
      if (v === 1 && ['JMP', 'FOR', 'FOR-step', 'CALL/RET', 'FN', 'OR_SC'].includes(name)) continue;   // no taken/not-taken choice
      F.setProgram(f.lines);
      const rows = go().join('|');
      runs++;
      if (!rows.includes(f.want)) bad.push(`${name} ${g ? 'far' : 'near'} v=${v}: "${rows.slice(-50)}", want "${f.want}"`);
      if (byte('WIN_CODE') !== byte('CODE_HEAD')) bad.push(`${name} ${g ? 'far' : 'near'}: WIN_CODE ${byte('WIN_CODE')}, CODE_HEAD ${byte('CODE_HEAD')}`);
      if (g && byte('CODE_NB') < 1) bad.push(`${name} far: no second code bank was used`);
    }
  }
  if (bad.length === 0) { const why = s.check(); if (why.length) bad.push(why[0]); }
  // BREAK at a far jump: a loop across an edge (each pass makes one far jump forward and one far jump back), stopped by BREAK while it runs: the run stops, the home picture is back (H1), the editor answers
  F.setProgram(['f = 0', 'top:', ...fill(1800), 'GOTO top']);
  const iok = s.S('IO_READ_KEY');
  if (runUntil(s.m, [iok], { maxInstr: 300_000_000 }).status !== 'HIT') bad.push('no key wait before the BREAK program');
  typeKeys(s.m, s.SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 300_000_000 });
  runFrames(s.m, 900);   // the compile of 1,800 lines first (a BREAK during the compile is not seen), then the loop runs
  if (byte('CODE_NB') < 1) bad.push('BREAK program: no second code bank');
  pressKeys(s.m, [[0, 0], [7, 0]], true); runFrames(s.m, 5);
  const r = runUntil(s.m, [iok], { maxInstr: 300_000_000 }); pressKeys(s.m, [[0, 0], [7, 0]], false);
  if (r.status !== 'HIT') bad.push('the far loop did not stop at BREAK');
  typeKeys(s.m, s.SY, [32]); if (runUntil(s.m, [iok], { maxInstr: 300_000_000 }).status !== 'HIT') bad.push('no editor key wait after the BREAK message');
  if (byte('WIN_CODE') !== byte('CODE_HEAD')) bad.push(`after BREAK in a far loop: WIN_CODE ${byte('WIN_CODE')}, CODE_HEAD ${byte('CODE_HEAD')} (H1)`);
  const why2 = s.check(); if (why2.length) bad.push(`after BREAK: ${why2[0]}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `${runs} runs: 11 forms, near and far, taken and not taken, results equal the closed forms; slot-4 state home after each run; BREAK stops a loop that jumps across a bank edge twice a pass and leaves WIN_CODE at CODE_HEAD` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p63-jumps');
