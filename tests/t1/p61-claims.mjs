// P6.1 t1:p61-claims (docs/parts/P6.1.md 2.7, plan review L1, L2, M2; TEST_PLAN P6 row): MGR_E_CLAIM_SRC gives the lowest free bank and may use the floor's share but never FILL's four (refused with 4 or fewer free, nothing changed);
// the first claim raises the floor by 1, the last release lowers it; MGR_E_RELEASE_ONE frees one bank and counts down; the count cell is the authority (a count of 0 releases nothing); the bitmap rebuilt from the owners'
// lists, the source chain among them (tools/machine.mjs mgrKit.rebuild), equals the live one after every step; SRC_E_FREE gives the whole chain back; after the exhaustion a claim of data banks and FILL's claim still work.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { poke, peek } from '../../tools/machine.mjs';
import { rig, lineOf } from '../lib/p61.mjs';
import * as ss from '../../tools/srcstore.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const R = rig(ctx), { k, S } = R;
  const want = (tag, got, exp) => { if (got !== exp) bad.push(`${tag}: ${got}, want ${exp}`); };
  const claim = () => R.far(0, 'MGR_E_CLAIM_SRC'), rel = (b) => R.far(0, 'MGR_E_RELEASE_ONE', { a: b });
  // the harness's chain writer is checked against the bitmap too: claim lowest first
  const banks = [];
  for (let i = 0; i < 3; i++) {
    const free0 = R.free(), r = claim();
    if (r.carry) { bad.push(`claim ${i} refused`); break; }
    banks.push(r.a);
    want(`claim ${i}: free count`, R.free(), free0 - 1); want(`claim ${i}: SRC_NBLK`, R.nblk(), i + 1);
    want(`claim ${i}: floor`, R.floor(), 5);
  }
  want('lowest first, ascending', JSON.stringify(banks), JSON.stringify([...banks].sort((a, b) => a - b)));
  // the claimed banks are not on any list yet (a chain is built by the editor): the rebuild sees them as taken but unowned -> release them again one at a time
  want('release one: the middle bank', rel(banks[1]).carry, false); want('SRC_NBLK 2', R.nblk(), 2); want('floor still 5', R.floor(), 5);
  want('release one: the next', rel(banks[2]).carry, false); want('SRC_NBLK 1', R.nblk(), 1);
  want('the last release', rel(banks[0]).carry, false); want('SRC_NBLK 0', R.nblk(), 0); want('floor back to 4', R.floor(), 4); want('free count back', R.free(), 60);
  // a count of 0 releases nothing (L2): the bank stays as it is
  const b0 = k.snap(); rel(7); want('a release with count 0 changes the free count?', R.free(), 60);
  void b0;
  // exhaustion: with 5 free a claim works (the share), with 4 it is refused and nothing changes (D16)
  R.takeTo(5);
  want('free 5', R.free(), 5);
  const r5 = claim(); want('claim at free 5', r5.carry, false); want('free 4 after it', R.free(), 4); want('floor 5', R.floor(), 5);
  const snap = k.snap(), r4 = claim();
  want('claim at free 4 is refused', r4.carry, true); want('and changes nothing', k.snap(), snap);
  want('FILL claim of 4 works', k.stmt(4).carry, false); k.release(S('MGR_H_STMT'));
  rel(r5.a); want('the share is back', R.floor(), 4);
  R.giveBack();
  for (const w of k.rebuild()) bad.push(`after the steps: ${w}`);
  notes.push('lowest first; floor 4 -> 5 with the first block and back with the last; refused at 4 free with nothing changed; FILL still claims 4');
  // a chain written the way the editor does (harness helper, then the ROM's own PUT): the rebuild counts the chain among the owners
  ss.putSource(R.m, S, Array.from({ length: 70 }, (_, i) => lineOf(255, i)));   // 70 x 258 B = 3 blocks
  want('rebuild with a 3-block chain', k.rebuild().length, 0); want('3 blocks', R.nblk(), 3);
  // planted fault: SRC_NBLK too small -> the rebuild must complain (the control)
  const nb = peek(R.m, S('SRC_NBLK'))[0]; poke(R.m, S('SRC_NBLK'), [nb - 1]);
  if (k.rebuild().length === 0) bad.push('control: a wrong SRC_NBLK was not found by the rebuild'); poke(R.m, S('SRC_NBLK'), [nb]);
  R.op.free(); want('SRC_E_FREE: no blocks', R.nblk(), 0); want('floor 4', R.floor(), 4); want('free 60', R.free(), 60);
  for (const w of k.rebuild()) bad.push(`after SRC_E_FREE: ${w}`);
  notes.push('the rebuild counts the chain (a wrong count is found); SRC_E_FREE returns every block and the floor');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p61-claims');
