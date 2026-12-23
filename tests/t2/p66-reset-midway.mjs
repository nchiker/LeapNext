// P6.6 t2:p66-reset-midway (docs/parts/P6.6.md 2.4, 6): Reset in the middle of an edit gives the old text, the new text or an empty program, nothing else. Each edit is stepped instruction by instruction through the ROM's own entry, every
// distinct added-RAM state it passes through is kept, and each one is booted: that covers every instant a Reset can fall (the cold start clears everything else).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { callRoutine, poke, addedRamSave, addedRamLoad } from '../../tools/machine.mjs';
import * as ss from '../../tools/srcstore.mjs';
import { rig } from '../lib/p61.mjs';
import { reset } from '../lib/p66.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const R = rig(ctx), { m, S, op } = R;
  const STUB = 0xF980, DONE = 0xF990, IN = S('EDIT_LINE_BUF');
  const short = (i) => 'PRINT ' + String(10 + i);                                   // equal lengths: a moved tail then still walks
  const long = (i) => ('REM ' + String(i).padStart(5, '0')).padEnd(255, 'x');       // 31 to a block
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const del = (i, l) => ({ entry: 'SRC_E_DEL', i, then: (x) => x.splice(i, 1) });
  const ins = (i, t) => ({ entry: 'SRC_E_INS', i, t, then: (x) => x.splice(i, 0, t) });
  const put = (i, t) => ({ entry: 'SRC_E_PUT', i, t, then: (x) => { x[i] = t; } });
  const cases = [
    ['delete in one block', many(8, short), del(2)],
    ['insert in one block', many(8, short), ins(2, short(50))],
    ['replace by a longer line', many(8, short), put(2, 'PRINT 123456')],
    ['replace by a shorter line', many(8, short), put(2, 'PRINT 1')],
    ['append to a new tail', many(31, long), put(31, long(99))],
    ['split of the head', many(62, long), ins(3, long(99))],
    ['split of the tail', many(93, long), ins(80, long(99))],
    ['delete that empties the head', [long(0), ...many(31, long)], del(0)],
    ['delete that merges', many(62, long), del(40)],
  ];
  // a block holds 31 long lines: "empties the head" first leaves one line in the head by hand
  let states = 0;
  for (const [name, start, e] of cases) {
    op.free();
    let model = start.slice();
    for (let i = 0; i < model.length; i++) op.put(i, model[i]);
    if (name === 'delete that empties the head') { for (let i = 0; i < 30; i++) { op.del(1); model.splice(1, 1); } }
    if (name === 'delete that merges') { for (let i = 0; i < 14; i++) { op.del(32); model.splice(32, 1); } for (let i = 0; i < 2; i++) { op.del(0); model.shift(); } }
    const next = model.slice(); e.then(next);
    const banks = () => ss.chain(m, S).banks;
    const before = addedRamSave(m), watch = new Set(banks());
    // the banks an edit may claim: the lowest free ones
    for (let b = 0, n = 0; n < 3 && b < 64; b++) if (R.k.freeSet().has(b)) { watch.add(b); n++; }
    const far = S('FARCALL'), at = S(e.entry);
    poke(m, STUB, [0xCD, far & 255, far >> 8, 2, at & 255, at >> 8, 0xC3, DONE & 255, DONE >> 8]);
    poke(m, DONE, [0x18, 0xFE]);
    if (e.t !== undefined) poke(m, IN, [...Buffer.from(e.t, 'latin1'), 0]);
    callRoutine(m, STUB, { retTo: DONE });
    Object.assign(m.cpu.state, { d: e.i >> 8, e: e.i & 255, h: IN >> 8, l: IN & 255 });
    const seen = [before];
    const same = (x, y) => [...watch].every((b) => Buffer.from(x.buffer, b * 8192, 8192).equals(Buffer.from(y.buffer, b * 8192, 8192)));
    let n = 0;
    for (; n < 400_000 && m.cpu.state.pc !== DONE; n++) {
      m.stepInstruction();
      const now = addedRamSave(m); if (!same(now, seen[seen.length - 1])) seen.push(now);
    }
    if (m.cpu.state.pc !== DONE) { bad.push(`${name}: the edit did not return`); break; }
    const want = { old: model.join('\n'), new: next.join('\n'), empty: '' };
    const got = { old: 0, new: 0, empty: 0 };
    for (const [i, st] of seen.entries()) {
      addedRamLoad(m, st); reset(m, S);
      const text = ss.readLines(m, S).join('\n'), kind = Object.keys(want).find((k) => want[k] === text);
      if (kind) got[kind]++;
      else bad.push(`${name}: state ${i} of ${seen.length} comes back as ${ss.readLines(m, S).length} lines that are neither the old text (${model.length}) nor the new (${next.length})`);
    }
    if (!got.new) bad.push(`${name}: the finished edit did not come back`);
    states += seen.length;
    notes.push(`${name}: ${seen.length} states (old ${got.old}, new ${got.new}, empty ${got.empty})`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 6).join('; ') : `${states} states; ` + notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p66-reset-midway');
