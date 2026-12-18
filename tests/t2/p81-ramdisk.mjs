// P8.1 t2:p81-ramdisk: RAMDISK kb makes m: (1 to 1,024 KB), RAMDISK 0 removes it, 1,025 is error 24, a negative size 14, an open m: handle 30; m: and its files stay over NEW; m: is full at its size (error 24).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, part } from '../lib/p81.mjs';
import { partPut, partGet, runFrames } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const d = diskHost({ files: { 'S.DAT': Uint8Array.from({ length: 3000 }, (_, i) => i & 255) } });
  const k = kit(ctx, { disk: d });
  const go = (line) => { k.program([line]); k.run(); return k.err(); };
  const free = () => { const r = k.text().filter((x) => /BYTES FREE/.test(x)).pop(); return r ? +r.split(' ')[0] : -1; };
  if (go('FILES "m:"') !== 21) bad.push(`no m: yet: ${k.err()}`);
  for (const kb of [1, 64, 1024]) {
    if (go(`RAMDISK ${kb}`) !== 0) { bad.push(`RAMDISK ${kb}: error ${k.err()}`); continue; }
    go('FILES "m:"');
    if (k.err() !== 0 || free() > kb * 1024 || free() < kb * 1024 - 4096) bad.push(`RAMDISK ${kb}: free ${free()}, error ${k.err()}`);
  }
  notes.push('1, 64 and 1,024 KB make an empty m:');
  if (go('RAMDISK 1025') !== 24) bad.push(`1,025 KB: ${k.err()}`);
  if (go('RAMDISK 0 - 1') !== 14) bad.push(`negative: ${k.err()}`);
  notes.push('1,025 KB is 24, negative is 14');
  go('RAMDISK 2'); partPut(k.m, 1, 'KEEP.DAT', Uint8Array.from([1, 2, 3]));
  k.program(['COPY "S.DAT" TO "m:BIG.DAT"']); k.run();
  if (k.err() !== 24) bad.push(`a 3,000 B file into a 2 KB m: gave ${k.err()}`);
  k.program(['PRINT 1']); k.type('NEW');
  go('FILES "m:"');
  if (!k.text().some((r) => /KEEP\.DAT\s+3/.test(r))) bad.push('m: lost KEEP.DAT over NEW');
  notes.push('a full m: gives 24 and m: with its files stays over NEW');
  // an open m: handle: RAMDISK is refused (status 10: error 30)
  k.program(['RAMDISK 8']);   // (NEW closes every handle: the handle is opened after the program is typed)
  part(k.m, 0xC4, 0); for (const c of 'KEEP.DAT') part(k.m, 0xC7, c.charCodeAt(0)); part(k.m, 0xC7, 0); part(k.m, 0xCD, 1); part(k.m, 0xC2, 1); runFrames(k.m, 4);
  k.run();
  if (k.err() !== 30) bad.push(`RAMDISK with an open m: handle: ${k.err()}`);
  part(k.m, 0xC4, 0); part(k.m, 0xC2, 4); runFrames(k.m, 4);
  if (go('RAMDISK 0') !== 0 || go('FILES "m:"') !== 21) bad.push(`RAMDISK 0: ${k.err()}`);
  notes.push('an open m: handle 30; RAMDISK 0 removes m: (FILES "m:" is 21)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p81-ramdisk');
