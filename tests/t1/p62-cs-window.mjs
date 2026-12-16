// P6.2 t1:p62-cs-window (note 1.1, plan review H3): CS_SHOW (A = L) shows RAM_MAP[L] in slot 2 only: slot 3 is never touched, the shadow WIN_SH[0] equals the slot register afterwards, a hit (the bank is shown
// already) writes no port, a miss writes the slot register once (after the chip poll), and its cost is recorded. CS_LEAVE puts the pool back (slot 2 = pool-low, shadow agrees) and does nothing when the pool is shown.
// After a whole compile, a compile that fails (error), an exhausted one (62) and an undone statement, slot 2 is the pool-low bank and slot 3 the pool-high bank (the exit stub).
import { pathToFileURL } from 'node:url';
import { rig3 } from '../lib/p62.mjs';
import { session } from '../lib/p53.mjs';
import { labels } from '../lib/p62.mjs';
import { portTrace, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const R = rig3(ctx), { m, S, k, K, b, map } = R;
  R.reset();
  for (let i = 0; i < 700; i++) R.add(`w${i}`, 4);
  const sl = () => k.slots(), sh = () => [0, 1].map((i) => k.byte('WIN_SH', i));
  const pool = [k.byte('WIN_POOL_LO'), k.byte('WIN_POOL_HI')];
  const show = (l) => { const tr = portTrace(m); const r = R.call3('CS_SHOW', { a: l }); tr.stop(); return { r, writes: tr.ev.filter((e) => e.w && e.d && (e.sel === 0x12 || e.sel === 0x13)).length, polls: tr.ev.filter((e) => !e.w && e.d && e.sel === 0x52).length }; };
  const s3 = sl()[3];
  for (const l of [255, 254, 254, 255, 255, 254]) {
    const shown = k.slots()[2], want = map(l), { r, writes, polls } = show(l);
    if (sl()[2] !== want) bad.push(`CS_SHOW ${l}: slot 2 shows ${sl()[2]}, want ${want}`);
    if (sl()[3] !== s3) bad.push(`CS_SHOW ${l}: slot 3 changed`);
    if (sh()[0] !== sl()[2]) bad.push(`CS_SHOW ${l}: shadow ${sh()[0]} vs slot ${sl()[2]}`);
    const hit = shown === want;
    if (hit && writes) bad.push(`CS_SHOW ${l}: a hit wrote ${writes} slot registers`);
    if (!hit && writes !== 1) bad.push(`CS_SHOW ${l}: a miss wrote ${writes} slot registers, want 1`);
    if (!hit && polls < 1) bad.push(`CS_SHOW ${l}: no chip poll before the write`);
    notes.push(`${hit ? 'hit' : 'miss'} ${r.instr} instr`);
  }
  const lv = R.call3('CS_LEAVE');
  if (sl()[2] !== pool[0] || sl()[3] !== pool[1] || sh()[0] !== pool[0]) bad.push(`CS_LEAVE: slots ${sl().slice(2, 4)}, shadow ${sh()}, want the pool ${pool}`);
  const lv2 = R.call3('CS_LEAVE');
  if (lv2.instr >= lv.instr) bad.push('CS_LEAVE with the pool shown costs as much as with a compile bank');
  // after compiles, in a typed session
  const s = session(ctx), { F, run: go, out, SY } = s;
  const poolNow = () => [s.byte('WIN_POOL_LO'), s.byte('WIN_POOL_HI')];
  const slots = () => s.k.slots().slice(2, 4);
  const want = () => poolNow().join();
  F.setProgram([...labels(1400), 'PRINT 1', 'END']); go();
  if (slots().join() !== want()) bad.push(`after a compile: slots ${slots()}, pool ${poolNow()}`);
  out(':a = 1: b = 2: PRINT )');
  if (slots().join() !== want()) bad.push(`after an undone statement: slots ${slots()}, pool ${poolNow()}`);
  F.setProgram([...labels(30), 'PRINT 1 +', 'END']); go();
  if (slots().join() !== want()) bad.push(`after a compile error: slots ${slots()}, pool ${poolNow()}`);
  if (s.byte('WIN_SH') !== poolNow()[0]) bad.push('shadow disagrees after the error');
  const why = s.check(); if (why.length) bad.push(why[0]);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `CS_SHOW: ${[...new Set(notes)].join(', ')} (a hit writes no port, a miss one write after the poll); CS_LEAVE restores the pool in ${lv.instr} instr (${lv2.instr} when shown); the pool is back after a compile, an error and an undone statement` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p62-cs-window');
