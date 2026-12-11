// P2.4 T2 t2:p24-direction (plan review finding 5): FS_WRITE of 10 bytes on a READ handle: carry, A = 10 (the first draft returned NC and dropped the bytes); FS_READ on a WRITE handle: 10;
// FS_READ and FS_WRITE on a CLOSED handle: 10 (the first draft gave 6 from the no-progress guard); the part's byte counters and the host contents unchanged; an owned
// wrong-direction handle is unwound.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, part, peek, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const d = diskHost({ files: { 'R.BIN': new Uint8Array(100).fill(4) } });
  const m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, (n) => ctx.sym('build-home', n)), bad = [], notes = [];
  K.boot();
  poke(m, K.BUF, K.bytes(10)); poke(m, K.BUF2, new Uint8Array(16).fill(0xEE));
  const is10 = (r, what) => { if (!r.carry || r.a !== 10) bad.push(`${what}: ${JSON.stringify({ carry: r.carry, a: r.a })}`); };
  const closed = (h) => { part(m, 0xC4, h); return (part(m, 0xC1) & 0x20) === 0; };
  let r = K.open(1, 'R.BIN', { owned: false, h: 1 }); if (r.carry) bad.push(`open read ${r.a}`);
  const xor0 = (part(m, 0xC4, 1), part(m, 0xCC));
  r = K.rdwr('write', 1, K.BUF, 10); is10(r, 'write on a read handle');
  if (part(m, 0xCC) !== xor0) bad.push('the write on a read handle moved the byte counter ($CC)');
  r = K.rdwr('read', 1, K.BUF2, 5); if (r.carry || r.de !== 0) bad.push(`the read handle still reads: ${JSON.stringify(r)}`);
  K.close(1);
  r = K.rdwr('read', 1, K.BUF2, 5); is10(r, 'read on a closed handle');
  r = K.rdwr('write', 1, K.BUF, 5); is10(r, 'write on a closed handle');
  r = K.open(2, 'W.BIN', { owned: false, h: 2 }); if (r.carry) bad.push(`open write ${r.a}`);
  poke(m, K.BUF2, new Uint8Array(16).fill(0xEE));
  r = K.rdwr('read', 2, K.BUF2, 5); is10(r, 'read on a write handle');
  if (peek(m, K.BUF2, 1)[0] !== 0xEE) bad.push('the refused read wrote into the buffer');
  K.close(2);
  if (d.get('W.BIN')?.length !== 0 || d.get('R.BIN')?.length !== 100) bad.push(`host contents changed: W.BIN ${d.get('W.BIN')?.length}, R.BIN ${d.get('R.BIN')?.length}`);
  notes.push('write on read: 10; read on write: 10; read and write on a closed handle: 10; counters and host unchanged');
  // an owned wrong-direction handle is unwound
  r = K.open(1, 'R.BIN', { owned: true, h: 3 }); if (r.carry) bad.push(`owned open ${r.a}`);
  r = K.rdwr('write', 3, K.BUF, 10); is10(r, 'owned write on a read handle');
  if (K.own() !== 0 || !closed(3)) bad.push(`owned wrong-direction handle not unwound: FS_OWN ${K.own()}, closed ${closed(3)}`);
  notes.push('an owned wrong-direction handle is unwound (FS_OWN 0, part closed)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-direction');
