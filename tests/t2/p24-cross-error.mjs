// P2.4 T2 t2:p24-cross-error (code review M1): ERROR is global in the part, so a BACKGROUND job of another handle that fails in the middle of a call must not be reported as this handle's error,
// nor discard an owned handle. A host 10 times slower, capacity 3,100 B: R.BIN (3,000 B) is open on handle 0 (user, then owned); handle 1 writes 300 B (its first full buffer goes out in the
// background and fails: disk full, 4). A 3,000 B read on handle 0 then succeeds with the right data and an owned handle 0 is still open. Control: the failing handle itself still gets its
// own error (4) on its next write. Also at the instant host.
// Known limit, not fixed here (P8.3 open item): a failure in the background during FS_OPEN / FS_CLOSE / FLUSH waits (FS_DONE) is read as that call's, the part cannot say whose it is.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, partHandle, peek, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [];
  for (const slow of [0, 1500 * 10 * 8]) for (const owned of [false, true]) {
    const tag = `slow ${slow ? 'x10' : '0'} ${owned ? 'owned' : 'user'}`;
    const d = diskHost({ files: { 'R.BIN': Uint8Array.from({ length: 3000 }, (_, i) => (i * 3) & 255) }, capacity: 3100, slow });
    const m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S); K.boot();
    let a = K.open(1, 'R.BIN', { owned, h: 0 }), b = K.open(2, 'W.BIN', { owned: false, h: 1 });
    if (a.carry || b.carry) bad.push(`${tag}: open ${a.a} ${b.a}`);
    poke(m, K.BUF2, new Uint8Array(300).fill(2));
    const w = K.rdwr('write', 1, K.BUF2, 300); if (w.carry) bad.push(`${tag}: write on handle 1: ${w.a}`);
    const r = K.rdwr('read', 0, K.BUF, 3000);
    if (r.carry || r.de !== 0) bad.push(`${tag}: read on the healthy handle: ${JSON.stringify({ carry: r.carry, a: r.a, de: r.de })}`);
    if (!peek(m, K.BUF, 3000).every((v, i) => v === ((i * 3) & 255))) bad.push(`${tag}: the data differ`);
    if (partHandle(m, 0).state !== 'read' || K.own() !== (owned ? 1 : 0)) bad.push(`${tag}: handle 0 ${JSON.stringify(partHandle(m, 0))} FS_OWN ${K.own()}`);
    const w2 = K.rdwr('write', 1, K.BUF2, 300);      // control: the failing handle's own error is still reported
    if (!w2.carry || w2.a !== 4) bad.push(`${tag}: control, handle 1's next write: ${JSON.stringify({ carry: w2.carry, a: w2.a })} (wanted 4)`);
  }
  if (!bad.length) notes.push('a background failure of handle 1 is not read as handle 0\'s error (user and owned, instant and x10 host); handle 1 still gets its own 4');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-cross-error');
