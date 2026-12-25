// Night fixes H, t2:fix-copypic: COPY x0,y0,x1,y1 TO tx,ty,p takes the box from picture p (0 or 1) and draws on the drawn one (chip command 5, parameter 14), in modes 2 and 5; without p the drawn picture is the source;
// another number is error 14 and draws nothing. Plain COPY's bytecode is unchanged. The FPGA board may lack this chip path: not tried.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit } from '../lib/p71.mjs';

export default async function run(ctx) {
  const bad = [];
  const ask = (tag, mode, lines, names, want) => {
    const k = kit(ctx);
    k.program([`MODE ${mode}`, 'INK 2 : PAPER 7 : CLS', ...lines, ...names.map((n, i) => `q${i} = ${n}`), 'PICTURE 0, 0', 'MODE 2 : PAPER 7 : INK 0 : CLS', ...names.map((n, i) => `PRINT q${i}`), 'INPUT z$']); k.run();
    const got = k.text().map((r) => r.trim()).filter((r) => /^\d+$/.test(r)).slice(0, names.length).join(' ');
    if (got !== want) bad.push(`${tag} (mode ${mode}): ${got || '(none), compile ' + k.cell('COMPILE_ERROR_CODE')[0] + ' error ' + k.cell('VM_ERROR_CODE')[0]} want ${want}`);
    else if (mode < 3 && k.K.attrsOff(0x38)) bad.push(`${tag}: records ${k.K.attrsOff(0x38)}`);   // the screen printed on after MODE 2 : PAPER 7 : INK 0 : CLS
  };
  // picture 1 has a box at 0,0; picture 0 has one at 32,0
  const TWO = ['PICTURE 1, 0 : CLS : BLOCK 0, 0, 7, 7', 'PICTURE 0, 0 : BLOCK 32, 0, 39, 7'];
  const AT = ['POINT(100, 50)', 'POINT(107, 57)', 'POINT(108, 50)', 'POINT(100, 58)'];
  for (const mode of [2, 5]) {
    ask('from picture 1', mode, [...TWO, 'COPY 0, 0, 7, 7 TO 100, 50, 1'], AT, '1 1 0 0');
    ask('from picture 0, named', mode, [...TWO, 'COPY 32, 0, 39, 7 TO 100, 50, 0'], AT, '1 1 0 0');
    ask('picture 1 has nothing at 32,0', mode, [...TWO, 'BLOCK 100, 50, 107, 57', 'p = 1', 'COPY 32, 0, 39, 7 TO 100, 50, p'], AT, '0 0 0 0');
    ask('no number: the drawn picture', mode, [...TWO, 'COPY 32, 0, 39, 7 TO 100, 50', 'COPY 0, 0, 7, 7 TO 200, 50'], [...AT, 'POINT(200, 50)'], '1 1 0 0 0');
    ask('whole cells', mode, [...TWO, 'COPY 0, 0, 15, 15 TO 96, 48, 1'], ['POINT(96, 48)', 'POINT(103, 55)', 'POINT(104, 48)'], '1 1 0');
  }
  for (const v of ['2', '-1', '256', '1.5 * 2']) {
    const k = kit(ctx);
    k.program(['INK 2 : BLOCK 0, 0, 7, 7', `COPY 0, 0, 7, 7 TO 100, 50, ${v}`, 'INPUT z$']); k.run();
    const e = k.cell('VM_ERROR_CODE')[0];
    if (e !== 14) bad.push(`picture ${v}: error ${e}, want 14`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : 'COPY ... TO tx,ty,p takes the box from picture p in modes 2 and 5 (whole cells too; the records of the screen printed on are $38); without p the drawn picture; 2, -1, 256 and 3 are error 14' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:fix-copypic');
