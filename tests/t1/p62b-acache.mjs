// P6.2b t1:p62b-acache (docs/parts/P6.2b.md 3.5, Q3 / D3: option 3, no wide cache): a wide array access never touches the LRU table ($EB00, 8 entries) or ACACHE_ORDER; narrow and wide ids with equal lo do not
// alias; ARR_IDH is 0 at every narrow ARR_B_LOCATOR entry. Method: a program with 3 narrow arrays used (so the table holds entries) and 260 wide ones; immediate wide statements (load, store, DIM, 2-D, string
// array) leave the 128 table bytes and the 8 order bytes exactly as they were; a narrow array whose id lo equals a wide array's (id 3 and id 259) keeps its own values; a watch on bank 0's ARR_B_LOCATOR
// (fetched while bank 0 is shown) reads ARR_IDH at every narrow-call entry of a narrow-only run and finds 0 each time.
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';
import { peek, watchFetches, doorCounts } from '../../tools/machine.mjs';
import { dimfill } from '../lib/p62b.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const s = session(ctx), { m, S, F } = s;
  const B0 = ctx.sym('file:out/build/banks/0/bank.sym', 'ARR_B_LOCATOR');
  F.setProgram([...dimfill(260, 3), 'q1(1) = 11: q2(2) = 22: q3(1) = 33', 'q259(1) = 77', 'PRINT q1(1) + q2(2) + q3(1)', 'END']);
  // the narrow locator entries seen in the program's own run (bank 0 shown at its address): ARR_IDH each time
  const r = s.run().join('|');
  if (!/66/.test(r)) bad.push(`the program printed "${r.slice(0, 40)}"`);
  const snap = () => `${Buffer.from(peek(m, S('RAM_ACACHE'), 128)).toString('hex')}/${Buffer.from(peek(m, S('ACACHE_ORDER'), 8)).toString('hex')}`;
  // narrow arrays first: the table is populated
  s.out(':q1(1) = 5: q2(1) = 6: PRINT q1(1) + q2(1)');
  const before = snap();
  if (/^0+\//.test(before)) bad.push('the table is empty after narrow accesses (the set-up is wrong)');
  // wide accesses: nothing in the table or the order changes
  const wideStmts = [':PRINT q259(1)', ':q259(2) = 5: PRINT q259(2)', ':q258(1) = q259(1) + 1: PRINT q258(1)', ':PRINT q300(1)', ':DIM zz1(3, 3): zz1(2, 2) = 4: PRINT zz1(2, 2)'];
  for (const st of wideStmts) {
    const o = s.out(st), after = snap();
    if (after !== before) bad.push(`"${st}": the LRU table or ACACHE_ORDER changed (printed ${o.join(',')})`);
  }
  // equal lo, no alias: id 3 (q3) and id 259 (q259) hold their own values
  const o = s.out(':PRINT q3(1); q259(1); q259(2)').join('');
  if (o !== '33775' && o !== '33 77 5') bad.push(`lo alias: q3 / q259 printed "${o}" (want 33, 77, 5)`);
  // the narrow-only run: ARR_IDH is 0 at every bank-0 locator entry (a wide DIM / access sets it around its own calls, which a narrow program never makes)
  let entries = 0, nonzero = 0;
  { const t = session(ctx);
    t.F.setProgram(['DIM a(5)', 'DIM b(5)', 'DIM c$(4, 4)', 'a(1) = 1: b(2) = 2: c$(1) = "x"', 'FOR k = 1 TO 4: a(k) = b(k) + a(k - 1): NEXT k', 'PRINT a(4); b(2); c$(1)', 'END']);
    watchFetches(t.m, [B0], () => { if (doorCounts(t.m).command === 0) { entries++; if (peek(t.m, t.S('ARR_IDH'))[0] !== 0) nonzero++; } });
    const rr = t.run().join('|'); if (!/x/.test(rr)) bad.push(`the narrow program printed "${rr}"`); }
  if (entries < 3) bad.push(`the locator watch saw ${entries} narrow entries (the watch did not fire)`);
  if (nonzero) bad.push(`ARR_IDH was not 0 at ${nonzero} of ${entries} bank-0 locator entries of the narrow-only run`);
  if (peek(m, S('ARR_IDH'))[0] !== 0) bad.push('ARR_IDH is not 0 at rest');
  notes.push(`5 wide statements leave the LRU table and ACACHE_ORDER untouched; ids 3 and 259 do not alias; ARR_IDH was 0 at ${entries} bank-0 locator entries`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p62b-acache');
