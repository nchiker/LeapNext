// P13.D stage 6a t2:p13d-no-copy (docs/parts/P13.D_drawing.md 8.1): the attribute copy is gone, so over a program using the text and drawing words the CPU neither reads nor writes its old 768 bytes
// $E800-$EAFF. Control: a planted read and write there are seen by the same watch.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker } from '../lib/p127.mjs';
import { watchReads, watchWrites, textKit, poke } from '../../tools/machine.mjs';

const WORDS = ['CLS : INK 2 : PAPER 6 : BRIGHT 1 : FLASH 1', 'PRINT "text"; : AT 3, 3 : PRINT "more"', 'BRIGHT 0 : FLASH 0 : INVERSE 1 : OVER 1 : PRINT "x" : INVERSE 0 : OVER 0',
  'PLOT 5, 5 : LINE 10, 10 TO 200, 100 : CIRCLE 100, 90, 30', 'BLOCK 20, 20, 60, 60 : FRAME 70, 70, 100, 100 : INVERT 30, 30, 90, 90 : CPLOT 5, 5', 'COPY 0, 0, 31, 31 TO 64, 64', 'FILL 150, 150',
  'a = POINT(5, 5) : a = PIXEL(5, 5) : a = ATTR(3, 3)', 'WINDOW 1, 2, 2, 10, 4 : WINDOW 1 : PRINT "w"; : WINDOW SCROLL 1 : WINDOW PAN 1 : CLS : WINDOW 0', 'WINDOW SCROLL 1', 'WINDOW', 'PICTURE 1, 1 : PLOT 9, 9 : PICTURE 0, 0 : FLIP',
  'FOR i = 1 TO 30 : PRINT i : NEXT i', 'AT 23, 0 : PRINT "' + 'z'.repeat(40) + '";'];

export default async function run(ctx) {
  const { is, result } = checker();
  const k = kit(ctx), m = k.m, S = (n) => ctx.sym('build-home', n);
  const lo = 0xE800, hi = 0xEB00, seen = new Set(); let inCpu = false, pc = 0;
  const step = m.stepInstruction;
  m.stepInstruction = () => { pc = m.cpu.state.pc; inCpu = true; step(); inCpu = false; };
  const unwrite = watchWrites(m, (a) => { if (inCpu && a >= lo && a < hi) seen.add(`write $${a.toString(16)} at ${pc.toString(16)}`); });
  const unwatch = watchReads(m, (a) => { if (inCpu && a >= lo && a < hi) seen.add(`read $${a.toString(16)} at $${pc.toString(16)}`); });
  const r = k.run(WORDS);
  is('the program ran', [r.ce, r.ve], [0, 0]);
  is('accesses of $E800-$EAFF', [...seen].slice(0, 6), []);
  // control: ld a,($E900) / ld ($EAFF),a / ret, called while the watch is on
  seen.clear();
  const K = textKit(m, S); poke(m, 0xF940, [0x3A, 0x00, 0xE9, 0x32, 0xFF, 0xEA, 0xC9]); K.call(0xF940);
  is('control: the planted read and write are seen', [...seen].map((x) => x.split(' at ')[0]).sort(), ['read $e900', 'write $eaff']);
  unwatch(); unwrite(); m.stepInstruction = step;
  return result(`${WORDS.length} lines of text and drawing words: no CPU read or write of $E800-$EAFF; a planted read and write are seen`);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p13d-no-copy');
