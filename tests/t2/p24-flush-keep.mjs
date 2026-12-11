// P2.4 T2 t2:p24-flush-keep (plan review finding 3): a host with a recording flush(), capacity 400: 512 bytes written over a 50-byte OLD.BIN (two full buffers; the second fails in the
// background): FS_WRITE returns NC and the part's handle error is 0 (the failure is not visible yet); FS_CLOSE returns 4; flush was NEVER called (a browser or Pi host would keep the
// truncated file there); OLD.BIN is 50 bytes; handle closed, FS_OWN = 0. Memory host [M]; the browser and Pi hosts are read in app/disk-host.js, not run.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, part, partHandle, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const d = diskHost({ files: { 'OLD.BIN': new Uint8Array(50).fill(9) }, capacity: 400, flush: 'record' });
  const m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, (n) => ctx.sym('build-home', n)), bad = [], notes = [];
  K.boot();
  poke(m, K.BUF, K.bytes(512));
  let r = K.open(2, 'OLD.BIN'); if (r.carry) bad.push(`open ${r.a}`);
  r = K.rdwr('write', 0, K.BUF, 512);
  if (r.carry) bad.push(`FS_WRITE returned ${r.a}: the failure should not be visible yet`);
  const err = partHandle(m, 0).err;
  if (err !== 0) bad.push(`the part's handle error is ${err} before CLOSE`);
  r = K.close(0);
  if (!r.carry || r.a !== 4) bad.push(`FS_CLOSE: ${JSON.stringify({ carry: r.carry, a: r.a })}, wanted carry and 4`);
  if (d.kept.length !== 0) bad.push(`flush was called (kept sizes ${JSON.stringify(d.kept)})`);
  const old = d.get('OLD.BIN');
  if (!old || old.length !== 50) bad.push(`OLD.BIN is ${old ? old.length : 'gone'} B`);
  part(m, 0xC4, 0);
  if ((part(m, 0xC1) & 0x20) !== 0 || K.own() !== 0) bad.push(`handle open or FS_OWN ${K.own()}`);
  notes.push(`FS_WRITE 512 B: NC, handle error ${err}; FS_CLOSE: status 4; flush calls ${d.kept.length}; OLD.BIN ${old?.length} B`);
  // control: without the drain a FLUSH sent at once would have kept the truncated file: a plain (user) handle does call flush
  const d2 = diskHost({ capacity: 400, flush: 'record' }), m2 = ctx.machine('full', { images: 'build', disk: d2.host }), K2 = storageKit(m2, (n) => ctx.sym('build-home', n));
  K2.boot(); poke(m2, K2.BUF, K2.bytes(100));
  K2.open(2, 'U.BIN', { owned: false }); K2.rdwr('write', 0, K2.BUF, 100); part(m2, 0xC4, 0); part(m2, 0xC2, 5); K2.idle(3);
  if (d2.kept.length !== 1) bad.push(`control: the part's FLUSH command did not reach the recording host (${d2.kept.length} calls): the recorder is blind`);
  notes.push(`control: a FLUSH command reaches the recorder (${d2.kept.length} call)`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-flush-keep');
