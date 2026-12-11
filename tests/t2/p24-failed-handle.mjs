// P2.4 T2 t2:p24-failed-handle (PLAN: "a failed handle never loops", STORAGE.md:33-35): fail { read after 2 }: FS_READ -> 6; a SECOND read on the same user handle returns 6 in at most 2 frames
// and 400 instructions [P2.4 note: 297], with no more $C7 access (the part's byte counter $CC is unchanged); FS_CLOSE -> 6 and leaves the handle fresh; the next read -> 10 (closed handle).
// The same for fail { write after 1 } (the error shows on a later piece or at CLOSE) and for fail { open }, which leaves FS_WR = 0 for that handle.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, part, partHandle, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [], files = { 'F.DAT': Uint8Array.from({ length: 3000 }, (_, i) => i & 255) };
  const mk = (opt) => { const d = diskHost({ files, ...opt }), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S); K.boot(); return { d, m, K }; };
  {
    const { m, K } = mk({ fail: { method: 'read', after: 2 } });
    let r = K.open(1, 'F.DAT', { owned: false, h: 0 }); if (r.carry) bad.push(`open ${r.a}`);
    r = K.rdwr('read', 0, K.BUF, 3000); if (!r.carry || r.a !== 6) bad.push(`first read: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
    part(m, 0xC4, 0); const x = part(m, 0xCC);
    r = K.rdwr('read', 0, K.BUF, 100);
    if (!r.carry || r.a !== 6 || r.frames > 2 || r.instr > 400) bad.push(`second read on the failed handle: ${JSON.stringify({ carry: r.carry, a: r.a, frames: r.frames, instr: r.instr })}`);
    part(m, 0xC4, 0); if (part(m, 0xCC) !== x) bad.push('the second read touched $C7 (the byte counter moved)');
    notes.push(`second read on the failed handle: 6 in ${r.frames} frame(s), ${r.instr} instructions`);
    r = K.close(0); if (!r.carry || r.a !== 6) bad.push(`close of the failed handle: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
    if (partHandle(m, 0).state !== 'closed' || partHandle(m, 0).err !== 0) bad.push(`the handle is not fresh: ${JSON.stringify(partHandle(m, 0))}`);
    r = K.rdwr('read', 0, K.BUF, 100); if (!r.carry || r.a !== 10) bad.push(`read on the closed handle: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
  }
  {
    const { m, K } = mk({ fail: { method: 'write', after: 1 } });
    poke(m, K.BUF, K.bytes(900));
    let r = K.open(2, 'W.DAT', { owned: false, h: 0 }); if (r.carry) bad.push(`open write ${r.a}`);
    r = K.rdwr('write', 0, K.BUF, 900);
    if (!r.carry || r.a !== 6) bad.push(`failed flush on a later piece: ${JSON.stringify({ carry: r.carry, a: r.a, frames: r.frames })}`);
    r = K.rdwr('write', 0, K.BUF, 10); if (!r.carry || r.a !== 6 || r.frames > 2) bad.push(`second write: ${JSON.stringify({ carry: r.carry, a: r.a, frames: r.frames })}`);
    r = K.close(0); if (!r.carry || r.a !== 6) bad.push(`close after the failed write: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
    notes.push('failed write: 6 at a later piece, again at once, and at CLOSE');
  }
  {
    const { K } = mk({ fail: { method: 'open', after: 1 } });
    let r = K.open(1, 'F.DAT', { owned: false, h: 1 });
    if (!r.carry || r.a !== 6) bad.push(`failed OPEN: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
    if (K.wr() !== 0 || K.own() !== 0) bad.push(`failed OPEN left bits: FS_WR ${K.wr()} FS_OWN ${K.own()}`);
    notes.push('failed OPEN: 6, FS_WR 0');
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-failed-handle');
