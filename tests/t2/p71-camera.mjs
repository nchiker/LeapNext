// P7.1 t2:p71-camera: the offset registers after CAMERA (negative and wrapping values), error 15 at 65536, and both halves always together while CAMERA runs every frame. (Wrap and the fixed band are the chip's.)
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, noCameraGuard } from '../lib/p71.mjs';
import { runUntil } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [];
  for (const [line, x, y] of [['CAMERA 100, 50', 100, 50], ['CAMERA 0 - 1, 0 - 2', -1, -2], ['CAMERA 40000, 3', -25536, 3], ['CAMERA 32767, 0 - 32767', 32767, -32767]]) {
    const k = kit(ctx); k.program([line, 'PAUSE 3', 'INPUT a$']); k.run();
    if (k.v.offset.x !== x || k.v.offset.y !== y) bad.push(`${line}: offset ${k.v.offset.x},${k.v.offset.y}`);
  }
  const e = kit(ctx); e.program(['CAMERA 65536, 0']); e.go(); e.wait();
  if (e.cell('VM_ERROR_CODE')[0] !== 15) bad.push(`CAMERA 65536: error ${e.cell('VM_ERROR_CODE')[0]}`);
  let values = 0, torn = 0;
  const FRAMES_SEEN = 400;   // the window between the two offset writes is a small part of a pass: a few hundred frames are needed for the mutant to tear
  const play = (speed, patch) => {
    const k = kit(ctx, { patch }); k.program(['FOR i = 1 TO 30000', 'CAMERA i, i', 'NEXT i', 'INPUT a$']);
    k.m.setSpeed(speed); k.go();
    const seen = k.frames(FRAMES_SEEN, () => [k.v.offset.x, k.v.offset.y]);
    // The program still runs and about one frame in eight ends inside CAMERA's far call (bank 5 shown): go on to the next opcode (or INPUT's key wait: at 8x the loop is over), where HOME is shown.
    if (runUntil(k.m, [k.S('VM_RUN.next'), k.S('IO_READ_KEY')], { maxInstr: 1_000_000, home: true }).status !== 'HIT') bad.push(`${speed}x: CAMERA did not return`);
    return { seen, half: seen.filter(([x, y]) => x !== y) };
  };
  for (const speed of [1, 8]) {
    torn += play(speed, noCameraGuard).half.length;
    const { seen, half } = play(speed);
    values += new Set(seen.map(([x]) => x)).size;
    if (half.length) bad.push(`${speed}x: ${half.length} frames with half an offset, first ${half[0]}`);
  }
  if (!torn) bad.push('the mutant without the CAMERA guard passes');
  if (values < 40) bad.push(`only ${values} different offsets seen`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `offsets exact, 65536 is error 15, ${values} frame values with x = y; the mutant without the guard tears ${torn} frames` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p71-camera');
