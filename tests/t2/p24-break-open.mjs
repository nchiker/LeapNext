// P2.4 T2 t2:p24-break-open (plan review finding 1): an owned OPEN that BREAK interrupts leaves no handle behind. A slow x100 host (1500 * 100 * 8 ticks a call), an owned OPEN of a
// 100-byte file, BREAK set after 1 frame: A = 66, FS_OWN = 0 at once; after the host answers (20 frames) the part shows handle 0 CLOSED (not "state read"), and the next owned OPEN of
// handle 0 succeeds (the first draft gave 10). A hung host, BREAK 5 frames in: A = 66 after at most 112 frames, handle closed. A user (not owned) OPEN with BREAK leaves the OPEN
// queued: the caller's FS_CLOSE succeeds.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, partHandle } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [], files = { 'A.BIN': new Uint8Array(100).fill(6) };
  const mk = (slow) => { const d = diskHost({ files, slow }), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S); K.boot(); return { d, m, K }; };
  {
    const { m, K } = mk(1500 * 100 * 8);
    let r = K.open(1, 'A.BIN', {}, { breakAfterFrames: 1 });
    if (!r.carry || r.a !== 66) bad.push(`slow x100: ${JSON.stringify({ carry: r.carry, a: r.a, frames: r.frames })}`);
    if (K.own() !== 0) bad.push(`slow x100: FS_OWN ${K.own()}`);
    K.setHalt(0); K.idle(20);
    const h = partHandle(m, 0);
    if (h.state !== 'closed' || h.opening) bad.push(`slow x100: after 20 frames the part's handle 0 is ${JSON.stringify(h)}`);
    r = K.open(1, 'A.BIN'); if (r.carry) bad.push(`slow x100: the next owned OPEN of handle 0 gave ${r.a}`);
    K.close(0);
    notes.push(`slow x100: 66 after the BREAK, FS_OWN 0, handle closed, next OPEN ok`);
  }
  {
    const { m, K } = mk(1e12);
    const r = K.open(1, 'A.BIN', {}, { breakAfterFrames: 5 });
    if (!r.carry || r.a !== 66 || r.frames > 112) bad.push(`hung: ${JSON.stringify({ carry: r.carry, a: r.a, frames: r.frames })} (wanted 66 within 112 frames)`);
    if (K.own() !== 0 || partHandle(m, 0).state !== 'closed') bad.push(`hung: FS_OWN ${K.own()}, part handle ${JSON.stringify(partHandle(m, 0))}`);
    notes.push(`hung host: 66 after ${r.frames} frames, handle closed`);
  }
  {
    const { m, K } = mk(1500 * 100 * 8);
    let r = K.open(1, 'A.BIN', { owned: false }, { breakAfterFrames: 1 });
    if (!r.carry || r.a !== 66) bad.push(`user OPEN: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
    K.setHalt(0);
    r = K.close(0); if (r.carry) bad.push(`user OPEN then FS_CLOSE: ${r.a}`);
    K.idle(20);
    if (partHandle(m, 0).state !== 'closed') bad.push(`user OPEN: part handle ${JSON.stringify(partHandle(m, 0))}`);
    notes.push('a user OPEN with BREAK: the caller closes it');
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-break-open');
