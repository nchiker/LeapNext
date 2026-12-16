// P6.1 t1:p61-dma (reduced; code review Q3a, plan review L7): the line store's DMA driver (bank 2: SRC_DMA, SRC_MOVE) on its own, through the gate, on raw added-memory banks (no chain):
//  1. ERROR: a descriptor the DMA refuses (byte 11 not 0: place error) gives carry and moves nothing; the next good transfer still works (the status is clear).
//  2. a move of more than 4,096 B takes two goes (counted at the register pair: $27 = $F1, $2F = 1) and equals the model; one of at most 4,096 B takes one.
//  3. overlap, up and down, across the 4,096 B piece boundary, in one bank: equal to the model (the DMA reads the source first).
//  4. an interrupt's disturbance of the select port $27 (R1: the handler reads it and puts it back) at every instruction boundary of SRC_DMA still moves the right bytes; the control
//     that leaves $27 changed does not (so the check can fail).
//  5. the `$4A` question (plan review L7, P6.1 2.5): the register set ($4A, a video chip register) does not route the DMA registers. Read in vendor/hw-core/core/hwregs.js: a register
//     belongs to the part that registered it (`owner[r]`, part bit 4: $F0-$FF); `$4A` belongs to the video part (bit 1, $40-$7F). Shown here by moving with $4A = 0 and = 1.
import { pathToFileURL } from 'node:url';
import { poke, watchOuts, selDisturb, chipPort } from '../../tools/machine.mjs';
import { bankByte, setBankByte } from '../../tools/srcstore.mjs';
import { standalone } from '../lib/standalone.mjs';
import { rig } from '../lib/p61.mjs';

