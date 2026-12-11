// P2.4 T2 t2:p24-name-in-open (plan review finding 2): a user handle 0 open for writing with 10 bytes, then an owned FS_OPEN of SAVE.BAS on handle 0: status 10, and after FS_CLOSE
// USER.TXT is 10 bytes with no name bytes in it (the first draft wrote "SAVE.BAS\0" into it); FS_ERASE through the open handle: 10.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const d = diskHost({ files: { 'R.BIN': new Uint8Array(20).fill(3) } });
  const m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, (n) => ctx.sym('build-home', n)), bad = [], notes = [];
  K.boot();
  poke(m, K.BUF, K.bytes(10, 5));
  let r = K.open(2, 'USER.TXT', { owned: false, h: 0 }); if (r.carry) bad.push(`user open ${r.a}`);
  r = K.rdwr('write', 0, K.BUF, 10); if (r.carry) bad.push(`user write ${r.a}`);
  r = K.open(2, 'SAVE.BAS', { owned: true, h: 0 });
  if (!r.carry || r.a !== 10) bad.push(`owned OPEN on the open handle: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
  if (K.own() !== 0) bad.push(`FS_OWN ${K.own()} after the refused OPEN`);
  r = K.erase('R.BIN', 0); if (!r.carry || r.a !== 10) bad.push(`FS_ERASE through the open handle: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
  if (d.get('R.BIN') === undefined) bad.push('R.BIN was erased through an open handle');
  r = K.close(0); if (r.carry) bad.push(`close ${r.a}`);
  const f = d.get('USER.TXT');
  if (!f || f.length !== 10 || !f.every((v, i) => v === K.bytes(10, 5)[i])) bad.push(`USER.TXT is ${f ? f.length : 'gone'} B: ${f ? JSON.stringify(Buffer.from(f.slice(10)).toString()) : ''}`);
  if (d.get('SAVE.BAS') !== undefined) bad.push('SAVE.BAS was created');
  notes.push(`owned OPEN on an open handle: 10, FS_ERASE: 10, USER.TXT ${f?.length} B with no name bytes`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-name-in-open');
