// P6.6 t2:p66-warm (docs/parts/P6.6.md 2, 6): the program comes back after Reset. Typed lines, Reset: the same store and LIST, the notice PROGRAM KEPT, RUN works; an edit and a second Reset; the manager's free count, floor and FREE() as before
// (the recovered banks are taken before anything claims, 2.2). Then the ROM's own edits leave every block signed: splits at the head, the middle and the tail, and a merge, each followed by a Reset.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { fileKit, readMapped } from '../../tools/machine.mjs';
import { rig, lineOf } from '../lib/p61.mjs';
import { reset, cells } from '../lib/p66.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY), S = F.sym;
  F.boot();
  // 2.2, code review L3: the recovery is the FIRST thing in V2_SHELL_ENTRY, before anything can claim a bank (ARR_RESET claims nothing at a cold start today, so no behaviour shows the order)
  const e = S('SRC_E_RECOVER'), head = Array.from(readMapped(m, S('V2_SHELL_ENTRY'), 4));
  if (head.join() !== [0xF7, S('BANK_SRC'), e & 255, e >> 8].join()) bad.push(`V2_SHELL_ENTRY starts with ${head}, not RST $30 to SRC_E_RECOVER`);
  if (F.row23().includes('PROGRAM KEPT')) bad.push('a cold start says PROGRAM KEPT');
  F.type('a = 6'); F.type('PRINT a * 7'); F.type('REM end');
  const state = () => { F.type('LIST'); const list = F.rows().slice(0, 23).join('|'); F.dismiss(); return { store: F.prog().toString('latin1'), list }; };
  const c0 = cells(m, S), before = state();
  const free = () => { F.type(':PRINT FREE()'); const r = F.rows().slice(0, 23).join('|'); F.dismiss(); return r; };
  const free0 = free();
  const again = (tag, want, c) => {
    reset(m, S);
    const got = cells(m, S);
    if (!F.row23().includes('PROGRAM KEPT')) bad.push(`${tag}: row 23 is "${F.row23()}", not PROGRAM KEPT`);
    if (got.lines !== c.lines || got.nblk !== c.nblk || got.free !== c.free || got.floor !== c.floor) bad.push(`${tag}: lines/blocks/free/floor ${got.lines}/${got.nblk}/${got.free}/${got.floor}, before ${c.lines}/${c.nblk}/${c.free}/${c.floor}`);
    if (F.prog().toString('latin1') !== want.store) bad.push(`${tag}: the store differs`);
    const l = state().list; if (l !== want.list) bad.push(`${tag}: LIST differs: ${l.slice(0, 120)}`);
  };
  again('first Reset', before, c0);
  if (free() !== free0) bad.push('FREE() differs after the Reset');
  F.type('RUN'); if (!F.rows().slice(0, 23).some((r) => r.startsWith('42'))) bad.push(`RUN after the Reset: ${F.rows().slice(0, 4).join('|')}`); F.dismiss();
  F.type('PRINT a + 1');
  const c1 = cells(m, S), edited = state();
  again('second Reset, after an edit', edited, c1);
  notes.push('typed program: Reset keeps store, LIST, notice, free count, floor and FREE(); RUN prints 42; an edit and a second Reset');

  // splits and a merge by the ROM's own editor entries: every block must be signed, or the chain is refused
  const R = rig(ctx), { op } = R;
  let model = [];
  const u = (i, len = 255) => ('REM ' + String(i).padStart(5, '0')).padEnd(len, 'x');
  const after = (tag) => {
    reset(R.m, R.S);
    for (const w of R.check(model, { pair: false }).bad.slice(0, 2)) bad.push(`${tag}: ${w}`);
    if (R.nblk() === 0) bad.push(`${tag}: nothing came back`);
  };
  for (const [tag, at] of [['split of the head', 3], ['split of a middle block', 40], ['split of the tail', 80]]) {
    model = []; op.free();
    for (let i = 0; i < 93; i++) { op.put(i, u(i)); model.push(u(i)); }
    const n = R.nblk(); op.ins(at, lineOf(200, 3)); model.splice(at, 0, lineOf(200, 3));
    if (R.nblk() !== n + 1) bad.push(`${tag}: ${n} blocks became ${R.nblk()}, not a split`);
    after(tag);
  }
  { const n = R.nblk(); for (let i = 0; i < 40; i++) { op.del(5); model.splice(5, 1); } if (R.nblk() >= n) bad.push(`the deletes did not merge: ${n} blocks, then ${R.nblk()}`); after('a merge'); }
  { while (model.length > 1) { op.del(0); model.shift(); } after('all but one line deleted'); }
  notes.push('splits at the head, middle and tail, a merge, the chain down to one line: each comes back');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p66-warm');
