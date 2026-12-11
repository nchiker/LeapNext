// P2.4 T2 t2:p24-stale-error: handle 1 FS_ERASE of a missing file (status 2), then FS_READ on a healthy handle 0 succeeds (ERROR is global in the part until the next command; the driver's INFO
// clears the stale one); control: a failed refill of handle 0 is still reported. Plan review finding 11: a failed FS_SELH (C = 4) and a no-part FS_OPEN leave FS_H and every bit unchanged
// and unwind nothing (another statement's owned handle is not touched).
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, poke, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [], files = { 'A.BIN': Uint8Array.from({ length: 600 }, (_, i) => i & 255) };
  {
    const d = diskHost({ files }), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S);
    K.boot();
    let r = K.open(1, 'A.BIN', { owned: false, h: 0 }); if (r.carry) bad.push(`open ${r.a}`);
    r = K.erase('NOPE.BIN', 1); if (!r.carry || r.a !== 2) bad.push(`erase of a missing file: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
    r = K.rdwr('read', 0, K.BUF, 600);
    if (r.carry || r.de !== 0) bad.push(`read after another handle failed: ${JSON.stringify({ carry: r.carry, a: r.a, de: r.de })}`);
    if (!peek(m, K.BUF, 600).every((v, i) => v === (i & 255))) bad.push('the data differ');
    notes.push('a stale ERROR from handle 1 does not fail handle 0');
  }
  {   // control: the real failure is still reported
    const d = diskHost({ files: { 'F.DAT': new Uint8Array(3000).fill(1) }, fail: { method: 'read', after: 2 } }), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S);
    K.boot(); K.open(1, 'F.DAT', { owned: false, h: 0 });
    const r = K.rdwr('read', 0, K.BUF, 3000); if (!r.carry || r.a !== 6) bad.push(`control: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
    notes.push('control: a failed refill is reported (6)');
  }
  {   // finding 11: FS_H and the bits of another statement survive a failed select and a missing part
    const unchanged = (K, tag, h, own, wr) => { if (K.cell('FS_H')[0] !== h || K.own() !== own || K.wr() !== wr) bad.push(`${tag}: FS_H ${K.cell('FS_H')[0]} FS_OWN ${K.own()} FS_WR ${K.wr()}, wanted ${h} ${own} ${wr}`); };
    const d = diskHost({ files }), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S);
    K.boot(); poke(m, S('FS_H'), [2]); poke(m, K.OWN, [0x04]); poke(m, K.WR, [0x04]);
    let r = K.open(1, 'A.BIN', { h: 4 }); if (!r.carry || r.a !== 7) bad.push(`open with handle 4: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
    unchanged(K, 'FS_OPEN handle 4', 2, 4, 4);
    r = K.rdwr('read', 4, K.BUF, 10); if (!r.carry || r.a !== 7) bad.push(`read with handle 4: ${r.a}`);
    unchanged(K, 'FS_READ handle 4', 2, 4, 4);
    r = K.close(4); if (!r.carry || r.a !== 7) bad.push(`close with handle 4: ${r.a}`);
    unchanged(K, 'FS_CLOSE handle 4', 2, 4, 4);
    const m0 = ctx.machine('full', { images: 'build', disk: null }), K0 = storageKit(m0, S);
    K0.boot(); poke(m0, S('FS_H'), [2]); poke(m0, K0.OWN, [0x04]); poke(m0, K0.WR, [0x04]);
    r = K0.open(1, 'A.BIN', { h: 0 }); if (!r.carry || r.a !== 1) bad.push(`open with no part: ${JSON.stringify({ carry: r.carry, a: r.a })}`);
    unchanged(K0, 'FS_OPEN with no part', 2, 4, 4);
    notes.push('a failed select and a missing part touch no cell');
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-stale-error');
