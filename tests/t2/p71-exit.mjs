// P7.1 t2:p71-exit: end, STOP, error, BREAK in a FLIP loop, an immediate statement and NEW: drawn = shown at the message; after the editor the pictures, offsets and $64 are 0; RUN and MODE clear picture 1.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, PIC } from '../lib/p71.mjs';
import { pressKeys, runFrames } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [];
  const editor = (k, tag) => {
    k.enter();
    const got = [k.v.mode, k.v.drawn, k.v.shown, k.v.offset.x, k.v.offset.y, k.reg(0x64) & 7].join();
    if (got !== '4,0,0,0,0,0') bad.push(`${tag}, editor: mode,drawn,shown,x,y,$64 = ${got}`);
  };
  const SETUP = 'FLIP : BLOCK 0, 0, 7, 7 : CAMERA 5, 6 : FLIP : CAMERA 7, 8';
  for (const [tag, lines, err] of [['end', [SETUP, 'PRINT "MSG"'], 0], ['STOP', [SETUP, 'PRINT "MSG"', 'STOP', 'PRINT "NO"'], 0], ['error', [SETUP, 'a = 1 / 0'], 5], ['mode 4', ['MODE 4', 'PICTURE 1, 1', 'CAMERA 3, 4', 'PRINT "MSG"'], 0]]) {
    const k = kit(ctx); k.program(lines); k.run();
    if (k.v.drawn !== k.v.shown || k.cell('VM_ERROR_CODE')[0] !== err) bad.push(`${tag}: drawn ${k.v.drawn}, shown ${k.v.shown}, error ${k.cell('VM_ERROR_CODE')[0]}`);
    if (err && (k.reg(0x64) & 7) !== 0) bad.push(`${tag}: $64 = ${k.reg(0x64)}`);
    if (!err && (k.reg(0x64) & 4)) bad.push(`${tag}: "with flip" still on`);
    if (err && !k.text().some((r) => /ZERO|ERROR/.test(r))) bad.push(`${tag}: the message is not on the shown picture: ${k.text().filter((r) => r.trim()).join(' / ')}`);
    editor(k, tag);
  }
  // BREAK in a FLIP loop
  {
    const k = kit(ctx); k.program(['FOR i = 1 TO 100000', 'CAMERA i, 0 : FLIP', 'NEXT i']); k.go(); runFrames(k.m, 30);
    pressKeys(k.m, [[0, 0], [7, 0]], true); runFrames(k.m, 5); k.wait(); pressKeys(k.m, [[0, 0], [7, 0]], false);
    if (k.cell('VM_ERROR_CODE')[0] !== 66 || k.v.drawn !== k.v.shown || (k.reg(0x64) & 7) !== 0) bad.push(`BREAK: error ${k.cell('VM_ERROR_CODE')[0]}, drawn ${k.v.drawn}, shown ${k.v.shown}, $64 ${k.reg(0x64)}`);
    k.key([32]); k.wait();
    editor(k, 'BREAK');
  }
  // immediate statement, then NEW
  {
    const k = kit(ctx); k.type(':PICTURE 1, 1 : CAMERA 9, 9 : PRINT "IMM"');
    if (k.v.drawn !== 1 || k.v.shown !== 1 || !k.text().some((r) => r.includes('IMM'))) bad.push(`immediate: drawn ${k.v.drawn}, shown ${k.v.shown}`);
    editor(k, 'immediate');
    k.type('NEW');
    if (k.v.drawn !== 0 || k.v.shown !== 0) bad.push('after NEW the pictures are not 0');
  }
  // D6: RUN and MODE clear picture 1
  {
    const k = kit(ctx);
    const dirty = () => { for (let i = PIC; i < PIC + 256 * 192; i++) if (k.v.ram[i] !== 7) return true; return false; };
    k.program(['PICTURE 1, 0 : BLOCK 0, 0, 40, 40', 'INPUT a$']); k.run();
    if (!dirty()) bad.push('D6 setup: nothing drawn on picture 1');
    k.enter(); k.enter();
    k.program(['INPUT a$']); k.run();
    if (dirty()) bad.push('RUN does not clear picture 1');
    k.enter(); k.enter();
    k.program(['PICTURE 1, 0 : BLOCK 0, 0, 40, 40', 'MODE 2', 'INPUT a$']); k.run();
    if (dirty()) bad.push('MODE does not clear picture 1');
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : 'end, STOP, error, BREAK, immediate and NEW leave the message visible and the editor with the motion state 0; RUN and MODE clear picture 1' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p71-exit');
