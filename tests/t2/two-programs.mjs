// t2:two-programs (docs/parts/two-programs.md 2-4, 8): LeapNext and LeapNext-C each keep their own program. Blocks of both marks planted in added memory, then Reset: the own chain comes back, the other's is reserved (banks
// taken, signatures and bytes intact) and never read as a program; NEW, N held, DIM to the limit and the app build's cell copy leave it alone. Controls: with the reserve step patched out (bank 2; bank 7 for the app), it fails.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { fileKit, addedRamSave, addedRamLoad, bankBytes, pokeBank, diskHost, poisonAddedRam, runUntil, screenRows } from '../../tools/machine.mjs';
import { rawRecord, putSource } from '../../tools/srcstore.mjs';
import { reset, cells, plant, TICKS_PER_FRAME } from '../lib/p66.mjs';
import { appEnv, exportProg, loader, parseFile, BIG } from '../lib/app.mjs';

const OWN = 0x4C, OTHER = 0x43;
const block = (copy, b) => Buffer.from(copy.subarray(b * 8192, (b + 1) * 8192));
const marked = (copy, mark) => { const out = []; for (let b = 0; b * 8192 < copy.length; b++) if (copy[b * 8192 + 6] === mark && copy[b * 8192 + 7] === (b ^ 0xA5)) out.push(b); return out; };
const put = (copy, bank, mark, opts) => { plant(copy, bank, opts); copy[bank * 8192 + 6] = mark; };
const chain = (copy, mark, banks, lines) => banks.forEach((b, i) => put(copy, b, mark, { next: banks[i + 1] ?? 0xFF, prev: banks[i - 1] ?? 0xFF, records: [rawRecord(lines[i])] }));
// enough arrays to use up every bank a DIM may claim: the run ends with an error
const dims = (n, size) => Array.from({ length: n }, (_, i) => `DIM a${'abcdefghij'[i]}(${size})`);

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home');
  const boot = (images) => { const m = ctx.machine('full', images), F = fileKit(m, SY); F.boot(); return { m, F, S: F.sym }; };
  let { m, F, S } = boot({ images: 'build' });
  const free = () => cells(m, S).free;
  const start = free();
  const clean = () => { const c = addedRamSave(m); for (let b = 0; b * 8192 < c.length; b++) if (marked(c, OWN).includes(b) || marked(c, OTHER).includes(b)) c.fill(0, b * 8192, b * 8192 + 8); return c; };
  const load = (plantIt, opts) => { F.type('NEW'); const c = clean(); plantIt(c); addedRamLoad(m, c); reset(m, S, opts); return c; };
  // the other's blocks: still signed, byte for byte
  const intact = (tag, was, banks) => {
    const now = addedRamSave(m);
    for (const b of banks) if (!block(now, b).equals(block(was, b))) bad.push(`${tag}: bank ${b} of the other language's program changed`);
    if (marked(now, OTHER).join() !== [...banks].sort((a, b) => a - b).join()) bad.push(`${tag}: banks signed $43 are [${marked(now, OTHER)}], wanted [${banks}]`);
  };
  const expect = (tag, { lines, nblk, reserved }) => {
    const c = cells(m, S);
    if (c.lines !== lines.length || c.nblk !== nblk || c.floor !== (nblk ? 1 : 0) || c.free !== start - nblk - reserved) bad.push(`${tag}: lines/blocks/floor/free ${c.lines}/${c.nblk}/${c.floor}/${c.free}, wanted ${lines.length}/${nblk}/${nblk ? 1 : 0}/${start - nblk - reserved}`);
    if (F.row23().includes('PROGRAM KEPT') !== (lines.length > 0)) bad.push(`${tag}: row 23 "${F.row23()}"`);
    if (lines.length && F.prog().toString('latin1') !== Buffer.concat(lines.map((t) => rawRecord(t))).toString('latin1')) bad.push(`${tag}: the store differs`);
  };
  const mine = ['PRINT 1', 'PRINT 2'], theirs = ['main() {', '}'];
  // interleaved, the other's head in the lowest bank
  const both = (c) => { chain(c, OTHER, [0, 2], theirs); chain(c, OWN, [1, 3], mine); };
  let was = load(both);
  expect('both', { lines: mine, nblk: 2, reserved: 2 }); intact('both', was, [0, 2]);
  reset(m, S); expect('both, second Reset', { lines: mine, nblk: 2, reserved: 2 }); intact('both, second Reset', was, [0, 2]);
  // NEW: own gone, the other's kept; typing and DIM to the limit leave its bytes alone
  F.type('NEW'); reset(m, S); expect('NEW', { lines: [], nblk: 0, reserved: 2 }); intact('NEW', was, [0, 2]);
  const fill = (tag, banks, copy) => {
    F.setProgram(dims(4, 30000)); F.type('RUN');
    const left = free();
    if (left > 20) bad.push(`${tag}: ${left} banks still free after the DIMs`);
    F.dismiss(); intact(tag, copy, banks);
  };
  fill('DIM to the limit', [0, 2], was);
  notes.push('both chains: own comes back, the other reserved and intact over two Resets, NEW and DIM to the limit');
  was = load((c) => chain(c, OTHER, [0, 2], theirs));
  expect('only the other', { lines: [], nblk: 0, reserved: 2 }); intact('only the other', was, [0, 2]);
  F.type('PRINT 9'); intact('only the other, a typed line', was, [0, 2]);
  was = load(both, { n: true });
  expect('N held', { lines: [], nblk: 0, reserved: 2 }); intact('N held', was, [0, 2]);
  if (marked(addedRamSave(m), OWN).length) bad.push(`N held: own signatures left in [${marked(addedRamSave(m), OWN)}]`);
  was = load((c) => { put(c, 1, OWN, { records: [] }); chain(c, OTHER, [0, 2], theirs); });
  expect('an empty own chain', { lines: [], nblk: 0, reserved: 2 }); intact('an empty own chain', was, [0, 2]);
  if (marked(addedRamSave(m), OWN).length) bad.push('an empty own chain: its signature is left');
  // a good chain with no lines does not end the search: the next head of the same mark is taken
  was = load((c) => { put(c, 0, OTHER, { records: [] }); chain(c, OTHER, [2, 4], theirs); });
  expect('an empty head before the chain', { lines: [], nblk: 0, reserved: 2 }); intact('an empty head before the chain', was, [2, 4]);
  // damaged: the second block points back at the wrong bank; and a chain that mixes the marks
  load((c) => { chain(c, OTHER, [0, 2], theirs); c[2 * 8192 + 1] = 5; chain(c, OWN, [1], mine.slice(0, 1)); });
  expect('a damaged other chain', { lines: mine.slice(0, 1), nblk: 1, reserved: 0 });
  if (marked(addedRamSave(m), OTHER).length) bad.push(`a damaged other chain: signatures left in [${marked(addedRamSave(m), OTHER)}]`);
  load((c) => { chain(c, OTHER, [0, 2], theirs); c[2 * 8192 + 6] = OWN; });
  expect('a chain of mixed marks', { lines: [], nblk: 0, reserved: 0 });
  if (marked(addedRamSave(m), OTHER).length + marked(addedRamSave(m), OWN).length) bad.push('a chain of mixed marks: signatures left');
  notes.push('only the other, N held, an empty own chain, an empty head, damaged and mixed chains');
  // the other chain is checked by its headers only: damage inside a record stays reserved (its own ROM rejects it); a header's line count of 3,072 or more does not
  was = load((c) => { chain(c, OTHER, [0, 2], theirs); c[2 * 8192 + 8] = 0xEE; });
  expect('damage inside a record of the other', { lines: [], nblk: 0, reserved: 2 }); intact('damage inside a record of the other', was, [0, 2]);
  load((c) => { chain(c, OTHER, [0, 2], theirs); c[2 * 8192 + 3] = 12; });
  expect('3,072 lines in one block of the other', { lines: [], nblk: 0, reserved: 0 });
  if (marked(addedRamSave(m), OTHER).length) bad.push('3,072 lines in one block of the other: signatures left');
  // a hidden program, large ones too, starts within the 90-frame boot limit
  for (const n of [1000, 10000]) {
    F.type('NEW');
    addedRamLoad(m, clean());
    if (!putSource(m, S, Array.from({ length: n }, (_, i) => 'PRINT "line ' + String(i).padStart(5, '0') + '"'))) bad.push(`${n} lines did not fit`);
    const c = addedRamSave(m), banks = marked(c, OWN);
    for (const b of banks) c[b * 8192 + 6] = OTHER;
    addedRamLoad(m, c);
    const t = reset(m, S) / TICKS_PER_FRAME;
    if (t > 90) bad.push(`a hidden program of ${n} lines: ${t.toFixed(2)} frames, over 90`);
    expect(`${n} hidden lines`, { lines: [], nblk: 0, reserved: banks.length }); intact(`${n} hidden lines`, c, banks);
    notes.push(`${n} hidden lines (${banks.length} banks): ${t.toFixed(2)} frames`);
  }
  // control: the reserve step patched out of bank 2
  {
    const banks = Uint8Array.from(ctx.file('out/build/leapnext-banks.bin')), a = ctx.sym('file:out/build/banks/2/bank.sym', 'SRC_RESERVE');
    const at = [];
    for (let i = 2 * 8192; i < 3 * 8192 - 2; i++) if (banks[i] === 0xD4 && banks[i + 1] === (a & 255) && banks[i + 2] === a >> 8) at.push(i);
    if (at.length !== 1) bad.push(`control: ${at.length} calls of SRC_RESERVE found`);
    else {
      banks.fill(0, at[0], at[0] + 3);
      ({ m, F, S } = boot({ home: ctx.file('out/build/leapnext-0.rom'), ex: ctx.file('out/build/leapnext-1.rom'), banks }));
      const c = clean(); chain(c, OTHER, [0, 2], theirs); addedRamLoad(m, c); reset(m, S);
      if (free() !== start || marked(addedRamSave(m), OTHER).length) bad.push('control: with the reserve call patched out the other program is still reserved');
    }
  }
  // the app build: the loader copies the exporter's map over; the start after it reserves again
  {
    const env = appEnv(ctx), file = exportProg(ctx, env, dims(8, 60000)).file;
    const first = parseFile(file).banks.map((b) => b.bank);
    const appRun = (patched) => {
      let k;
      if (patched) {                           // (the kit's loader patches HOME only: the banks here)
        const banks = Uint8Array.from(env.banks), e = ctx.sym('app-home', 'SRC_E_RESERVE'), at = [];
        for (let i = 7 * 8192; i < 8 * 8192 - 6; i++) if (banks[i] === 0xCD && banks[i + 3] === 2 && banks[i + 4] === (e & 255) && banks[i + 5] === e >> 8) at.push(i);
        if (at.length !== 1) { bad.push(`app control: ${at.length} far calls of SRC_E_RESERVE found`); return null; }
        banks.fill(0, at[0], at[0] + 6);
        const d = diskHost(); d.put('PROG.APP', file);
        const am = ctx.machine('full', { home: ctx.file('out/app/build/leapnext-0.rom'), ex: ctx.file('out/app/build/leapnext-1.rom'), banks, memory: BIG, disk: d.host });
        poisonAddedRam(am, 0xA7);
        const wait = () => { if (runUntil(am, [env.S('IO_READ_KEY')], { maxInstr: 2_000_000_000 }).status !== 'HIT') throw new Error('app control: no key wait'); };
        k = { m: am, wait, rows: () => screenRows(am).filter(Boolean).join(' | ') };
      } else k = loader(ctx, env, { files: { 'PROG.APP': file } });
      const head = (b, prev, next) => { const t = rawRecord('main() {}'); pokeBank(k.m, b, 0, Buffer.concat([Buffer.from([next, prev, 1, 0, t.length, 0, OTHER, b ^ 0xA5]), t])); };
      head(0, 0xFF, 1); head(1, 0, 0xFF);
      const before = [bankBytes(k.m, 0), bankBytes(k.m, 1)];
      k.wait(2_000_000_000);
      return { same: before.every((x, i) => x.equals(bankBytes(k.m, i))), screen: k.rows() };
    };
    const r = appRun(false);
    if (!r.same) bad.push(`app: the other language's program changed (${r.screen})`);
    if (!/LINE \d/.test(r.screen)) bad.push(`app: the DIMs did not reach the limit: ${r.screen}`);
    const c = appRun(true);
    if (c && c.same) bad.push('app control: with the reserve call patched out the other program is unchanged');
    // an app of several code banks: the exporter puts those after the first above bank 111, so a program hidden in low banks survives the load
    {
      const big = exportProg(ctx, env, Array.from({ length: 1500 }, (_, i) => 'PRINT "line ' + i + '"')).file;
      const code = parseFile(big).banks.map((b) => b.bank);
      if (code.length < 3 || code.slice(1).some((b) => b < 112)) bad.push(`multi-bank app: code banks ${code}`);
      const k = loader(ctx, env, { files: { 'PROG.APP': big } });
      const low = Array.from({ length: 8 }, (_, b) => b), t = rawRecord('main() {}');
      for (const b of low) pokeBank(k.m, b, 0, Buffer.concat([Buffer.from([b < 7 ? b + 1 : 0xFF, b ? b - 1 : 0xFF, 1, 0, t.length, 0, OTHER, b ^ 0xA5]), t]));
      const before = low.map((b) => bankBytes(k.m, b));
      k.wait(2_000_000_000);
      if (!before.every((x, i) => x.equals(bankBytes(k.m, i)))) bad.push(`multi-bank app: the hidden program changed (code banks ${code})`);
      notes.push(`multi-bank app (code banks ${code}): a program hidden in banks 0-7 unchanged`);
    }
    notes.push(`app: DIM to the limit leaves the other program (code banks ${first}); both controls fail without the reserve step`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:two-programs');
