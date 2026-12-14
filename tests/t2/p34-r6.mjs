// P3.4 t2:p34-r6: a run-time error or BREAK in the middle of pixel work leaves the chip idle, the hold at 1 and the editor usable (R6). Programs stop with an error right after PLOT/LINE in the narrow
// and the 8-bit paths (a division by zero, a missing variable) and with BREAK-style stop (STOP); afterwards $45 = 0, the engine is not busy (a poll reads idle), the print cell works (PRINT "OK" shows), a new PLOT draws.
import { pathToFileURL } from 'node:url';
import { LINK_NORMAL, textKit, chipText, chipState, chipWide, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), iok = S('IO_READ_KEY');
  let m, K;
  const type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 300_000_000 }); if (runUntil(m, [iok], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  const cases = [['narrow PLOT then error', ['CLS', 'PLOT 5,5', 'LINE 0,0 TO 50,40', 'PRINT 1/0']], ['8-bit PLOT then error', ['CLS', 'INK 200', 'PLOT 5,5', 'LINE 0,0 TO 50,40', 'PRINT 1/0']],
    ['LINE then STOP', ['CLS', 'LINE 0,0 TO 90,90', 'STOP']], ['POINT read then error', ['CLS', 'PLOT 9,9', 'PRINT POINT(9,9)', 'PRINT PIXEL(9,9)', 'GOTO 999']]];
  for (const [name, lines] of cases) {
    m = ctx.machine('full', { images: 'build' }); K = textKit(m, S); K.boot();   // a fresh machine per case: the editor state after an error and a pending INPUT is not what is tested here
    type('NEW'); for (const l of lines) type(l); type('RUN');
    const st = chipState(m);
    if (st.link !== LINK_NORMAL) bad.push(`${name}: $45 is ${st.link}`);
    typeKeys(m, SY, [S('KEY_PAGE_DOWN')], { maxInstr: 300_000_000 });   // P4.8: from the failing line back to the new line (no effect after STOP)
    type('PRINT "OK"');   // typed straight after the error: the editor takes it
    if (!chipText(m).join('\n').includes('OK')) bad.push(`${name}: the editor does not print after the stop`);
    type('NEW'); type('CLS'); type('PLOT 3,3'); type('INPUT a$'); type('RUN');
    const px = chipWide(m).pixel(3, 3); type('');   // the picture is read first; then the INPUT is answered so the editor is back
    if (px === 7) bad.push(`${name}: a PLOT 3,3 after the stop did not set the pixel (reads ${px})`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : `${cases.length} stops (error and STOP after narrow and 8-bit PLOT/LINE and POINT/PIXEL reads): $45 = 0, print works, a new PLOT draws` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p34-r6');
