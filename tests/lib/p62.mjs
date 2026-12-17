// P6.2 stage A: shared helpers of the compile-space units (docs/parts/P6.2.md "Answers to the plan review").
import { peek, w16 } from '../../tools/machine.mjs';

// n plain labels l0000:.. followed by the body
export const labels = (n, prefix = 'l') => Array.from({ length: n }, (_, i) => `${prefix}${String(i).padStart(4, '0')}:`);
// the compile space as the cells show it
export function cs(m, S) {
  const b = (n, i = 0) => peek(m, S(n) + i)[0];
  return { nrec: w16(m, S('SYM_NREC')), endLo: w16(m, S('SYM_END_V')), endL: b('SYM_END_V', 2), hash: b('SYM_HASHON'), hashN: w16(m, S('HASH_N')), csp: b('MGR_CSP_N'), base: b('MGR_CSP_BASE'), free: b('MGR_FREE_CNT'), sh2: b('WIN_SH'), poolLo: b('WIN_POOL_LO') };
}

// A data claim of n banks made by the cells (what MGR_CLAIM_DATA does: the lowest free banks, appended at the data end of the map), for a unit that then TYPES keys: a kit call borrows the CPU and cannot be followed by typing.
import { poke } from '../../tools/machine.mjs';
export function claimData(m, S, n) {
  const b = (nm, i = 0) => peek(m, S(nm) + i)[0];
  const dn = b('MGR_DATA_N'), base = b('MGR_DATA_BASE');
  let taken = 0;
  for (let bank = 0; bank < S('MGR_MAX_BANKS') && taken < n; bank++) {
    const at = S('MGR_BITMAP') + (bank >> 3), mask = 1 << (bank & 7);
    if (!(peek(m, at)[0] & mask)) continue;
    poke(m, at, [peek(m, at)[0] & ~mask]);
    poke(m, S('RAM_MAP') + base + dn + taken, [bank]);
    taken++;
  }
  poke(m, S('MGR_FREE_CNT'), [b('MGR_FREE_CNT') - taken]);
  poke(m, S('MGR_DATA_N'), [dn + taken]);
  return taken;
}

// ---- T1 rig: the compiler's table routines called by their addresses in bank 3 through the gate, as the shell's far calls do. ----
import { mgrKit, bankBytes } from '../../tools/machine.mjs';
export const KIND = { num: 0, str: 1, arr: 2, sarr: 3, lab: 4 };
export function rig3(ctx, { memory } = {}) {
  const SY = ctx.syms('build-exrom', 'build-home'), m = ctx.machine('full', { images: 'build', ...(memory ? { memory } : {}) }), k = mgrKit(m, SY), { S, K } = k;
  const B3 = (n) => ctx.sym('build-bank3', n), STUB = 0xF980, NAME = 0xF9E0;
  const call3 = (n, regs = {}, o = {}) => {
    const far = S('FARCALL'), at = typeof n === 'number' ? n : B3(n);
    poke(m, STUB, [0xCD, far & 255, far >> 8, 3, at & 255, at >> 8, 0xC9]);
    const r = K.call(STUB, regs, { maxInstr: 400_000_000, ...o });
    return { ...r, carry: (r.f & 1) === 1, hl: r.h * 256 + r.l };
  };
  const b = (n, i = 0) => peek(m, S(n) + i)[0];
  const reset = (regs = {}) => call3('SYM_RESET_RELEASE', regs);
  const put = (name) => { poke(m, NAME, [...Buffer.from(name, 'latin1'), 0]); return NAME; };
  // the compiler's exit stub (CS_LEAVE) puts the pool back in slot 2 after the table routines, as COMPILE_PROGRAM_X does; the rig does the same after each call
  const leave = () => { const r = call3('CS_LEAVE'); return r; };
  const find = (name, kind) => { const r = call3('SYM_FIND', { h: put(name) >> 8, l: put(name) & 255, b: name.length, c: kind }); leave(); return { found: !r.carry, idx: r.a, r }; };
  // find-or-add: -> { idx, added, err } (err = the code SYM_ADD returned with carry)
  const add = (name, kind, extra = 0) => {
    const f = find(name, kind);
    if (f.found) return { idx: f.idx, added: false };
    const r = call3('SYM_ADD', { a: f.idx, b: name.length, c: kind, e: extra }); leave();
    return r.carry ? { err: r.a, added: false } : { idx: r.a, added: true, extra: r.hl };
  };
  const map = (l) => peek(m, S('RAM_MAP') + l)[0];
  // the log walked from its start through the banks, from the banks' bytes: [{ L, at, len, kind, name, index, next, extra }] and where it ended
  const walk = () => walkLog(m, S);
  return { m, S, K, k, SY, B3, call3, b, put, find, add, map, walk, reset, NAME, STUB };
}

export function walkLog(m, S) {
  const b = (n, i = 0) => peek(m, S(n) + i)[0], map = (l) => peek(m, S('RAM_MAP') + l)[0];
  {
    const nrec = w16(m, S('SYM_NREC')), endAt = w16(m, S('SYM_END_V')), endL = b('SYM_END_V', 2), recs = [], why = [];
    let L = 255, at = 0x4180, bank = bankBytes(m, map(L));
    for (let guard = 0; guard < 100000; guard++) {
      const len = bank[at - 0x4000];
      if (len === 0) {
        if (L === endL) { if (at !== endAt) why.push(`the terminator is at ${at.toString(16)}, SYM_END_V ${endAt.toString(16)}`); break; }
        L--; at = 0x4000; if (map(L) === 0xFF) { why.push(`bank L=${L} is not mapped`); break; } bank = bankBytes(m, map(L)); continue;
      }
      if (at + len + 1 > 0x6000) why.push(`the record at L=${L} ${at.toString(16)} (${len} B) crosses the bank edge`);
      const o = at - 0x4000, nl = bank[o + 2];
      recs.push({ L, at, len, kind: bank[o + 1], index: bank[o + 3], idxHi: bank[o + 4], next: [bank[o + 5], bank[o + 6], bank[o + 7]], name: Buffer.from(bank.subarray(o + 8, o + 8 + nl)).toString('latin1'), extra: Array.from(bank.subarray(o + 8 + nl, o + len)) });   // P6.2b: the index is 2 B [lo][hi], the name starts at +8
      at += len;
    }
    if (recs.length !== nrec) why.push(`${recs.length} records walked, SYM_NREC ${nrec}`);
    return { recs, why, endAt, endL };
  }
}
