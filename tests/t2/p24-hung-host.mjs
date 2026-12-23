// P2.4 T2 t2:p24-hung-host: a host that never answers (slow: 1e12): FS_OPEN -> 11 within 178-182 frames, ABORT sent, no owned handle left (also a host hung after its first OPEN: hangAfter); a host that hangs after the open: an owned read
// -> 11, owned bit clear, at most 392 frames in all [P2.4 note: 389]; a hung owned write FS_CLOSE at most 392 [388]; a second call on the hung host returns 11 again within 182 frames;
// FS_RESET with everything hung at most 105 frames [104]; P8.3: 107 [106 measured, 107 allowed: plus or minus one frame of start phase (code review L2): the FW_CLOSEALL test at the start of FS_RESET and the larger FS_CLEAR put the long waits across one more frame boundary, 0.02 s].
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, part, poke, FS_ENTRY } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [], files = { 'S.DAT': Uint8Array.from({ length: 3000 }, (_, i) => i & 255) };
  {
    const d = diskHost({ files, slow: 1e12 }), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S);
    K.boot();
    let r = K.open(1, 'S.DAT', { owned: false });         // a user handle: nothing follows the ABORT
    if (!r.carry || r.a !== 11 || r.frames < 178 || r.frames > 182) bad.push(`hung OPEN: ${JSON.stringify({ carry: r.carry, a: r.a, frames: r.frames })}`);
    if (part(m, 0xC2) !== 9) bad.push(`hung OPEN: the last command is ${part(m, 0xC2)}, not ABORT (9)`);
    if (K.own() !== 0 || K.wr() !== 0) bad.push(`hung OPEN: FS_OWN ${K.own()} FS_WR ${K.wr()}`);
    notes.push(`hung OPEN: 11 after ${r.frames} frames, ABORT sent`);
    r = K.open(1, 'S.DAT'); if (K.own() !== 0) bad.push(`hung owned OPEN: FS_OWN ${K.own()}`); if (!r.carry || r.a !== 11 || r.frames > 182) bad.push(`second call on the hung host: ${JSON.stringify({ carry: r.carry, a: r.a, frames: r.frames })}`);
    notes.push(`a second call: 11 after ${r.frames}`);
  }
  {
    const d = diskHost({ files }), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S);
    K.boot();
    let r = K.open(1, 'S.DAT'); if (r.carry) bad.push(`open ${r.a}`);
    d.setHung(true);
    r = K.rdwr('read', 0, K.BUF, 3000);
    if (!r.carry || r.a !== 11 || r.frames > 392) bad.push(`hung read: ${JSON.stringify({ carry: r.carry, a: r.a, frames: r.frames })} (wanted 11, at most 392 frames)`);
    if (K.own() !== 0) bad.push(`hung read: FS_OWN ${K.own()}`);
    notes.push(`owned read hung after open: 11 in ${r.frames} frames`);
  }
  {
    const d = diskHost({ files }), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S);
    K.boot(); poke(m, K.BUF, K.bytes(2000));
    let r = K.open(2, 'W.DAT'); if (r.carry) bad.push(`open write ${r.a}`);
    r = K.rdwr('write', 0, K.BUF, 2000); if (r.carry) bad.push(`write ${r.a}`);
    d.setHung(true);
    r = K.close(0);
    if (!r.carry || r.a !== 11 || r.frames > 392) bad.push(`hung owned write CLOSE: ${JSON.stringify({ carry: r.carry, a: r.a, frames: r.frames })}`);
    notes.push(`hung owned write CLOSE: 11 in ${r.frames} frames`);
    r = K.call(FS_ENTRY.reset);
    if (r.carry || r.frames > 107) bad.push(`FS_RESET everything hung: ${JSON.stringify({ carry: r.carry, frames: r.frames })}`);
    notes.push(`FS_RESET with everything hung: ${r.frames} frames`);
  }
  {   // a host that stops answering part-way (diskHost hangAfter): the first OPEN is served, the second never is
    const d = diskHost({ files, hangAfter: { method: 'open', after: 1 } }), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S);
    K.boot();
    let r = K.open(1, 'S.DAT', { owned: false, h: 0 }); if (r.carry) bad.push(`hangAfter: first open ${r.a}`);
    r = K.open(1, 'S.DAT', { owned: false, h: 1 }); const f2 = r.frames;
    if (!r.carry || r.a !== 11 || r.frames < 178 || r.frames > 182 || part(m, 0xC2) !== 9) bad.push(`hangAfter: second OPEN ${JSON.stringify({ carry: r.carry, a: r.a, frames: r.frames })}, last command ${part(m, 0xC2)}`);
    r = K.rdwr('read', 0, K.BUF, 100); if (r.carry) bad.push(`hangAfter: the first handle no longer reads: ${r.a}`);
    notes.push(`a host hung after one OPEN: the second OPEN 11 after ${f2} frames, the first handle still reads`);
  }
  {   // P6.6 (P8 L1, its code review L1): INFO, the barrier before an OPEN with a handle already open, never answers: status 11, ABORT sent, the part idle
    const d = diskHost({ files, hangAfter: { method: 'info', after: 0 } }), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S);
    K.boot();
    let r = K.open(1, 'S.DAT', { h: 0 }); if (r.carry) bad.push(`hung INFO: first open ${r.a}`);      // owned: a user open through this kit sets no FS_USER bit, so no barrier would run
    r = K.open(1, 'S.DAT', { h: 1 });
    const busy = part(m, 0xC1) & 1;
    if (!r.carry || r.a !== 11 || r.frames > 182 || part(m, 0xC2) !== 9 || busy) bad.push(`hung INFO: second OPEN ${JSON.stringify({ carry: r.carry, a: r.a, frames: r.frames })}, last command ${part(m, 0xC2)}, part busy ${busy}`);
    notes.push(`a second OPEN with INFO hung: 11 after ${r.frames} frames, ABORT sent`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-hung-host');
