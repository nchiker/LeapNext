// P6.1 t1:p61-floor (docs/parts/P6.1.md 2.7; plan review M2 and D3, D11, D16; TEST_PLAN P6 row "the editor still claims with free banks only at the floor, which its share raises"; P13.D 6b: that share is the only floor): fresh machine
// free 60, floor 0; the first block (lazy, D4) gives free 59, floor 1; data claims stop at 1 free; a split at free = 1 succeeds (free 0, floor 1); at free 0 a source claim is refused (D16: PROGRAM FULL, nothing changed);
// the first line with no bank free is refused; NEW (SRC_E_FREE) gives the banks back and the floor 0; FREE() is 491,488 with no block and 475,104 with one (D11) and FREE(1) does not fall with the program size.
import { pathToFileURL } from 'node:url';
import { fileKit } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';
import { rig, lineOf } from '../lib/p61.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const R = rig(ctx), { op, k } = R, S = R.S;
  const want = (tag, got, exp) => { if (got !== exp) bad.push(`${tag}: ${got}, want ${exp}`); };
  want('boot free count', R.free(), 60); want('boot floor', R.floor(), 0); want('boot blocks', R.nblk(), 0);
  want('boot FREE above the floor', k.free(), 60);
  // the first block is lazy
  want('first PUT refused?', op.put(0, 'a = 1'), false);
  want('free after the first block', R.free(), 59); want('floor after the first block', R.floor(), 1); want('blocks', R.nblk(), 1);
  // fill the one block exactly (31 x 258 B + the 5 B line + 186 B...): add records until the block is nearly full
  let model = ['a = 1'];
  for (let i = 0; i < 31; i++) { op.put(model.length, lineOf(255, i)); model.push(lineOf(255, i)); }
  want('still one block', R.nblk(), 1);
  // data claims stop at the floor's 1
  R.takeTo(1);
  want('free = 1', R.free(), 1);
  want('a data claim of 1 is refused (the floor is 1)', k.data(1).carry, true);
  // a split at free = 1 succeeds: insert into the full block
  want('split at free 1 refused?', op.ins(3, lineOf(255, 40)), false); model.splice(3, 0, lineOf(255, 40));
  want('free after the split', R.free(), 0); want('floor after the split', R.floor(), 1); want('blocks after the split', R.nblk(), 2);
  for (const w of R.check(model).bad.slice(0, 2)) bad.push(`after the split: ${w}`);
  // at free = 0 a source claim is refused, nothing changed (D16, M2)
  let full = []; { let c = R.check(model, { pair: false }); void c; }
  const snap = () => k.snap() + '|' + JSON.stringify(R.check(model, { pair: false }).n);
  // fill the second block until a further insert would split it, then insert: refused
  let guard = 0; while (guard++ < 40) { const before = snap(); if (op.ins(model.length - 1, lineOf(255, guard))) { want('a refused insert changed nothing', snap(), before); break; } model.splice(model.length - 1, 0, lineOf(255, guard)); }
  if (guard >= 40) bad.push('no refusal at free = 0');
  want('free stays 0', R.free(), 0);
  for (const w of R.check(model).bad.slice(0, 2)) bad.push(`after the refusal: ${w}`);
  want('and the chain is intact', R.check(model).bad.length, 0);
  notes.push('free 60/floor 0; first block 59/1; data refused at floor; split at 1 free ok (0/1); refused at 0 with nothing changed');
  // NEW
  R.giveBack(); op.free();
  want('free after NEW', R.free(), 60); want('floor after NEW', R.floor(), 0); want('blocks after NEW', R.nblk(), 0);
  for (const w of k.rebuild()) bad.push(`after NEW: ${w}`);
  // the first line with no bank free: refused (D16)
  R.takeTo(0);
  want('free 0', R.free(), 0);
  const before = k.snap();
  want('first line at free 0 refused', op.put(0, 'a = 1'), true); want('nothing changed', k.snap(), before);
  R.giveBack();
  notes.push('the first line at 0 free is refused, nothing changed; NEW returns floor 0 and 60 banks');
  // FREE() and FREE(1) as typed (D11)
  const fresh = ctx.machine('full', { images: 'build' }), F = fileKit(fresh, R.SY); F.boot();   // a fresh boot: the manager rig left its CPU in the call loop
  const figure = (expr) => { F.type(':PRINT ' + expr); const r = F.rows().join(' '); F.dismiss(); const m = /(\d+(\.\d+)?)/.exec(r.replace(/PRINT.*?\)/, '')); return m ? m[1].replace(/\.0+$/, '') : r; };
  const f0 = figure('FREE()'), g0 = figure('FREE(1)');
  F.setProgram(Array.from({ length: 20 }, (_, i) => lineOf(120, i)));   // one block
  const f1 = figure('FREE()'), g1 = figure('FREE(1)');
  want('FREE() with no block', f0, '491488'); want('FREE() with one block', f1, '475104'); want('FREE(1) is FREE() (segment 2 unused; as P5.3)', g1, f1); want('FREE(1) with no block', g0, f0);
  notes.push(`FREE() ${f0} -> ${f1}; FREE(1) ${g0} -> ${g1}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p61-floor');
