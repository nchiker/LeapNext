// P2.4 T2 t2:p24-roundtrip: write then read back through the bank-6 driver (docs/parts/P2.4.md "Acceptance tests"): sizes 0, 1, 255, 256, 257, 1,000 and 4,096 bytes on c: and on m:
// (after a FORMAT_VOLUME set-up through part()), contents and sizes equal; append (the old size comes back in HL/DE); two readers of one file; the $CC XOR register equals the host's XOR.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, part, peek, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const d = diskHost(), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, (n) => ctx.sym('build-home', n)), bad = [], notes = [];
  K.boot();
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  // m: is made by FORMAT_VOLUME (command 10; $C8-$CB = size in KB): 16 KB
  part(m, 0xC8, 16); part(m, 0xC9, 0); part(m, 0xCA, 0); part(m, 0xCB, 0); part(m, 0xC2, 10); K.idle(4);
  if (!(part(m, 0xCD) & 2)) bad.push('m: was not made by FORMAT_VOLUME');
  for (const vol of [0, 1]) for (const n of [0, 1, 255, 256, 257, 1000, 4096]) {
    const name = `R${n}.BIN`, data = K.bytes(n, n + vol);
    poke(m, K.BUF, data.length ? data : [0]);
    let r = K.open(2, name, { vol, owned: false, h: 0 });
    if (r.carry) { bad.push(`${vol ? 'm' : 'c'}: ${n}: open write status ${r.a}`); continue; }
    if (n) { r = K.rdwr('write', 0, K.BUF, n); if (r.carry || r.de !== 0) bad.push(`${vol ? 'm' : 'c'}: ${n}: write status ${r.a} carry ${r.carry} de ${r.de}`); }
    r = K.close(0); if (r.carry) bad.push(`${vol ? 'm' : 'c'}: ${n}: close write status ${r.a}`);
    r = K.open(1, name, { vol, owned: false, h: 0 });
    if (r.carry) { bad.push(`${vol ? 'm' : 'c'}: ${n}: open read status ${r.a}`); continue; }
    const size = r.hl | (r.de << 16);
    if (size !== n) bad.push(`${vol ? 'm' : 'c'}: ${n}: size ${size}`);
    poke(m, K.BUF, new Uint8Array(n + 8).fill(0xEE));
    r = K.rdwr('read', 0, K.BUF, n + 3);   // 3 more than the file holds: end of file, DE = 3 not read
    if (r.carry || r.de !== 3) bad.push(`${vol ? 'm' : 'c'}: ${n}: read status ${r.a} carry ${r.carry} not-read ${r.de} (want 3)`);
    if (!same(peek(m, K.BUF, n), data)) bad.push(`${vol ? 'm' : 'c'}: ${n}: data differ`);
    if (n && peek(m, K.BUF + n, 1)[0] !== 0xEE) bad.push(`${vol ? 'm' : 'c'}: ${n}: a byte past the end was written`);
    if (vol === 0) { const x = data.reduce((a, v) => a ^ v, 0); if (part(m, 0xCC) !== x) bad.push(`${n}: $CC XOR ${part(m, 0xCC)} != ${x}`); }
    r = K.close(0); if (r.carry) bad.push(`${vol ? 'm' : 'c'}: ${n}: close read status ${r.a}`);
    if (vol === 0 && !(d.get(name) && same(d.get(name), data))) bad.push(`c: ${n}: the host holds other bytes`);
  }
  notes.push('c: and m: x 7 sizes: contents, sizes, end of file (DE = bytes not read) and $CC XOR equal');
  // append: the old size comes back, the new bytes follow the old ones
  poke(m, K.BUF, K.bytes(10, 99));
  let r = K.open(3, 'R257.BIN', { owned: false, h: 2 });
  if (r.carry || (r.hl | (r.de << 16)) !== 257) bad.push(`append open: status ${r.a} old size ${r.hl}`);
  r = K.rdwr('write', 2, K.BUF, 10); if (r.carry) bad.push(`append write ${r.a}`);
  r = K.close(2); if (r.carry) bad.push(`append close ${r.a}`);
  const f = d.get('R257.BIN');
  if (!f || f.length !== 267 || !same(f.subarray(257), K.bytes(10, 99)) || !same(f.subarray(0, 257), K.bytes(257, 257))) bad.push('append: the file is not old + new');
  notes.push('append 10 B to 257 B -> 267 B');
  // two readers of one file
  r = K.open(1, 'R1000.BIN', { owned: false, h: 0 }); const r1 = K.open(1, 'R1000.BIN', { owned: false, h: 1 });
  if (r.carry || r1.carry) bad.push(`two readers: open ${r.a} / ${r1.a}`);
  else {
    K.rdwr('read', 0, K.BUF2, 500); K.rdwr('read', 1, K.BUF2 + 0x400, 1000);
    if (!same(peek(m, K.BUF2, 500), K.bytes(1000, 1000).subarray(0, 500)) || !same(peek(m, K.BUF2 + 0x400, 1000), K.bytes(1000, 1000))) bad.push('two readers: data differ');
    K.close(0); K.close(1);
  }
  notes.push('two readers of one file');
  if (K.own() !== 0 || K.wr() !== 0) bad.push(`bits left: FS_OWN ${K.own()} FS_WR ${K.wr()}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-roundtrip');
