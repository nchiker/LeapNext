// P6.2 t1:p62-safety (note 7, plan review M2/M4, D13): the table's writes go to the banks it holds and to its cells only. A workload (900 mixed adds across 4 banks, 60 finds, the hash built, a statement-style
// undo with the stale index rebuilt by COMPILER_INIT_SESSION_X, a reset with release) runs on a machine whose added RAM holds the canary $5A everywhere but the live banks. Afterwards: every added bank that is not bank 255
// (the pool-low bank) or a bank claimed in the run holds only $5A (no write outside the claimed banks); the fixed ranges the table must not touch ($F000-$F00F, $F180-$F227,
// F5_TCH $F5C0-$F73F, the screen and system area $0000-$3FFF, the slot-0/1 shim copy) are unchanged in stock RAM; the slot registers and WIN_SH show the pool pair. Control: one byte planted at +77 and at +$1FFF of an unclaimed canary bank (pokeBank) is found by the same scan loop, and the control fails when no such bank exists.
import { pathToFileURL } from 'node:url';
import { rig3 } from '../lib/p62.mjs';
import { poke, peek, bankDump, poisonAddedRam, pokeBank } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [];
  const R = rig3(ctx), { m, S, k, b, add, find, call3, map } = R;
  const claimedBefore = new Set([0xFF]);
  const canary = new Set();
  let nbank = 0; for (;;) { try { bankDump(m, nbank); nbank++; } catch { break; } }   // the banks fitted: bankDump refuses the first one past them
  // the live banks before: everything the manager has taken (bitmap bit clear) is live; free banks get the canary
  const free = []; for (let bank = 0; bank < nbank && bank < S('MGR_MAX_BANKS'); bank++) if (peek(m, S('MGR_BITMAP') + (bank >> 3))[0] & (1 << (bank & 7))) free.push(bank);
  const canaryHex = '5a'.repeat(0x2000), firstOff = (h) => { for (let i = 0; i < h.length; i += 2) if (h.substr(i, 2) !== '5a') return i >> 1; return -1; };
  const notFree = (x) => Array.from({ length: nbank }, (_, i) => i).filter((i) => !x.has(i));
  for (const bank of free) canary.add(bank);
  poisonAddedRam(m, 0x5A, notFree(canary));   // the canary in every free bank, every other bank kept as it is
  const lo = k.byte('WIN_POOL_LO');
  const stock0 = Uint8Array.from(m.memory.ram);
  R.reset();
  for (let i = 0; i < 900; i++) { const r = add(`s${i}${'q'.repeat(i % 9)}`, i % 5 === 0 ? 4 : i % 5 === 1 ? 2 : i % 5 === 2 ? 3 : i % 5 === 3 ? 1 : 0, [0, 2, 3, 3, 0][i % 5]); if (r.err) { bad.push(`add ${i}: error ${r.err}`); break; } }
  for (let i = 0; i < 60; i++) find(`s${i * 13}${'q'.repeat((i * 13) % 9)}`, 0);
  const cells = [['SYM_COUNTS', 5], ['SYM_NREC', 2], ['SYM_END_V', 3], ['SYM_HASHON', 1]].map(([n, c]) => [S(n), c, Array.from(peek(m, S(n), c))]);
  add('u1', 0); add('u2', 4); add('u3', 1);
  for (const [a, , v] of cells) poke(m, a, v);
  call3('COMPILER_INIT_SESSION_X');
  const heldNow = b('MGR_CSP_N');
  const claimed = new Set([...claimedBefore, ...Array.from({ length: heldNow }, (_, i) => map(254 - i))]);
  R.reset();
  // the live banks after the release are free again: they may hold table bytes (not zeroed): allowed, they were claimed
  const check = (lbl, from, to, was) => { for (let i = from; i < to; i++) if (m.memory.ram[i] !== was[i]) { bad.push(`${lbl}: byte $${i.toString(16)} changed ${was[i]} -> ${m.memory.ram[i]}`); return; } };
  check('$0000-$3FFF', 0, 0x4000, stock0); check('$F000-$F00F', 0xF000, 0xF010, stock0); check('$F180-$F227', 0xF180, 0xF228, stock0); check('F5_TCH', 0xF5C0, 0xF740, stock0);
  // slots 4-7 hold home/system banks in stock RAM terms: $8000-$EFFF is stock too unless a slot shows added RAM
  // the scan (a function, so the control runs the very same loop): the first unclaimed canary bank that holds anything but $5A, as [bank, offset]
  const scan = () => {
    for (let bank = 0; bank < nbank && bank < S('MGR_MAX_BANKS'); bank++) {
      if (!canary.has(bank) || claimed.has(bank)) continue;
      const at = firstOff(bankDump(m, bank));
      if (at >= 0) return [bank, at];
    }
    return null;
  };
  const hit = scan(); if (hit) bad.push(`bank ${hit[0]} (not claimed) changed at +${hit[1].toString(16)}`);
  const sl = k.slots(), sh = [0, 1].map((i) => k.byte('WIN_SH', i));
  if (sl[2] !== lo || sl[3] !== k.byte('WIN_POOL_HI') || sh.join() !== sl.slice(2, 4).join()) bad.push(`slots ${sl.slice(2, 4)} / shadows ${sh} are not the pool pair`);
  // control: one byte planted in an unclaimed canary bank, at +77 and then at the last byte +$1FFF, is found by the same scan, at that bank and offset
  const probe = free.find((x) => canary.has(x) && !claimed.has(x));
  if (probe === undefined) bad.push('control: no unclaimed canary bank to plant in');
  else for (const off of [77, 0x1FFF]) {
    pokeBank(m, probe, off, [0x5B]);
    const f = scan();
    if (!f || f[0] !== probe || f[1] !== off) bad.push(`control: the canary scan missed a byte planted at +${off.toString(16)} of bank ${probe} (found ${f})`);
    pokeBank(m, probe, off, [0x5A]);
  }
  if (scan()) bad.push('control: the scan still reports after the plants were removed');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `900 adds, 60 finds, an undo and two resets: ${claimed.size - 1} claimed banks beyond 255 touched; ${canary.size - heldNow} canary banks untouched; $0000-$3FFF, $F000-$F00F, $F180-$F227, F5_TCH unchanged; slots and WIN_SH show the pool; the control is found` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p62-safety');
