// P2.4 T2 t2:p24-new-reset (plan review finding 1, question 5): an owned handle left open at the part and in FS_OWN, then a typed NEW: FS_RESET (called from the EXROM's NEW path through the gate)
// closes it: FS_OWN = 0, FS_WR = 0, the part's handles closed. A typed NEW with no storage part fitted does not hang.
import { pathToFileURL } from 'node:url';
import { typeKeys, runUntil, part, partHandle, peek, poke, runFrames, diskHost } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), iok = SY.get('IO_READ_KEY'), OWN = SY.get('FS_OWN'), WR = SY.get('FS_WR'), bad = [], notes = [];
  const type = (m, s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  {
    const d = diskHost({ files: { 'A.BIN': new Uint8Array(300).fill(2) } }), m = ctx.machine('full', { images: 'build', disk: d.host });
    if (runUntil(m, [iok], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('boot');
    // open handle 0 for reading straight at the part (the editor keeps running), and mark it owned the way the driver would
    part(m, 0xC4, 0); for (const c of Buffer.from('A.BIN')) part(m, 0xC7, c); part(m, 0xC7, 0); part(m, 0xC2, 1);
    runFrames(m, 6);
    poke(m, OWN, [1]); poke(m, WR, [0]);
    if (partHandle(m, 0).state !== 'read') bad.push(`set-up: the part's handle 0 is ${partHandle(m, 0).state}`);
    type(m, 'NEW');
    runFrames(m, 6);
    if (peek(m, OWN, 1)[0] !== 0 || peek(m, WR, 1)[0] !== 0) bad.push(`after NEW: FS_OWN ${peek(m, OWN, 1)[0]} FS_WR ${peek(m, WR, 1)[0]}`);
    for (let h = 0; h < 4; h++) if (partHandle(m, h).state !== 'closed') bad.push(`after NEW: handle ${h} is ${partHandle(m, h).state}`);
    notes.push('typed NEW closes an owned handle and clears FS_OWN');
  }
  {
    const m = ctx.machine('full', { images: 'build', disk: null });
    if (runUntil(m, [iok], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('boot');
    type(m, 'NEW'); type(m, 'PRINT 5'); type(m, 'RUN');
    notes.push('typed NEW with no storage part returns to the editor');
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-new-reset');
