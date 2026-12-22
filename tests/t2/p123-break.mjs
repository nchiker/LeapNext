// P12.3 t2:p123-break (docs/parts/P12.3.md, acceptance tests): BREAK at INPUT, PAUSE, in a loop in the body and in the handler, and a storage BREAK are not caught.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, poke, runFrames, pressKeys, patchAt } from '../lib/p123.mjs';
import { typeKeys, partHandle } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [], d = diskHost({ slow: 1500 * 400 }), s = kit(ctx, { disk: d });
  // RUN typed, not waited for
  const start = () => typeKeys(s.m, s.SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 600_000_000 });
  const keys = () => { pressKeys(s.m, [[0, 0], [7, 0]], true); runFrames(s.m, 30); s.F.wait(); pressKeys(s.m, [[0, 0], [7, 0]], false); };
  const after = (name) => {
    const t = s.rows().join('|');   // the screen has the program's output and the message: only a whole row "CAUGHT" or "AFTER" is its output
    if (s.ve() !== 66 || s.rows().some((x) => x === 'CAUGHT' || x === 'AFTER') || s.byte('WH_LIVE') !== 0) bad.push(`${name}: error ${s.ve()}, WH_LIVE ${s.byte('WH_LIVE')}, screen "${t.slice(-80)}"`);
    s.F.dismiss(); s.end();
  };
  const block = (body, handler = ['PRINT "CAUGHT"']) => ['WHEN ERROR c', ...body, 'ELSE', ...handler, 'END WHEN', 'PRINT "AFTER"'];
  const LOOP = ['FOR i = 1 TO 100000', 'NEXT i'];
  s.prog(block(['INPUT a$'])); start(); s.F.wait(); keys();
  s.key(13); after('INPUT');   // INPUT sees BREAK at ENTER (the VM polls VM_HALTED at its loop, exrom_v2_vm_core.asm VM_RUN), as without a block
  s.prog(block(['PAUSE 0'])); start(); runFrames(s.m, 30); keys(); after('PAUSE');
  s.prog(block(LOOP)); start(); runFrames(s.m, 30); keys(); after('a loop in the body');
  s.prog(block(['PRINT 1 / 0'], LOOP)); start(); runFrames(s.m, 30); keys(); after('a loop in the handler');
  s.prog(['WHEN ERROR d', ...block(['PRINT 1 / 0'], LOOP), 'ELSE', 'PRINT "CAUGHT"', 'END WHEN']); start(); runFrames(s.m, 30); keys(); after('a loop in an inner handler');
  // storage: BREAK while OPEN waits for the slow host (error 66 raised in the bank, through GATE_ERR)
  s.prog(block(['h = OPEN("B.TXT", "w")'])); start();
  let f = 0;
  for (; f < 900 && !(partHandle(s.m, 0).opening || s.byte('FS_OWN') === 1); f++) runFrames(s.m, 1);
  if (f >= 900) bad.push('storage: OPEN never waited');
  poke(s.m, s.S('VM_HALTED'), [1]); s.F.wait(); after('storage');
  // the same programs still catch an error
  const r = s.exec(block(['PRINT 1 / 0']));
  if (r.text !== 'CAUGHT|AFTER') bad.push(`after the BREAKs: "${r.text}"`);
  // control (code review L1): the trap without its two BREAK tests and without its last one (the other guard is VM_RUN's poll of VM_HALTED): the storage BREAK is then handled, its code cleared
  {
    const noTests = (banks, home, c, S) => {
      const at = S('WHEN_TRAP'), a = S('VM_HALTED'), lo = a & 255, hi = a >> 8;
      patchAt(home, at, 16, [0xFE, 66, 0xC8], [null, null, 0]);                    // cp 66 / ret z
      patchAt(home, at, 24, [0x3A, lo, hi, 0xB7, 0xC0], [null, null, null, null, 0]);   // ld a,(VM_HALTED) / or a / ret nz
      patchAt(home, at, 128, [0xF3, 0x3A, lo, hi, 0xB7, 0x20, null], [null, null, null, null, null, 0, 0]);   // di / ... / jr nz,.brk
    };
    const d2 = diskHost({ slow: 1500 * 400 }), x = kit(ctx, { disk: d2, patch: noTests });
    x.prog(block(['h = OPEN("B.TXT", "w")'])); typeKeys(x.m, x.SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 600_000_000 });
    let n = 0;
    for (; n < 900 && !(partHandle(x.m, 0).opening || x.byte('FS_OWN') === 1); n++) runFrames(x.m, 1);
    poke(x.m, x.S('VM_HALTED'), [1]); x.F.wait();
    if (n >= 900 || x.ve() === 66) bad.push(`control: without the trap's BREAK tests the storage BREAK still ends with error ${x.ve()} (OPEN waited: ${n < 900})`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.join(' | ') : 'BREAK at INPUT, PAUSE, a loop in the body, in the handler and in an inner handler, and a storage BREAK: error 66, not caught; errors are still caught afterwards; control (the trap without its BREAK tests) handles the storage BREAK' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p123-break');
