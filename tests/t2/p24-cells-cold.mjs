// P2.4 T2 t2:p24-cells-cold: after a cold start the six FS_ cells (FS_OWN, FS_WR, FS_H, FS_G, FS_T0 = 6 bytes at $E10D-$E112 since P4.2; were $810D) are 0, FS_H 3 since P6.6 (MEM_COLD_INIT zeroes $E000-$F227 and $8000-$BFFF); after FS_RESET with 3 handles open
// (one owned, one user, one on m:) all four part handles are closed and FS_OWN and FS_WR are 0.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, part, partHandle, runUntil, peek, poke, FS_ENTRY } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [], d = diskHost({ files: { 'A.BIN': new Uint8Array(300).fill(2) } });
  const m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S);
  if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('boot');
  const cells = ['FS_OWN', 'FS_WR', 'FS_H', 'FS_G'].map((n) => peek(m, S(n), 1)[0]).concat(Array.from(peek(m, S('FS_T0'), 2)));
  // P6.6 2.6: the cold start runs FS_RESET, whose loop selects handles 0-3, so FS_H reads 3 afterwards (as after NEW; every file call sets it before use); the others are 0
  if (cells.join() !== '0,0,3,0,0,0') bad.push(`cells after a cold start: ${cells.join(',')}`);
  if (S('FS_OWN') !== 0xE10D || S('FS_T0') !== 0xE111) bad.push(`cell addresses moved: FS_OWN $${S('FS_OWN').toString(16)}, FS_T0 $${S('FS_T0').toString(16)}`);
  notes.push('after a cold start five cells 0 and FS_H 3 (FS_RESET)');
  part(m, 0xC8, 4); part(m, 0xC9, 0); part(m, 0xCA, 0); part(m, 0xCB, 0); part(m, 0xC2, 10); K.idle(4);
  poke(m, K.BUF, K.bytes(100));
  let r = K.open(1, 'A.BIN', { owned: true, h: 0 }); if (r.carry) bad.push(`open 0: ${r.a}`);
  r = K.open(1, 'A.BIN', { owned: false, h: 1 }); if (r.carry) bad.push(`open 1: ${r.a}`);
  r = K.open(2, 'M.BIN', { owned: true, vol: 1, h: 2 }); if (r.carry) bad.push(`open 2: ${r.a}`);
  if (K.own() !== 5 || K.wr() !== 0x44) bad.push(`before the reset: FS_OWN ${K.own()} FS_WR ${K.wr().toString(16)}`);
  r = K.call(FS_ENTRY.reset); if (r.carry) bad.push(`FS_RESET: ${r.a}`);
  for (let h = 0; h < 4; h++) if (partHandle(m, h).state !== 'closed') bad.push(`handle ${h} is ${partHandle(m, h).state} after FS_RESET`);
  if (K.own() !== 0 || K.wr() !== 0) bad.push(`after the reset: FS_OWN ${K.own()} FS_WR ${K.wr()}`);
  notes.push(`FS_RESET with 3 open: all closed, cells 0 (${r.frames} frames)`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-cells-cold');
