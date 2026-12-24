// P13.D stage 2b t2:p13d-no-read (docs/parts/P13.D_drawing.md 4): over a program using the text and drawing words, the CPU reads the attribute copy $E800-$EAFF only in the two places that are not a colour
// question: TXT_CELL (the box words' cell drawer reads back the byte PXL_CELL has just written; stage 3) and B4_SCROLL (moves the copy; stage 6). No point, line, cursor, status row or message reads it.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker, bankSym } from '../lib/p127.mjs';
import { doorCounts, watchReads } from '../../tools/machine.mjs';

const WORDS = ['CLS : INK 2 : PAPER 6 : BRIGHT 1 : FLASH 1', 'PRINT "text"; : AT 3, 3 : PRINT "more"', 'BRIGHT 0 : FLASH 0 : INVERSE 1 : OVER 1 : PRINT "x" : INVERSE 0 : OVER 0',
  'PLOT 5, 5 : LINE 10, 10 TO 200, 100 : CIRCLE 100, 90, 30', 'BLOCK 20, 20, 60, 60 : FRAME 70, 70, 100, 100 : INVERT 30, 30, 90, 90 : CPLOT 5, 5', 'COPY 0, 0, 31, 31 TO 64, 64', 'FILL 150, 150',
  'a = POINT(5, 5) : a = PIXEL(5, 5) : a = ATTR(3, 3)', 'WINDOW 1, 2, 2, 10, 4 : WINDOW 1 : PRINT "w"; : WINDOW SCROLL 1 : WINDOW PAN 1 : CLS : WINDOW 0', 'WINDOW SCROLL 1', 'WINDOW', 'PICTURE 1, 1 : PLOT 9, 9 : PICTURE 0, 0 : FLIP',
  'FOR i = 1 TO 30 : PRINT i : NEXT i', 'AT 23, 0 : PRINT "' + 'z'.repeat(40) + '";'];

export default async function run(ctx) {
  const { bad, is, result } = checker();
  const k = kit(ctx), m = k.m, S = (n) => ctx.sym('build-home', n), B4 = (n) => bankSym(ctx, 4, n);
  const lo = S('ATTR_ADDR'), cell = S('TXT_CELL'), scroll = B4('B4_SCROLL'), scrollEnd = B4('B4_INVERT');
  const step = m.stepInstruction; let pc = 0, inCpu = false; const counts = { cell: 0, scroll: 0 }, other = new Set();
  m.stepInstruction = () => { pc = m.cpu.state.pc; inCpu = true; step(); inCpu = false; };
  const unwatch = watchReads(m, (a) => {
    if (inCpu && a >= lo && a < lo + 768) {
      if (pc >= cell && pc < cell + 40) counts.cell++;
      else if (pc >= scroll && pc < scrollEnd && doorCounts(m).command === 4) counts.scroll++;
      else other.add(`$${pc.toString(16)} (bank ${doorCounts(m).command})`);
    }
  });
  const r = k.run(WORDS);
  unwatch(); m.stepInstruction = step;
  is('the program ran', [r.ce, r.ve], [0, 0]);
  is('reads of the attribute copy from elsewhere', [...other].slice(0, 6), []);
  if (!counts.cell || !counts.scroll) bad.push(`the watch saw ${counts.cell} reads by TXT_CELL and ${counts.scroll} by B4_SCROLL: it proves nothing`);
  return result(`${WORDS.length} lines of text and drawing words: ${counts.cell} reads by TXT_CELL, ${counts.scroll} by B4_SCROLL, no other read of the copy`);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p13d-no-read');