const A = 30, B = 31;   // two raw added-memory banks (no program is held: the manager does not own them in this unit)
export default async function run(ctx) {
  const bad = [], notes = [];
  const R = rig(ctx), { m, S } = R;
  const B2 = ctx.syms('file:out/build/banks/2/bank.sym'), S2 = (n) => { const v = B2.get(n); if (v === undefined) throw new Error(`no bank 2 symbol ${n}`); return v; };
  const STUB = 0xF980, far2 = (entry, regs, o = {}) => {   // a call into a bank 2 routine that is not a far entry: through the gate as the shell's entries
    const far = S('FARCALL'), at = S2(entry);
    poke(m, STUB, [0xCD, far & 255, far >> 8, 2, at & 255, at >> 8, 0xC9]);
    const x = R.k.K.call(STUB, regs, { maxInstr: 60_000_000, ...o });
    return { carry: (x.f & 1) === 1 };
  };
  const want = (tag, got, exp) => { if (got !== exp) bad.push(`${tag}: ${got}, want ${exp}`); };
  const img = (bank, n = 8192) => Array.from({ length: n }, (_, i) => bankByte(m, bank, i));
  const fill = (bank, seed) => { for (let i = 0; i < 8192; i++) setBankByte(m, bank, i, (i * 31 + seed + (i >> 8) * 7) & 255); };
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  // goes: GO commands at the register pair (select $F1, write 1)
  let sel = 0, goes = 0, count = true;
  watchOuts(m, (p, v) => { p &= 255; if (p === 0x27) sel = v; else if (p === 0x2F && sel === 0xF1 && v === 1 && count) goes++; });
  const move = (src, so, dst, to, n, o = {}) => {
    poke(m, S2('SS_DB'), [dst]); goes = 0;
    const r = far2('SRC_MOVE', { a: src, h: (so >> 8) | 0x20, l: so & 255, d: (to >> 8) | 0x20, e: to & 255, b: n >> 8, c: n & 255 });   // window addresses $2000-$3FFF: place 1 address = bank * 8192 + (addr & $1FFF)
    return { carry: r.carry, goes };
  };
  // 1. ERROR
  fill(A, 1); fill(B, 2);
  const a0 = img(A), b0 = img(B), DESC = 0xF9A0;
  poke(m, DESC, [1, 0, 0, 0, 1, 0, 0, 0x10, 0, 0, 0, 1]);   // place 1 -> place 1, length 16, byte 11 = 1: refused (the byte must be 0)
  const bad1 = far2('SRC_DMA', { h: DESC >> 8, l: DESC & 255 });
  want('a refused descriptor gives carry', bad1.carry, true);
  want('and moves nothing: bank A', same(img(A), a0), true); want('and moves nothing: bank B', same(img(B), b0), true);
  const g = move(A, 0, B, 0, 100);
  want('the next good transfer is not refused', g.carry, false);
  want('and moves 100 B', same(img(B).slice(0, 100), a0.slice(0, 100)) && same(img(B).slice(100), b0.slice(100)), true);
  notes.push('ERROR path: carry, nothing moved, the next move works');
  // 2. two goes over 4,096 B
  fill(A, 3); fill(B, 4);
  const a1 = img(A), b1 = img(B);
  let r = move(A, 0, B, 0, 4096); want('4,096 B: carry', r.carry, false); want('4,096 B: goes', r.goes, 1);
  want('4,096 B equal to the model', same(img(B), [...a1.slice(0, 4096), ...b1.slice(4096)]), true);
  fill(B, 4);
  r = move(A, 0, B, 0, 4097); want('4,097 B: goes', r.goes, 2);
  want('4,097 B equal to the model', same(img(B), [...a1.slice(0, 4097), ...b1.slice(4097)]), true);
  fill(B, 4);
  r = move(A, 5, B, 100, 8000); want('8,000 B: goes', r.goes, 2); want('8,000 B: carry', r.carry, false);
  const model = b1.slice(); for (let i = 0; i < 8000; i++) model[100 + i] = a1[5 + i];
  want('8,000 B (offset source and target) equal to the model', same(img(B), model.slice(0, 8192)), true);
  // the range check: a target past the end of the bank is a different bank's bytes (the addresses are 24-bit), the bank number past the added memory is refused whole
  notes.push('goes: 4,096 B 1, 4,097 B 2, 8,000 B 2; equal to the model');
  // 3. overlap across the piece boundary
  for (const [name, so, to, n] of [['up (+37)', 0, 37, 8000], ['down (-37)', 37, 0, 8000], ['up (+4,000)', 0, 4000, 4096], ['down (-4,000)', 4000, 0, 4096], ['up (+1)', 4090, 4091, 20]]) {
    fill(A, 5); const o = img(A), mod = o.slice(); const src = o.slice(so, so + n); for (let i = 0; i < n; i++) mod[to + i] = src[i];
    const x = move(A, so, A, to, n);
    want(`overlap ${name}: carry`, x.carry, false); want(`overlap ${name}: equal to the model`, same(img(A), mod), true);
  }
  notes.push('overlap up and down (+/-37, +/-4,000, +1 at the piece end) equals the model');
  // 4. R1: the interrupt handler's use of $27 at every instruction boundary of SRC_DMA
  const lo = S2('SRC_DMA'), hi = S2('SRC_A24');
  const disturbed = (mode) => {
    fill(A, 6); fill(B, 7); const ia = img(A), ib = img(B);
    poke(m, S2('SS_DB'), [B]);
    let hits = 0;
    far2('SRC_MOVE', { a: A, h: 0x20, l: 0, d: 0x20, e: 0, b: 0x01, c: 0x00 }, { each: (n, pc) => { if (pc >= lo && pc < hi) { selDisturb(m, mode, 0xC1); hits++; } } });
    return { hits, ok: same(img(B), [...ia.slice(0, 256), ...ib.slice(256)]) };
  };
  const rs = disturbed('restore'); want('R1 handler: the 256 B arrive', rs.ok, true); if (rs.hits < 20) bad.push(`R1 handler: only ${rs.hits} boundaries hit`);
  const ls = disturbed('leave'); want('control (the handler leaves $27 changed): the move is wrong, so the check can fail', ls.ok, false);
  notes.push(`an interrupt's $27 round trip at ${rs.hits} instruction boundaries of SRC_DMA: the bytes arrive; the control that leaves $27 changed fails`);
  // 5. $4A
  for (const v of [0, 1]) {
    chipPort(m, 0x4A, v); fill(A, 8); fill(B, 9); const ia = img(A), ib = img(B);
    const x = move(A, 0, B, 0, 300);
    want(`$4A = ${v}: carry`, x.carry, false); want(`$4A = ${v}: the 300 B arrive`, same(img(B), [...ia.slice(0, 300), ...ib.slice(300)]), true);
  }
  chipPort(m, 0x4A, 0);
  notes.push('$4A (video register set) does not route $F0-$FF: moves equal with it 0 and 1; hwregs.js routes by owner[r] (part bit 4)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p61-dma');
