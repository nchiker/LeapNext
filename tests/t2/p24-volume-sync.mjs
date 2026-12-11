// P2.4 T2 t2:p24-volume-sync (plan review finding 4): an m: read handle 0 healthy, c: media off, a failed FS_ERASE of a name on handle 1 (a stale ERROR in the part), then FS_READ on
// handle 0: NC (the first draft sent its INFO to c: and returned carry, A = 1). FS_WR bit 4+n is set for an m: handle and clear after FS_CLOSE. Control: a failed refill of handle 0
// is still reported (6), with the same stale ERROR in front of it.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, part, poke, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [];
  const d = diskHost(), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S);
  K.boot();
  part(m, 0xC8, 4); part(m, 0xC9, 0); part(m, 0xCA, 0); part(m, 0xCB, 0); part(m, 0xC2, 10); K.idle(4);   // m: = 4 KB
  poke(m, K.BUF, K.bytes(300));
  let r = K.open(2, 'X.BIN', { vol: 1, owned: false, h: 0 }); K.rdwr('write', 0, K.BUF, 300); r = K.close(0); if (r.carry) bad.push(`m: write+close ${r.a}`);
  r = K.open(1, 'X.BIN', { vol: 1, owned: false, h: 0 }); if (r.carry) bad.push(`m: open read ${r.a}`);
  if (K.wr() !== 0x10) bad.push(`FS_WR after an m: read open is ${K.wr().toString(16)}, wanted 10`);
  d.setMedia(false);
  r = K.erase('NOPE.BIN', 1); if (!r.carry || r.a !== 1) bad.push(`failed erase on c: (media off): ${JSON.stringify({ carry: r.carry, a: r.a })}`);
  r = K.rdwr('read', 0, K.BUF2, 100);
  if (r.carry || r.de !== 0) bad.push(`FS_READ on the healthy m: handle: ${JSON.stringify({ carry: r.carry, a: r.a, de: r.de })} (wanted NC, DE 0)`);
  notes.push('healthy m: handle read after a stale c: ERROR: NC');
  r = K.close(0); if (r.carry) bad.push(`close m: ${r.a}`);
  if (K.wr() !== 0) bad.push(`FS_WR ${K.wr()} after FS_CLOSE`);
  // owned variant: not discarded
  d.setMedia(true);
  r = K.open(1, 'X.BIN', { vol: 1, owned: true, h: 0 }); d.setMedia(false); K.erase('NOPE.BIN', 1);
  r = K.rdwr('read', 0, K.BUF2, 100); if (r.carry) bad.push(`owned m: read after the stale error: ${r.a}`);
  if (K.own() !== 1) bad.push(`the owned m: handle was discarded (FS_OWN ${K.own()})`);
  K.close(0);
  notes.push('owned m: handle not discarded');
  // control: the same stale ERROR, then a real failed refill on handle 0 of a c: file
  const d2 = diskHost({ files: { 'F.DAT': new Uint8Array(3000).fill(2) }, fail: { method: 'read', after: 2 } }), m2 = ctx.machine('full', { images: 'build', disk: d2.host }), K2 = storageKit(m2, S);
  K2.boot();
  K2.open(1, 'F.DAT', { owned: false, h: 0 }); K2.erase('NOPE.BIN', 1);
  r = K2.rdwr('read', 0, K2.BUF, 3000);
  if (!r.carry || r.a !== 6) bad.push(`control: a failed refill behind a stale ERROR: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
  notes.push('control: a failed refill is still reported (6)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-volume-sync');
