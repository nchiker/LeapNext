// P2.4 T2 t2:p24-slow-x100: a host 100 times slower (createSlowDisk, 1500 * 100 * 8 ticks a call = 150,000 T a piece, HW tests/storage-speed.mjs): open, read 3,000 bytes, write 3,000 bytes,
// close all succeed, the data is equal, the read takes at most 40 frames [P2.4 note: 29], and every wait stays far below the 180-frame deadline (PLAN: "slow host x100").
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, peek, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const data = Uint8Array.from({ length: 3000 }, (_, i) => (i * 7 + 1) & 255), bad = [], notes = [];
  const d = diskHost({ files: { 'S.DAT': data }, slow: 1500 * 100 * 8 });
  const m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, (n) => ctx.sym('build-home', n));
  K.boot();
  let r = K.open(1, 'S.DAT', { owned: false }); if (r.carry) bad.push(`open ${r.a}`);
  notes.push(`open ${r.frames} frames`);
  const fo = r.frames;
  r = K.rdwr('read', 0, K.BUF, 3000);
  if (r.carry || r.de !== 0) bad.push(`read: ${JSON.stringify({ carry: r.carry, a: r.a, de: r.de })}`);
  if (r.frames > 40) bad.push(`the 3,000-byte read took ${r.frames} frames (limit 40)`);
  if (!peek(m, K.BUF, 3000).every((v, i) => v === data[i])) bad.push('read data differ');
  notes.push(`read 3,000 B ${r.frames} frames (${(r.frames / 12).toFixed(1)} a piece)`);
  const fr = r.frames;
  r = K.close(0); if (r.carry) bad.push(`close ${r.a}`); notes.push(`close ${r.frames} frames`);
  poke(m, K.BUF2, data.subarray(0, 2304));
  r = K.open(2, 'W.DAT', { owned: true }); if (r.carry) bad.push(`open write ${r.a}`);
  r = K.rdwr('write', 0, K.BUF2, 2304); if (r.carry || r.de !== 0) bad.push(`write: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
  const fw = r.frames;
  r = K.close(0); if (r.carry) bad.push(`close write ${r.a}`);
  const w = d.get('W.DAT');
  if (!w || w.length !== 2304 || !w.every((v, i) => v === data[i])) bad.push(`the host holds ${w ? w.length : 'no'} bytes of W.DAT`);
  if (Math.max(fo, fr, fw, r.frames) >= 180) bad.push('a wait reached the 180-frame deadline');
  notes.push(`write 2,304 B ${fw} frames, owned close ${r.frames} frames`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-slow-x100');
