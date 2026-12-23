// P2.4 T2 t2:p24-review-paths (code review M2): the paths the first tests left unpinned, each one the kill case of a mutant that had survived (the review's M05, M19, M24, M34, M41, M47, M51, M53)
// plus the codes 5 and 9 that no case had driven:
//  (1) an unterminated 3,000-character name: at most 13 characters and the terminator reach $C7 (14 writes);
//  (2) capacity 900, 1,000 B written over OLD.BIN (50 B): the pieces fit, the last, partial one fails at FLUSH: 4, OLD.BIN still 50 B (an owned CLOSE without FLUSH would say 0);
//  (3) FS_CLOSE of a closed handle: 10, which the PART reports (not a driver 10);
//  (4) a failed m: write OPEN leaves FS_WR = 0 (the write and volume bits were set before the OPEN went out);
//  (5) a hung owned FS_DISCARD takes at least 200 frames (two passes of the quiet wait, 65,536 looks each), at most 215;
//  (6) FS_RESET with a user OPEN still queued on a hung host: the part is idle afterwards and every handle closed;
//  (7) BREAK between the pieces of a slow FS_WRITE, and before a write: 66, no ABORT; (8) a stale ERROR in front of FS_WRITE: NC;
//  (9) a read-only medium: OPEN for writing and FS_ERASE give 5; (10) a handle whose queued work was ABORTed gives 9 at its next read;
//  (11) FS_OPEN with a mode other than 1-3 (L4): 10 at once, no command sent, no bit set.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, part, partHandle, poke, FS_ENTRY } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [];
  const mk = (o = {}) => { const d = diskHost(o), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S); K.boot(); return { d, m, K }; };
  const R = (r) => JSON.stringify({ carry: r.carry, a: r.a, frames: r.frames });
  {   // (1)
    const { m, K } = mk(), p = m.added.storage, ow = p.write.bind(p); let n = 0;
    p.write = (reg, v, t) => { if (reg === 0xC7) n++; return ow(reg, v, t); };
    poke(m, K.BUF, new Uint8Array(3000).fill(0x41));
    const r = K.call(FS_ENTRY.open, { a: 1, b: 0x80, c: 0, h: K.BUF >> 8, l: K.BUF & 255 });
    if (n !== 14) bad.push(`(1) ${n} writes to $C7 for an unterminated name, wanted 14`);
    if (!r.carry) bad.push(`(1) the OPEN of a 3,000-character name succeeded`);
  }
  {   // (2)
    const { d, m, K } = mk({ files: { 'OLD.BIN': new Uint8Array(50).fill(9) }, capacity: 900 });
    poke(m, K.BUF, K.bytes(1000));
    const a = K.open(2, 'OLD.BIN'), b = K.rdwr('write', 0, K.BUF, 1000), c = K.close(0);
    if (a.carry || b.carry || !c.carry || c.a !== 4 || d.get('OLD.BIN')?.length !== 50 || K.own() !== 0) bad.push(`(2) open ${a.a} write ${b.a} close ${R(c)} OLD ${d.get('OLD.BIN')?.length} FS_OWN ${K.own()}`);
  }
  {   // (3)
    const { K } = mk(); const r = K.close(2);
    if (!r.carry || r.a !== 10) bad.push(`(3) FS_CLOSE of a closed handle ${R(r)}`);
  }
  {   // (4) m: has no medium here: the OPEN fails with 1 after the bits were set
    const { K } = mk(); const r = K.open(2, 'M.BIN', { vol: 1, owned: false, h: 0 });
    if (!r.carry || K.wr() !== 0 || K.own() !== 0) bad.push(`(4) failed m: write OPEN ${R(r)} FS_WR ${K.wr()} FS_OWN ${K.own()}`);
  }
  {   // (5)
    const { d, K } = mk({ files: { 'A.BIN': new Uint8Array(10) } });
    K.open(1, 'A.BIN', { owned: true }); d.setHung(true);
    const r = K.call(FS_ENTRY.discard, { c: 0 });
    if (r.carry || r.frames < 200 || r.frames > 215 || K.own() !== 0) bad.push(`(5) hung FS_DISCARD ${R(r)}, wanted 200-215 frames`);
    notes.push(`hung DISCARD ${r.frames} frames`);
  }
  {   // (6)
    const { m, K } = mk({ files: { 'A.BIN': new Uint8Array(10) }, slow: 1e12 });
    const r1 = K.open(1, 'A.BIN', { owned: false, h: 0 }, { breakAfterFrames: 1 }); K.setHalt(0);
    if (!r1.carry || r1.a !== 66 || !partHandle(m, 0).opening) bad.push(`(6) set-up ${R(r1)} ${JSON.stringify(partHandle(m, 0))}`);
    const r = K.call(FS_ENTRY.reset);
    if (r.carry || (part(m, 0xC1) & 1) !== 0 || [0, 1, 2, 3].some((h) => partHandle(m, h).state !== 'closed' || partHandle(m, h).opening || partHandle(m, h).closing)) bad.push(`(6) after FS_RESET: status ${part(m, 0xC1)} ${JSON.stringify(partHandle(m, 0))}`);
  }
  {   // (7)
    const { m, K } = mk({ slow: 1500 * 100 * 8 });
    K.open(2, 'W.BIN', { owned: false, h: 0 }); poke(m, K.BUF, K.bytes(3000));
    const r = K.rdwr('write', 0, K.BUF, 3000, { breakAfterFrames: 6 });
    if (!r.carry || r.a !== 66 || r.frames > 12 || part(m, 0xC2) === 9) bad.push(`(7) BREAK in a slow write ${R(r)} last command ${part(m, 0xC2)}`);
  }
  {   // (7b) BREAK already set at the call: the poll at the top of each piece (the part is idle, so the wait would not see it)
    const { m, K } = mk();
    K.open(2, 'W.BIN', { owned: false, h: 0 }); poke(m, K.BUF, K.bytes(100)); K.setHalt(1);
    const r = K.rdwr('write', 0, K.BUF, 100);
    if (!r.carry || r.a !== 66 || partHandle(m, 0).state !== 'write') bad.push(`(7b) BREAK before a 100 B write ${R(r)} ${JSON.stringify(partHandle(m, 0))}`);
  }
  {   // (8)
    const { m, K } = mk({ files: { 'A.BIN': new Uint8Array(10) } });
    K.open(2, 'W.BIN', { owned: false, h: 0 }); const e = K.erase('NOPE.BIN', 1); poke(m, K.BUF, K.bytes(100));
    const r = K.rdwr('write', 0, K.BUF, 100);
    if (!e.carry || e.a !== 2 || r.carry || r.de !== 0) bad.push(`(8) erase ${R(e)}, write after the stale ERROR ${R(r)} de ${r.de}`);
  }
  {   // (9)
    const { K } = mk({ files: { 'A.BIN': new Uint8Array(10) }, readOnly: true });
    const r = K.open(2, 'N.BIN', { owned: false }), e = K.erase('A.BIN', 1);
    if (!r.carry || r.a !== 5 || !e.carry || e.a !== 5) bad.push(`(9) read-only: OPEN for writing ${R(r)}, ERASE ${R(e)}`);
  }
  {   // (10)
    const { m, K } = mk({ files: { 'S.DAT': new Uint8Array(3000).fill(1) }, slow: 1500 * 100 * 8 });
    K.open(1, 'S.DAT', { owned: false, h: 0 });
    const r = K.rdwr('read', 0, K.BUF, 2500, { breakAfterFrames: 1 }); K.setHalt(0);   // P3.1: 2500 bytes (was 100): the read must wait for a queued refill whatever the boot phase
    part(m, 0xC2, 9); K.idle(5);                                 // an ABORT while the refill of handle 0 is queued
    const r2 = K.rdwr('read', 0, K.BUF, 100);
    if (r.a !== 66 || !r2.carry || r2.a !== 9) bad.push(`(10) read after an ABORT of its queued work ${R(r2)} (the first read ${r.a})`);
  }
  {   // (11)
    const { m, K } = mk({ files: { 'A.BIN': new Uint8Array(10) } });
    part(m, 0xC2, 10); K.idle(5);                                // P6.6 2.6: the cold start's FS_RESET leaves ABORT (9) as the last command, which is what a failing OPEN would send and one of the modes below: INFO (10) is sent first, so "no command sent" = still 10
    const boot = part(m, 0xC2);
    if (boot !== 10) bad.push(`(11) set-up: the last command is ${boot}, not INFO`);
    for (const mode of [0, 4, 5, 9, 255]) {
      const r = K.open(mode, 'A.BIN', { owned: true, h: 0 });
      if (!r.carry || r.a !== 10 || part(m, 0xC2) !== boot || K.own() !== 0 || K.wr() !== 0 || partHandle(m, 0).state !== 'closed' || partHandle(m, 0).name !== '') bad.push(`(11) mode ${mode}: ${R(r)} last command ${part(m, 0xC2)}`);
    }
  }
  if (!bad.length) notes.unshift('name 13 characters, partial last piece 4 with OLD.BIN kept, part-reported 10, failed m: OPEN clears the bits, RESET with a queued OPEN, BREAK in a write, stale ERROR before a write, 5 and 9');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-review-paths');
