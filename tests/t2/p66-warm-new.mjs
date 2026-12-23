// P6.6 t2:p66-warm-new (docs/parts/P6.6.md 2.1, 2.2, 6): what must NOT come back. NEW then Reset: empty. All lines deleted: empty, no notice. LOAD then Reset: the new program only. N held with a good chain: empty, and still empty
// at the next Reset. Two good chains planted: one comes back, the other loses its signature, and NEW then Reset gives empty.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { fileKit, addedRamSave, addedRamLoad, diskHost, runFrames } from '../../tools/machine.mjs';
import { rawRecord } from '../../tools/srcstore.mjs';
import { reset, cells, signed, plant } from '../lib/p66.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY), S = F.sym;
  F.boot();
  const empty = (tag) => {
    const c = cells(m, S);
    if (c.lines !== 0 || c.nblk !== 0 || c.floor !== 4) bad.push(`${tag}: ${c.lines} lines, ${c.nblk} blocks, floor ${c.floor}`);
    if (F.row23().includes('PROGRAM KEPT')) bad.push(`${tag}: says PROGRAM KEPT`);
    if (signed(addedRamSave(m)).length) bad.push(`${tag}: signatures left in banks ${signed(addedRamSave(m))}`);
  };
  const kept = (tag, lines) => {
    const c = cells(m, S);
    if (!F.row23().includes('PROGRAM KEPT') || c.lines !== lines.length || F.prog().toString('latin1') !== Buffer.concat(lines.map((t) => rawRecord(t))).toString('latin1')) bad.push(`${tag}: ${c.lines} lines, row 23 "${F.row23()}", store ${F.prog().toString('latin1').slice(0, 80)}`);
  };
  F.type('PRINT 1'); F.type('NEW'); reset(m, S); empty('NEW, Reset');
  F.setProgram(['PRINT 1', 'PRINT 2']); F.type('NEW'); reset(m, S); empty('a stored program, NEW, Reset');
  // the editor's own deletes leave one empty block: no program, nothing taken, no signature left
  F.setProgram(['PRINT 1'], { stay: true }); reset(m, S); kept('one line', ['PRINT 1']);
  { const copy = addedRamSave(m), b = signed(copy)[0]; plant(copy, b, { records: [] }); addedRamLoad(m, copy); }
  reset(m, S); empty('an empty chain (all lines deleted)');
  notes.push('NEW and an empty chain give an empty program without a notice');
  // LOAD then Reset
  F.type('PRINT 11'); F.type('SAVE "c:A"'); F.dismiss();
  F.type('NEW'); F.type('PRINT 22'); F.type('PRINT 33'); F.type('LOAD "c:A"'); F.dismiss();
  reset(m, S); kept('LOAD then Reset', ['PRINT 11']);
  notes.push('after LOAD the new program only');
  // N held
  F.type('PRINT 44');
  reset(m, S, { n: true }); empty('N held');
  reset(m, S); empty('the Reset after N');
  notes.push('N held: empty, and empty again at the next Reset');
  // code review M1: the held N does not reach the edit line, whenever it is let go. The machine runs on first, so that a key still latched by the interrupt would be typed before the line
  for (const at of [50, 84, 150]) {
    F.type('NEW'); F.type('PRINT 44');
    reset(m, S, { n: at }); empty(`N released at frame ${at}`);
    runFrames(m, 10); F.wait();
    F.type('PRINT 5');
    if (F.prog().toString('latin1') !== rawRecord('PRINT 5').toString('latin1')) bad.push(`N released at frame ${at}: the typed line is stored as ${JSON.stringify(F.prog().toString('latin1').slice(2, 40))}`);
  }
  notes.push('N released at frames 50, 84 and 150: the next typed line is stored as typed');
  // two good chains
  F.type('NEW'); F.type('PRINT 55'); reset(m, S);
  {
    const copy = addedRamSave(m), mine = signed(copy), other = mine[0] + 3;
    plant(copy, other, { records: [rawRecord('PRINT 66'), rawRecord('PRINT 77')] });
    addedRamLoad(m, copy);
    reset(m, S);
    kept('two chains: the lower bank', ['PRINT 55']);
    const left = signed(addedRamSave(m));
    if (left.join() !== String(mine[0])) bad.push(`two chains: signed banks after the Reset [${left}], wanted [${mine[0]}]`);
    F.type('NEW'); reset(m, S); empty('two chains: NEW, Reset');
  }
  notes.push('of two planted chains one comes back and the other is unsigned; NEW then Reset is empty');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p66-warm-new');
