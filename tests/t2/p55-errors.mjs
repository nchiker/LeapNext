// P5.5 t2:p55-errors (docs/parts/P5.5.md 2, 8; plan review M3, M4, L5, L8): the error table of EXP LN ASN ACS ATN typed through the VM, and the machine after each error.
//   LN(x <= 0), ASN or ACS with |x| > 1: run-time error 15; EXP above 88.03: 67 (raised by the bank for its exponent; a 67 from VM_CALC_CHECK for a calculator step is not reachable by any P5.5 input, and safe by design: code review L2); EXP below -88.72 gives 0, no error;
//   EXP saturates (+/-22713, +/-45426, +/-65536, +/-1e38 give 67 or 0, never garbage); a zero result is five zero bytes (IF EXP(-100) = 0, LN(1) = 0, -ASN(0) prints no minus);
//   an error inside a PROC and a FOR unwinds from bank 1 (VM_RUN_SP, GATE_SHOWN back to $FF) and the next program runs; the same words typed as a direct command.
import { pathToFileURL } from 'node:url';
import { fileKit, peek, typeKeys } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  const fresh = () => { const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot(); return { m, F }; };
  const pageEnd = (m, F) => { for (let i = 0; i < 4; i++) { typeKeys(m, SY, [S('KEY_PAGE_DOWN')], { maxInstr: 300_000_000 }); F.wait(); } };   // the cursor to the end, so a typed line with a colon is a command
  const rowsOf = (F) => F.rows().map((r) => r.trim()).filter(Boolean).join(' | ');
  const gateOk = (m, what) => { const g = peek(m, S('GATE_SHOWN'))[0]; if (g !== 0xFF) bad.push(`${what}: GATE_SHOWN $${g.toString(16)}, want $FF`); };
  const BIG = ['x = 1000.5', 'x = x * x', 'x = x * x', 'y = x', 'x = x * x', 'x = x * y', 'x = x * 100'];   // 1.006E38, line 6 is the next statement: the error line is the PRINT's, 8
  // [program, expected rows or a prefix (error: "RUNTIME ERROR n LINE k"), expected error code]
  const CASES = [
    // errors
    [['PRINT EXP(88.03)'], 'RUNTIME ERROR 67 LINE 1', 67], [['PRINT EXP(100)'], 'RUNTIME ERROR 67 LINE 1', 67], [['PRINT EXP(127)'], 'RUNTIME ERROR 67 LINE 1', 67], [['PRINT EXP(30000)'], 'RUNTIME ERROR 67 LINE 1', 67],
    [['PRINT EXP(22713)'], 'RUNTIME ERROR 67 LINE 1', 67], [['PRINT EXP(45426)'], 'RUNTIME ERROR 67 LINE 1', 67], [['PRINT EXP(65536)'], 'RUNTIME ERROR 67 LINE 1', 67], [BIG.concat(['PRINT EXP(x)']), 'RUNTIME ERROR 67 LINE 8', 67],
    [['PRINT LN(0)'], 'RUNTIME ERROR 15 LINE 1', 15], [['PRINT LN(-1)'], 'RUNTIME ERROR 15 LINE 1', 15], [['x = 1 / 30000', 'x = x * x * x', 'PRINT LN(0 - x)'], 'RUNTIME ERROR 15 LINE 3', 15], [['PRINT LN(0 - 32768)'], 'RUNTIME ERROR 15 LINE 1', 15],
    [['PRINT ASN(2)'], 'RUNTIME ERROR 15 LINE 1', 15], [['PRINT ASN(1.0000001)'], 'RUNTIME ERROR 15 LINE 1', 15], [['PRINT ASN(-2)'], 'RUNTIME ERROR 15 LINE 1', 15], [['PRINT ACS(-1.5)'], 'RUNTIME ERROR 15 LINE 1', 15], [['PRINT ACS(2)'], 'RUNTIME ERROR 15 LINE 1', 15],
    // the error after other output, inside a FOR and a PROC (the unwind from bank 1 at depth)
    [['PRINT 1', 'FOR i = 1 TO 3', 'PRINT LN(3 - i)', 'NEXT i'], '1 | 0.6931 | 0.0000 | RUNTIME ERROR 15 LINE 3', 15],
    [['CALL p(3)', 'END', 'PROC p(n):', 'IF n > 0 THEN', 'PRINT n', 'CALL p(n - 1)', 'ENDIF', 'IF n = 0 THEN', 'PRINT ASN(2)', 'ENDIF', 'ENDP'], '3 | 2 | 1 | RUNTIME ERROR 15 LINE 9', 15],
    [['FOR i = 1 TO 2', 'CALL q(i)', 'NEXT i', 'END', 'PROC q(v):', 'PRINT EXP(88.5 * v)', 'ENDP'], 'RUNTIME ERROR 67 LINE 6', 67],
    // underflow: no error, zero (the calculator's rule)
    [['PRINT EXP(-88.73)'], '0.0000', 0], [['PRINT EXP(-100)'], '0.0000', 0], [['PRINT EXP(-128)'], '0.0000', 0], [['PRINT EXP(-30000)'], '0.0000', 0], [['PRINT EXP(-22713)'], '0.0000', 0], [['PRINT EXP(-45426)'], '0.0000', 0],
    [['PRINT EXP(-65536)'], '0.0000', 0], [BIG.concat(['PRINT EXP(0 - x)']), '0.0000', 0],
    // a zero result is five zero bytes: it compares equal to 0, and prints no minus
    [['IF EXP(-100) = 0 THEN', 'PRINT "z1"', 'ENDIF', 'IF LN(1) = 0 THEN', 'PRINT "z2"', 'ENDIF', 'IF ATN(0) = 0 THEN', 'PRINT "z3"', 'ENDIF', 'IF ASN(0) = 0 THEN', 'PRINT "z4"', 'ENDIF', 'IF ACS(1) = 0 THEN', 'PRINT "z5"', 'ENDIF'], 'z1 | z2 | z3 | z4 | z5', 0],
    [['PRINT -ASN(0)', 'PRINT -ATN(0)', 'PRINT -LN(1)', 'PRINT -ACS(1)', 'PRINT 0 - EXP(-100)', 'PRINT EXP(-100) * -1'], '0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000', 0],
    // the edges, exact (degrees)
    [['PRINT ATN(1)', 'PRINT ASN(1)', 'PRINT ASN(-1)', 'PRINT ACS(1)', 'PRINT ACS(-1)', 'PRINT ACS(0)', 'PRINT ASN(0)', 'PRINT ATN(0 - 1)'], '45.0000 | 90.0000 | -90.0000 | 0.0000 | 180.0000 | 90.0000 | 0.0000 | -45.0000', 0],
    [['PRINT EXP(0)', 'PRINT LN(1)', 'PRINT EXP(1)', 'PRINT LN(10)'], '1.0000 | 0.0000 | 2.7183 | 2.3026', 0],
    // INT-tagged arguments reach the bank in the small-integer form
    [['n = 2', 'PRINT LN(n)', 'PRINT LN(32767)', 'PRINT ATN(0 - n)', 'PRINT EXP(0 - n)'], '0.6931 | 10.3972 | -63.4349 | 0.1353', 0],
    // degrees: the inverse of SIN, COS, TAN
    [['PRINT SIN(ASN(0.5))', 'PRINT COS(ACS(0.25))', 'PRINT TAN(ATN(2))'], '0.5000 | 0.2500 | 2.0000', 0],
  ];
  let ran = 0;
  for (const [program, want, err] of CASES) {
    const { m, F } = fresh();
    F.setProgram(program); F.type('RUN');
    const got = rowsOf(F), code = peek(m, S('VM_ERROR_CODE'))[0];
    if (!got.startsWith(want) || (err === 0 && got !== want)) bad.push(`${program.join(' : ').slice(0, 60)}: "${got}", want "${want}"`);
    if (code !== err) bad.push(`${program.join(' : ').slice(0, 60)}: error code ${code}, want ${err}`);
    gateOk(m, program[0].slice(0, 40)); ran++;
    if (err !== 0 && bad.length < 20) {   // the machine is usable after the error
      F.dismiss(); pageEnd(m, F); F.type(':PRINT 1 + 1');
      if (rowsOf(F) !== '2') bad.push(`${program[0].slice(0, 40)}: PRINT 1 + 1 after the error shows "${rowsOf(F).slice(-60)}"`);
      gateOk(m, `${program[0].slice(0, 40)} (after)`);
    }
  }
  // the same words typed as immediate commands (a leading colon): the error, then the next command runs
  for (const [cmd, want] of [[':PRINT LN(0)', 'RUNTIME ERROR 15'], [':PRINT EXP(100)', 'RUNTIME ERROR 67'], [':PRINT ACS(2)', 'RUNTIME ERROR 15'], [':PRINT ASN(2)', 'RUNTIME ERROR 15'], [':PRINT EXP(-100)', '0.0000']]) {
    const { m, F } = fresh();
    F.type(cmd); const got = rowsOf(F); if (got !== want) bad.push(`${cmd} typed: "${got}", want "${want}"`);
    gateOk(m, cmd); F.dismiss(); F.type(':PRINT ATN(1)');
    if (rowsOf(F) !== '45.0000') bad.push(`${cmd}: the next command shows "${rowsOf(F).slice(-60)}"`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 30).join('; ') : `${ran} programs and 5 immediate commands: 15 and 67 where stated, underflow and zero results give five zero bytes, EXP saturates at +/-22713, 45426, 65536, 1e38, an error from bank 1 inside a PROC and a FOR unwinds, GATE_SHOWN is $FF after each and the next statement runs` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p55-errors');
