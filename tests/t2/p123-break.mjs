// P12.3 t2:p123-break (docs/parts/P12.3.md, acceptance tests): BREAK at INPUT, PAUSE, in a loop in the body and in the handler, and a storage BREAK are not caught.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, poke, runFrames, pressKeys } from '../lib/p123.mjs';
import { typeKeys, partHandle } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [], d = diskHost({ slow: 1500 * 400 }), s = kit(ctx, { disk: d });
  // RUN typed, not waited for
  const start = () => typeKeys(s.m, s.SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 600_000_000 });
  const keys = () => { pressKeys(s.m, [[0, 0], [7, 0]], true); runFrames(s.m, 30); s.F.wait(); pressKeys(s.m, [[0, 0], [7, 0]], false); };
  const after = (name) => {
    const t = s.rows().join('|');   // the program's listing is on the screen: only a whole row "CAUGHT" or "AFTER" is its output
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
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.join(' | ') : 'BREAK at INPUT, PAUSE, a loop in the body, in the handler and in an inner handler, and a storage BREAK: error 66, not caught; errors are still caught afterwards' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p123-break');
