// P2.4 T2 t2:p24-break: BREAK (VM_HALTED non-zero) set (a) before an FS_READ and (b) between the pieces of a slow read: A = 66 each time, an owned handle is discarded, a user handle is left open;
// no ABORT was sent ($C2 is not 9: a BREAK never aborts, HW's rule, docs/parts/P2.4.md "ABORT").
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, part, partHandle } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [], files = { 'A.BIN': Uint8Array.from({ length: 5000 }, (_, i) => i & 255) };
  const mk = (opt = {}) => { const d = diskHost({ files, ...opt }), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S); K.boot(); return { d, m, K }; };
  { // (a) before the read, owned
    const { m, K } = mk();
    K.open(1, 'A.BIN', { h: 0 }); K.setHalt(1);
    const r = K.rdwr('read', 0, K.BUF, 5000);
    if (!r.carry || r.a !== 66) bad.push(`(a) owned: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
    if (K.own() !== 0 || partHandle(m, 0).state !== 'closed') bad.push(`(a) owned handle not discarded: FS_OWN ${K.own()} ${JSON.stringify(partHandle(m, 0))}`);
    if (part(m, 0xC2) === 9) bad.push('(a) an ABORT was sent');
    notes.push('(a) owned: 66, discarded, no ABORT');
  }
  { // (a) before the read, user handle
    const { m, K } = mk();
    K.open(1, 'A.BIN', { owned: false, h: 0 }); K.setHalt(1);
    const r = K.rdwr('read', 0, K.BUF, 5000);
    if (!r.carry || r.a !== 66) bad.push(`(a) user: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
    part(m, 0xC4, 0);
    if ((part(m, 0xC1) & 0x20) === 0) bad.push('(a) the user handle was closed by the BREAK');
    if (part(m, 0xC2) === 9) bad.push('(a) user: an ABORT was sent');
    notes.push('(a) user: 66, handle left open, no ABORT');
  }
  { // (b) between the pieces of a slow read (x100: about 2.4 frames a piece)
    const { m, K } = mk({ slow: 1500 * 100 * 8 });
    K.open(1, 'A.BIN', { owned: false, h: 0 });
    const r = K.rdwr('read', 0, K.BUF, 5000, { breakAfterFrames: 6 });
    if (!r.carry || r.a !== 66 || r.frames > 12) bad.push(`(b) slow read: ${JSON.stringify({ carry: r.carry, a: r.a, frames: r.frames })}`);
    part(m, 0xC4, 0);
    if ((part(m, 0xC1) & 0x20) === 0) bad.push('(b) the user handle was closed');
    if (part(m, 0xC2) === 9) bad.push('(b) an ABORT was sent');
    notes.push(`(b) slow read: 66 after ${r.frames} frames, handle left open, no ABORT`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-break');
