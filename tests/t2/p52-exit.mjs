// P5.2 t2:p52-exit (docs/parts/P5.2.md 1.4, 8): an array access leaves a data pair in slots 2-3. Every way out of the VM (END, STOP, BREAK in an access loop, an immediate statement, a run-time error) puts the
// pool pair back (slots and shadows), and the program, LIST and the error line are right; between accesses FILL, PEEK, POKE 16384 and USR; an immediate statement that adds a variable after RUN, then an array read.
import { pathToFileURL } from 'node:url';
import { fileKit, slotState, peek, typeKeys, pressKeys, runFrames, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  let m, F;
  const fresh = (program, opts = {}) => { m = ctx.machine('full', { images: 'build', ...opts }); F = fileKit(m, SY); F.boot(); if (program) F.setProgram(program); };
  const byte = (n, i = 0) => peek(m, S(n) + i)[0];
  const lines = () => F.rows().map((r) => r.trim()).filter(Boolean);
  const rest = (what) => {
    const got = slotState(m).slots.slice(2, 4), want = [byte('WIN_POOL_LO'), byte('WIN_POOL_HI')], sh = [byte('WIN_SH'), byte('WIN_SH', 1)];
    if (got.join() !== want.join() || sh.join() !== want.join()) bad.push(`${what}: slots ${got}, shadows ${sh}, pool ${want}`);
  };
  const touch = ['DIM a(5000)', 'a(1) = 3', 'a(4999) = 4'];
  const run1 = (what, program, expect, err = 0) => {
    fresh(program); F.type('RUN');
    if (byte('VM_ERROR_CODE') !== err) bad.push(`${what}: error ${byte('VM_ERROR_CODE')}, want ${err}`);
    if (expect !== null && lines()[0] !== expect) bad.push(`${what}: ${JSON.stringify(lines().slice(0, 3))}, want ${expect}`);
    rest(what);
    const kept = F.prog().length; F.dismiss(); rest(`${what}, dismissed`);
    if (F.prog().length !== kept) bad.push(`${what}: the program changed`);
  };
  run1('END', [...touch, 'PRINT a(1) + a(4999)', 'END', 'PRINT 99'], '7');
  run1('STOP', [...touch, 'PRINT a(1)', 'STOP'], '3');
  run1('end of program', [...touch, 'PRINT a(4999)'], '4');
  run1('error', [...touch, 'PRINT a(1)', 'x = a(5000)'], null, 10);
  // after the error the editor shows the program, the cursor on the failing line; LIST shows it whole
  if (!F.rows().some((r) => r.startsWith('x = a(5000)')) || !F.rows().some((r) => r.startsWith('DIM a(5000)'))) bad.push(`after the error the editor shows ${JSON.stringify(lines().slice(0, 6))}`);
  F.type('LIST'); rest('LIST');
  if (!F.rows().some((r) => r.includes('x = a(5000)'))) bad.push('LIST after the error lost the program');
  // between accesses
  run1('FILL between', [...touch, 'CIRCLE 100,90,20', 'FILL 100,90', 'a(2) = 5', 'PRINT a(1) + a(2) + a(4999)'], '12');
  run1('PEEK and POKE between', [...touch, 'POKE 16384, 255', 'x = a(1)', 'POKE 16384, 170', 'p = PEEK(16384)', 'PRINT a(4999) + a(1); " "; p; " "; PEEK(16384)'], '7 170 170');
  run1('USR between', [...touch, 'POKE 61440, 201', 'x = a(1)', 'y = USR(61440)', 'PRINT a(1) + a(4999)'], '7');
  run1('a numeric and a string after each other', [...touch, 'DIM s$(9)', 's$(1) = "ok"', 'PRINT a(4999); s$(1); a(1)'], '4ok3');
  // immediate statements in the session
  fresh([...touch, 'DIM s$(9)', 's$(2) = "hi"']); F.type('RUN'); F.dismiss();
  const imm = (line, expect) => { F.type(line); rest(line); if (byte('VM_ERROR_CODE') !== 0) bad.push(`${line}: error ${byte('VM_ERROR_CODE')}`); if (expect !== undefined && !F.rows().some((r) => r.trim() === expect)) bad.push(`${line}: ${JSON.stringify(lines().slice(0, 4))}, want ${expect}`); F.dismiss(); rest(`${line}, dismissed`); };
  imm(':PRINT a(1) + a(4999)', '7');
  imm(':newvar = 12');                       // a new scalar moves the 3-byte locators
  imm(':other$ = "z"');
  imm(':PRINT a(1); " "; newvar; " "; s$(2)', '3 12 hi');
  imm(':a(3) = 8');
  imm(':PRINT a(3); DIMN(a)', '85000');
  imm(':DIM b(3000)');
  imm(':b(2999) = 6');
  imm(':PRINT b(2999) + a(4999)', '10');
  // BREAK inside an access loop
  fresh(['DIM a(5000)', 'FOR i = 1 TO 100000', 'a(4999) = a(4999) + 1', 'NEXT i']);
  typeKeys(m, SY, [...Buffer.from('RUN'), 13], { maxInstr: 300_000_000 }); runFrames(m, 60);
  if (byte('MGR_DATA_N') === 0) bad.push('BREAK: the loop had not started');
  pressKeys(m, [[0, 0], [7, 0]], true); runFrames(m, 5);
  const r = runUntil(m, [S('IO_READ_KEY')], { maxInstr: 100_000_000 }); pressKeys(m, [[0, 0], [7, 0]], false);
  if (r.status !== 'HIT') bad.push('BREAK did not stop the loop');
  rest('BREAK, before dismissing');
  F.dismiss(); rest('BREAK');
  F.type('LIST'); rest('LIST after BREAK');
  if (!F.rows().some((x) => x.includes('NEXT i'))) bad.push('LIST after BREAK lost the program');
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'END, STOP, the end of the program, a run-time error, BREAK and immediate statements leave the pool pair in slots 2-3; FILL, PEEK, POKE and USR between accesses; arrays survive new variables in the session' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p52-exit');
