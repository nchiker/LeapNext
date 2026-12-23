// P6.6 t1:p66-damage (docs/parts/P6.6.md 2.3, 6): each check of the recovery broken in turn on a good chain of three blocks, the 32,767-line limit, power-on noise and 200 seeded random byte changes. A refused chain gives an empty program
// with no signature left; after every case the machine is at the key wait and a new line can be typed and run.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { fileKit, addedRamSave, addedRamLoad, peek, watchReads } from '../../tools/machine.mjs';
import { rawRecord, chain } from '../../tools/srcstore.mjs';
import { lcg } from '../lib/p61.mjs';
import { reset, cells, signed, plant } from '../lib/p66.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY), S = F.sym;
  F.boot();
  const free0 = cells(m, S).free;
  const u = (i) => ('REM ' + String(i).padStart(5, '0')).padEnd(255, 'x');
  F.setProgram(Array.from({ length: 93 }, (_, i) => u(i)), { stay: true });
  const good = addedRamSave(m), c = chain(m, S), [a, b, d] = c.banks;
  if (c.n !== 3) bad.push(`set-up: ${c.n} blocks, want 3`);
  const usable = () => {
    F.type('NEW'); F.type('PRINT 6 * 7'); F.type('RUN');
    const ok = F.rows().slice(0, 3).some((r) => r.startsWith('42')); F.dismiss();
    return ok;
  };
  // the good chain comes back (the control)
  reset(m, S); if (cells(m, S).lines !== 93) bad.push(`the control: ${cells(m, S).lines} lines`);
  const trial = (name, edit, { src = good } = {}) => {
    const copy = Uint8Array.from(src); edit(copy);
    addedRamLoad(m, copy); reset(m, S);
    const got = cells(m, S);
    if (got.lines !== 0 || got.nblk !== 0 || got.free !== free0 || got.floor !== 4) bad.push(`${name}: ${got.lines} lines, ${got.nblk} blocks, free ${got.free} (want ${free0}), floor ${got.floor}`);
    else if (signed(addedRamSave(m)).length) bad.push(`${name}: signatures left`);
    if (!usable()) bad.push(`${name}: a new line does not run`);
  };
  const at = (bank, off) => bank * 8192 + off;
  const set = (bank, off, v) => (x) => { x[at(bank, off)] = v; };
  const add = (bank, off, d16) => (x) => { const o = at(bank, off), v = (x[o] | (x[o + 1] << 8)) + d16; x[o] = v & 255; x[o + 1] = (v >> 8) & 255; };
  const used = (bank) => good[at(bank, 4)] | (good[at(bank, 5)] << 8);
  trial('head signature byte 6', set(a, 6, 0x4D));
  trial('head signature byte 7', set(a, 7, (a ^ 0xA5) ^ 1));
  trial('middle signature', set(b, 6, 0));
  trial('tail signature (a copied block)', set(d, 7, a ^ 0xA5));
  trial('head with a previous block', set(a, 1, b));
  trial('middle SB_PREV wrong', set(b, 1, d));
  trial('SB_USED over 8,184', (x) => { x[at(a, 4)] = 0xF9; x[at(a, 5)] = 0x1F; });
  trial('SB_USED one more', add(b, 4, 1));
  trial('SB_USED one less', add(b, 4, -1));
  trial('record length 0', (x) => { x[at(a, 8)] = 0; x[at(a, 9)] = 0; });
  trial('record length 257', (x) => { x[at(a, 8)] = 1; x[at(a, 9)] = 1; });
  trial('record length 512', (x) => { x[at(a, 8)] = 0; x[at(a, 9)] = 2; });
  trial('a record that runs past SB_USED', (x) => { x.fill(0); plant(x, a, { records: [rawRecord('PRINT 1', 200)] }); });
  // code review L2: a whole block that is good but for one record of 257 bytes (the reader would cut it to 255 characters)
  trial('one record of 257 bytes, ended by CR', (x) => { x.fill(0); plant(x, a, { records: [rawRecord('x'.repeat(256))] }); });
  // code review L2: three checks whose removal still ends in a refusal, but only after the walk has read past the block's window. The CPU's data reads at $8000-$9FFF during a Reset are counted and compared with a Reset that finds no
  // block at all (the cold start's own clearing reads there). 31 records of 258 bytes (7,998) leave 186 of the 8,184. The fourth such check, length 0, cannot read further (the byte taken for the CR is the length's own 0): it is held
  // by reading ln_warm.inc only.
  {
    const reads = (copy) => {
      addedRamLoad(m, copy);
      let n = 0;
      const off = watchReads(m, (addr) => { if (addr >= 0x8000 && addr < 0xA000) n++; });
      reset(m, S); off();
      return n;
    };
    const base = reads(new Uint8Array(good.length));
    const full = (last) => Array.from({ length: 31 }, () => rawRecord('x'.repeat(255))).concat([rawRecord('y'.repeat(last - 3))]);
    for (const [name, o] of [['SB_USED 8,198, the records walking to it', { records: full(200) }], ['a record that runs past SB_USED at the window end', { records: full(200), used: 8184 }], ['one odd byte left at the window end', { records: full(185), used: 8184 }]]) {
      trial(name, (x) => { x.fill(0); plant(x, a, o); });
      const copy = new Uint8Array(good.length); plant(copy, a, o);
      const past = reads(copy) - base;
      if (past) bad.push(`${name}: ${past} read(s) past the block's window`);
    }
  }
  trial('a record not ended by CR', set(a, 8 + 257, 0x41));
  trial('SB_LINES one more', add(b, 2, 1));
  trial('SB_LINES one less', add(b, 2, -1));
  trial('an empty middle block', (x) => { x.set([x[at(b, 0)], x[at(b, 1)], 0, 0, 0, 0], at(b, 0)); });
  trial('an empty tail', (x) => { x.set([0xFF, x[at(d, 1)], 0, 0, 0, 0], at(d, 0)); });
  trial('a link to a bank that is not free', set(d, 0, peek(m, S('WIN_CODE'))[0]));
  trial('a link past the manager', set(d, 0, 230));
  trial('a loop back to the head', set(d, 0, a));
  trial('a loop back to the middle', set(d, 0, b));
  // 13 blocks of 2,728 blank lines = 35,464 lines: past 32,767 (12 blocks = 32,736 would be good)
  const blank = Array.from({ length: 2728 }, () => rawRecord(''));
  const long = (n) => (x) => { x.fill(0); const bs = Array.from({ length: n }, (_, i) => 10 + i); bs.forEach((k, i) => plant(x, k, { prev: i ? bs[i - 1] : 0xFF, next: i < n - 1 ? bs[i + 1] : 0xFF, records: blank })); };
  trial('35,464 lines', long(13));
  { const copy = Uint8Array.from(good); long(12)(copy); addedRamLoad(m, copy); reset(m, S); if (cells(m, S).lines !== 32736) bad.push(`32,736 lines: ${cells(m, S).lines} came back`); }
  notes.push('every check refuses its damage and the machine is usable; 12 full blocks of blank lines come back, 13 (past 32,767) do not');
  // power-on noise in all added RAM
  { const rnd = lcg(7), copy = Uint8Array.from(good); for (let i = 0; i < copy.length; i++) copy[i] = rnd(256); addedRamLoad(m, copy); reset(m, S); const got = cells(m, S); if (got.lines || got.nblk || got.free !== free0) bad.push(`noise: ${got.lines} lines, ${got.nblk} blocks`); if (!usable()) bad.push('noise: a new line does not run'); }
  // 200 random changes of 1-4 bytes in the chain's headers and records: whatever comes back, nothing crashes and the counts agree
  const rnd = lcg(200);
  let back = 0;
  for (let i = 0; i < 200 && bad.length < 4; i++) {
    const copy = Uint8Array.from(good);
    for (let k = 1 + rnd(4); k; k--) { const bank = [a, b, d][rnd(3)]; copy[at(bank, rnd(2) ? rnd(8) : rnd(8 + used(bank)))] = rnd(256); }
    addedRamLoad(m, copy); reset(m, S);
    const got = cells(m, S);
    if (got.lines) { back++; if (chain(m, S).headers.reduce((t, h) => t + h.lines, 0) !== got.lines) bad.push(`random ${i}: the blocks' lines do not add to ${got.lines}`); }
    else if (got.nblk || got.free !== free0) bad.push(`random ${i}: empty but ${got.nblk} blocks, free ${got.free}`);
    if (!usable()) bad.push(`random ${i}: a new line does not run`);
  }
  notes.push(`noise gives nothing; 200 random changes: ${back} programs came back (a changed letter passes), the machine usable after each`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p66-damage');
