// P2.4 T2 t2:p24-name-leak (code review H1): FS_OPEN and FS_ERASE wait for the part to be idle BEFORE they write the name. A wait that ends in BREAK (66) or a timeout (11) must leave no name in
// the part, or the next OPEN/ERASE on that handle would use it. (A) a user OPEN of handle 0 is broken by BREAK and stays queued; FS_ERASE "X.BIN" on handle 1 returns 66, then an owned
// SAVE of Y.BIN on handle 1 makes Y.BIN (10 B) and leaves X.BIN (50 B) alone, with and without FS_RESET in between. (B) a user CLOSE on a hung host is broken by BREAK; FS_ERASE times out
// in its first wait (11, ABORT): the same result. (C) an owned OPEN of a handle whose CLOSE is still queued waits and succeeds (it was 3, "bad name"). (D) an owned OPEN of a handle whose
// user OPEN is still queued waits, finds it open and returns 10; the user's handle is NOT discarded.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, partHandle, poke, FS_ENTRY } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [], SLOW = 1500 * 100 * 8;
  const sizes = (d) => JSON.stringify(d.names().sort().map((n) => `${n}:${d.get(n).length}`));
  const save = (K, h) => {   // an owned SAVE of Y.BIN, 10 B, on handle h
    poke(K.m, K.BUF, new Uint8Array(10).fill(0x55));
    const a = K.open(2, 'Y.BIN', { owned: true, h }), b = K.rdwr('write', h, K.BUF, 10), c = K.close(h);
    return { a, b, c, ok: !a.carry && !b.carry && !c.carry };
  };
  for (const variant of ['plain', 'after FS_RESET']) {      // A
    const d = diskHost({ files: { 'A.BIN': new Uint8Array(100).fill(1), 'X.BIN': new Uint8Array(50).fill(7) }, slow: SLOW });
    const m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S); K.m = m; K.boot();
    const r1 = K.open(1, 'A.BIN', { owned: false, h: 0 }, { breakAfterFrames: 1 });
    const r2 = K.erase('X.BIN', 1);
    if (!r1.carry || r1.a !== 66 || !r2.carry || r2.a !== 66) bad.push(`A(${variant}): user OPEN ${r1.a}, ERASE ${r2.a}, wanted 66 and 66`);
    if (partHandle(m, 1).name !== '') bad.push(`A(${variant}): the part holds the name "${partHandle(m, 1).name}" for handle 1`);
    K.setHalt(0); K.idle(30); K.close(0);
    if (variant !== 'plain') K.call(FS_ENTRY.reset);
    const s = save(K, 1);
    if (!s.ok) bad.push(`A(${variant}): SAVE Y.BIN ${JSON.stringify([s.a.a, s.b.a, s.c.a])}`);
    if (sizes(d) !== '["A.BIN:100","X.BIN:50","Y.BIN:10"]') bad.push(`A(${variant}): files ${sizes(d)}`);
  }
  {   // B
    const d = diskHost({ files: { 'A.BIN': new Uint8Array(100).fill(1), 'X.BIN': new Uint8Array(50).fill(7) } });
    const m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S); K.m = m; K.boot();
    K.open(1, 'A.BIN', { owned: false, h: 0 }); d.setHung(true);
    const r1 = K.close(0, { breakAfterFrames: 2 }); K.setHalt(0);
    const r2 = K.erase('X.BIN', 1);
    if (!r1.carry || r1.a !== 66 || !r2.carry || r2.a !== 11) bad.push(`B: user CLOSE ${r1.a}, ERASE ${r2.a}, wanted 66 and 11`);
    if (partHandle(m, 1).name !== '') bad.push(`B: the part holds the name "${partHandle(m, 1).name}" for handle 1`);
    d.setHung(false); K.idle(10);
    const s = save(K, 1);
    if (!s.ok) bad.push(`B: SAVE Y.BIN ${JSON.stringify([s.a.a, s.b.a, s.c.a])}`);
    if (sizes(d) !== '["A.BIN:100","X.BIN:50","Y.BIN:10"]') bad.push(`B: files ${sizes(d)}`);
  }
  {   // C
    const d = diskHost({ files: { 'A.BIN': new Uint8Array(100).fill(1) }, slow: SLOW });
    const m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S); K.m = m; K.boot();
    K.open(1, 'A.BIN', { owned: false, h: 0 });
    const r1 = K.close(0, { breakAfterFrames: 0 }); K.setHalt(0);
    if (!r1.carry || r1.a !== 66 || !partHandle(m, 0).closing) bad.push(`C: set-up: user CLOSE ${r1.a} ${JSON.stringify(partHandle(m, 0))}`);
    const r2 = K.open(1, 'A.BIN', { owned: true, h: 0 });
    if (r2.carry || K.own() !== 1 || partHandle(m, 0).state !== 'read') bad.push(`C: owned OPEN of the closing handle: ${JSON.stringify({ carry: r2.carry, a: r2.a })} FS_OWN ${K.own()} ${JSON.stringify(partHandle(m, 0))}`);
  }
  {   // D
    const d = diskHost({ files: { 'A.BIN': new Uint8Array(100).fill(1), 'B.BIN': new Uint8Array(10) }, slow: SLOW });
    const m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S); K.m = m; K.boot();
    const r1 = K.open(1, 'A.BIN', { owned: false, h: 0 }, { breakAfterFrames: 1 }); K.setHalt(0);
    if (!r1.carry || r1.a !== 66 || !partHandle(m, 0).opening) bad.push(`D: set-up: user OPEN ${r1.a} ${JSON.stringify(partHandle(m, 0))}`);
    const r2 = K.open(1, 'B.BIN', { owned: true, h: 0 });
    K.idle(30);
    if (!r2.carry || r2.a !== 10 || K.own() !== 0 || partHandle(m, 0).state !== 'read' || partHandle(m, 0).name !== 'A.BIN') bad.push(`D: owned OPEN of the user's handle: ${JSON.stringify({ carry: r2.carry, a: r2.a })} FS_OWN ${K.own()} ${JSON.stringify(partHandle(m, 0))}`);
  }
  if (!bad.length) notes.push('A (BREAK in the erase wait, with and without FS_RESET): Y.BIN made, X.BIN untouched; B (timeout in the erase wait): same; C: an owned OPEN of a closing handle succeeds; D: the user handle is not discarded (10)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-name-leak');
