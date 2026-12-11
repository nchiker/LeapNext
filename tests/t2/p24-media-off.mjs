// P2.4 T2 t2:p24-media-off: media off (the part's error 1) before OPEN read, OPEN write and ERASE: status 1, no owned bit, the part shows the handle closed; FS_TO_BASIC(1) = 21;
// media pulled in the middle of a read: the first piece is fine, then 1, and the owned handle is unwound (docs/parts/P2.4.md "Error mapping").
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, part, FS_ENTRY } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const d = diskHost({ files: { 'A.BIN': new Uint8Array(10).fill(7), 'BIG.DAT': new Uint8Array(2000).fill(5) }, mediaOn: false });
  const m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, (n) => ctx.sym('build-home', n)), bad = [], notes = [];
  K.boot();
  const closed = (h) => { part(m, 0xC4, h); return (part(m, 0xC1) & 0x20) === 0; };
  let r = K.open(1, 'A.BIN'); if (!r.carry || r.a !== 1) bad.push(`open read: ${JSON.stringify(r)}`);
  r = K.open(2, 'B.BIN'); if (!r.carry || r.a !== 1) bad.push(`open write: ${JSON.stringify(r)}`);
  r = K.erase('A.BIN', 2); if (!r.carry || r.a !== 1) bad.push(`erase: ${JSON.stringify(r)}`);
  if (K.own() !== 0 || K.wr() !== 0) bad.push(`bits: FS_OWN ${K.own()} FS_WR ${K.wr()}`);
  if (!closed(0) || !closed(2)) bad.push('the part shows a handle open');
  notes.push('open read, open write, erase: status 1, no bits, handles closed');
  r = K.call(FS_ENTRY.tobasic, { a: 1 }); if (r.a !== 21) bad.push(`FS_TO_BASIC(1) = ${r.a}`);
  // media pulled mid-read: 1,500 of 2,000 bytes asked, the first 256-byte piece is already buffered
  d.setMedia(true);
  r = K.open(1, 'BIG.DAT'); if (r.carry) bad.push(`reopen ${r.a}`);
  r = K.rdwr('read', 0, K.BUF, 300); if (r.carry || r.de !== 0) bad.push(`read 300: ${JSON.stringify(r)}`);
  d.setMedia(false);
  r = K.rdwr('read', 0, K.BUF, 1500);
  if (!r.carry || r.a !== 1) bad.push(`media pulled mid-read: ${JSON.stringify(r)}`);
  if (K.own() !== 0 || !closed(0)) bad.push(`after the pull: FS_OWN ${K.own()}, handle closed ${closed(0)}`);
  notes.push(`media pulled mid-read: status 1 after ${r.frames} frame(s), owned handle unwound`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-media-off');
