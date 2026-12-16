// P5.2 t2:p52-release (docs/parts/P5.2.md 1.7, 8): the data banks go back at every event that ends the arrays (a line delete alone does not): an edit, the undo of a line delete, SAVE then LOAD, NEW, RUN, CLEAR. After each the manager holds 0 data
// banks and its bitmap equals the rebuild from the owners' lists; on 512K, and the whole list once on 1,792K.
import { pathToFileURL } from 'node:url';
import { fileKit, mgrKit, diskHost, typeKeys, editorText } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), notes = [];
  for (const memory of ['plus-512k', 'plus-1792k']) {
    const m = ctx.machine('full', { images: 'build', memory, disk: diskHost().host }), k = mgrKit(m, SY), F = fileKit(m, SY);
    const free0 = k.byte('MGR_FREE_CNT');
    const key = (...c) => { typeKeys(m, SY, c, { maxInstr: 300_000_000 }); F.wait(); };
    const held = (what, want) => {
      const got = k.byte('MGR_DATA_N'), why = k.rebuild();
      if (got !== want) bad.push(`${memory} ${what}: ${got} data banks, want ${want}`);
      if (k.byte('MGR_FREE_CNT') !== free0 - want - k.byte('SRC_NBLK')) bad.push(`${memory} ${what}: ${k.byte('MGR_FREE_CNT')} free of ${free0} (data ${want}, source blocks ${k.byte('SRC_NBLK')})`);
      if (why.length) bad.push(`${memory} ${what}: ${why[0]}`);
    };
    const arrays = () => { F.type('RUN'); F.dismiss(); key(SY.get('KEY_PAGE_DOWN')); };
    held('after boot', 0);
    F.setProgram(['DIM a(10000)', 'a(9999) = 1', 'PRINT a(9999)']);
    arrays(); held('after a RUN with arrays', 7);
    arrays(); held('after RUN again', 7);
    key(...Buffer.from('x = 1'), 13); held('after an edit', 0);
    arrays(); held('before the delete', 7);
    key(SY.get('KEY_PAGE_UP')); key(SY.get('KEY_DELETE_LINE')); held('after a line delete (P6.1 D7: it ends the session, the arrays go)', 0);
    key(SY.get('KEY_UNDO')); held('after its undo', 0);
    if (!editorText(m).some((r) => r.startsWith('DIM a(10000)'))) bad.push(`${memory}: the undo did not put the line back`);
    key(SY.get('KEY_PAGE_DOWN'));
    if (F.cmd('SAVE "c:P"') !== 'SAVED') bad.push(`${memory}: SAVE failed`);
    arrays(); held('before LOAD', 7);
    if (F.cmd('LOAD "c:P"') !== 'LOADED') bad.push(`${memory}: LOAD failed`);
    held('after LOAD', 0);
    key(SY.get('KEY_PAGE_DOWN'));
    arrays(); held('before NEW', 7);
    F.type('NEW'); held('after NEW', 0);
    F.setProgram(['DIM a(10000)', 'CLEAR', 'PRINT 1']);
    arrays(); held('after CLEAR in a program', 0);
    F.type('NEW'); F.setProgram(['DIM a(10000)']); arrays(); held('one array', 7);
    F.type('NEW'); F.setProgram(['PRINT 1']); arrays(); held('a RUN without arrays', 0);
    notes.push(`${memory}: ${free0} banks free before and after`);
    ctx.release(m);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : `edit, undo, LOAD, NEW, RUN and CLEAR give the data banks back, a line delete gives them back too (P6.1 D7) (${notes.join('; ')})` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p52-release');
