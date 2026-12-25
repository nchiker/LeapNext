// P6.1 t2:p61-new (docs/parts/P6.1.md section 7): NEW releases every block, the floor falls back to 0 and the source cells are zero; a cold start with dirty banks leaves no source claim (as t2:p51-boot);
// the same on the 1,792K machine; the rebuild from the owners' lists holds after NEW.
import { pathToFileURL } from 'node:url';
import { fileKit, peek, poisonAddedRam, mgrKit } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';
import { lineOf } from '../lib/p61.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), bad = [], notes = [];
  for (const memory of ['plus-512k', 'plus-1792k']) {
    const m = ctx.machine('full', { images: 'build', memory }), F = fileKit(m, SY); F.boot();
    const b = (n) => peek(m, S(n))[0], w = (n) => b(n) | (peek(m, S(n) + 1)[0] << 8);
    const free0 = b('MGR_FREE_CNT');
    F.setProgram(Array.from({ length: 100 }, (_, i) => lineOf(255, i)));
    if (b('SRC_NBLK') < 3 || b('MGR_FLOOR') !== 1 || b('MGR_FREE_CNT') !== free0 - b('SRC_NBLK')) bad.push(`${memory}: set-up: ${b('SRC_NBLK')} blocks, floor ${b('MGR_FLOOR')}, free ${b('MGR_FREE_CNT')}`);
    F.type('NEW');
    if (b('SRC_NBLK') !== 0 || w('SRC_LINES') !== 0) bad.push(`${memory}: NEW left ${b('SRC_NBLK')} blocks, ${w('SRC_LINES')} lines`);
    if (b('MGR_FLOOR') !== 0 || b('MGR_FREE_CNT') !== free0) bad.push(`${memory}: NEW: floor ${b('MGR_FLOOR')}, free ${b('MGR_FREE_CNT')} (want 0, ${free0})`);
    const why = mgrKit(m, SY).rebuild(); if (why.length) bad.push(`${memory}: after NEW: ${why[0]}`);
    notes.push(`${memory}: NEW releases the blocks and the floor`);
    // a cold start with every bank dirty: no claim survives (the cells are cleared with RAM_MGR; a bank number is read only with a count)
    const m2 = ctx.machine('full', { images: 'build', memory }); poisonAddedRam(m2, 0xA5);
    const F2 = fileKit(m2, SY); F2.boot();
    const c = (n) => peek(m2, S(n))[0];
    if (c('SRC_NBLK') !== 0 || c('MGR_FLOOR') !== 0 || c('MGR_FREE_CNT') !== free0) bad.push(`${memory}: cold start with dirty banks: ${c('SRC_NBLK')} blocks, floor ${c('MGR_FLOOR')}, free ${c('MGR_FREE_CNT')}`);
    F2.type('PRINT 1'); if (c('SRC_NBLK') !== 1) bad.push(`${memory}: the first typed line did not claim one block`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') + '; a cold start with dirty banks holds no block; the first typed line claims one' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p61-new');
