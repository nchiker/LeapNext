// P6.1: the shared rig of the source-block units (docs/parts/P6.1.md 7; plan review H1, M2, M6, D16). One machine, the manager's kit, the ROM's own far entries of the line store
// (SRC_E_GET/PUT/INS/DEL/FREE, bank 2) called through a stub as the shell calls them, a model of the program (an array of lines) to compare with, and the chain's invariants.
import { mgrKit, poke, peek, w16, fileKit } from '../../tools/machine.mjs';
import * as ss from '../../tools/srcstore.mjs';

export const CAP = 8184, MERGE_MAX = CAP - 258;

export function rig(ctx, { memory = 'plus-512k' } = {}) {
  const SY = ctx.syms('build-exrom', 'build-home');
  const m = ctx.machine('full', { images: 'build', memory });
  const k = mgrKit(m, SY), S = k.S;
  const STUB = 0xF980, BUF = S('TOKEN_BUF'), IN = S('EDIT_LINE_BUF');
  const far = (bank, entry, regs = {}) => {
    const far = S('FARCALL'), at = S(entry);
    poke(m, STUB, [0xCD, far & 255, far >> 8, bank, at & 255, at >> 8, 0xC9]);
    const r = k.K.call(STUB, regs, { maxInstr: 60_000_000 });
    return { a: r.a, carry: (r.f & 1) === 1, r };
  };
  const text = (t) => { const b = Buffer.from(t, 'latin1'); poke(m, IN, [...b, 0]); return IN; };
  const op = {
    put: (i, t) => far(2, 'SRC_E_PUT', { d: i >> 8, e: i & 255, h: text(t) >> 8, l: text(t) & 255 }).carry,
    ins: (i, t) => far(2, 'SRC_E_INS', { d: i >> 8, e: i & 255, h: text(t) >> 8, l: text(t) & 255 }).carry,
    del: (i) => far(2, 'SRC_E_DEL', { d: i >> 8, e: i & 255 }).carry,
    free: () => far(2, 'SRC_E_FREE'),
    get: (i) => { const r = far(2, 'SRC_E_GET', { d: i >> 8, e: i & 255, h: BUF >> 8, l: BUF & 255 }); const b = peek(m, BUF, 256); const n = b.indexOf(0); return { carry: r.carry, text: Buffer.from(b.subarray(0, n)).toString('latin1'), len: r.a }; },
  };
  const cell = (n) => peek(m, S(n))[0];
  const free = () => cell('MGR_FREE_CNT'), floor = () => cell('MGR_FLOOR'), nblk = () => cell('SRC_NBLK');
  // data (and, below the floor, statement) claims take banks away until `n` are free (the count cell): the chain's own claims then run against what is left
  let held = false;
  const takeTo = (n) => {
    const cnt = () => cell('MGR_FREE_CNT'), fl = () => cell('MGR_FLOOR');
    if (cnt() > Math.max(n, fl())) { const r = k.data(cnt() - Math.max(n, fl())); if (r.carry) throw new Error('takeTo: data claim refused'); }
    if (cnt() > n) { const r = k.stmt(cnt() - n); if (r.carry) throw new Error('takeTo: statement claim refused'); held = true; }
  };
  const giveBack = () => { k.release(S('MGR_H_STMT')); k.release(S('MGR_H_DATA')); held = false; };
  // the chain's invariants, as strings of faults
  const check = (model, { pair = true } = {}) => {
    const bad = [], c = ss.chain(m, S), lines = ss.readLines(m, S);
    if (lines.length !== model.length || lines.some((l, i) => l !== model[i])) { const i = lines.findIndex((l, j) => l !== model[j]); bad.push(`the text differs from the model (${lines.length} lines, model ${model.length}, first difference at ${i})`); }
    if (c.lines !== model.length) bad.push(`SRC_LINES ${c.lines}, model ${model.length}`);
    if (c.banks.length !== c.n) bad.push(`SRC_NBLK ${c.n}, the walk finds ${c.banks.length}`);
    if (model.length === 0 && c.n > 1) bad.push(`an empty program holds ${c.n} blocks`);
    let sum = 0;
    c.headers.forEach((h, i) => {
            if (h.prev !== (i ? c.headers[i - 1].bank : 0xFF)) bad.push(`block ${i}: SB_PREV ${h.prev}`);
      if (h.next !== (i < c.headers.length - 1 ? c.headers[i + 1].bank : 0xFF)) bad.push(`block ${i}: SB_NEXT ${h.next}`);
      if (h.used > CAP) bad.push(`block ${i}: used ${h.used}`);
      const { p, cnt } = ss.scan(m, h);
      if (cnt !== h.lines || p !== 8 + h.used) bad.push(`block ${i}: its records add to ${p - 8} B in ${cnt}, the header says ${h.used} B in ${h.lines}`);
      if (h.lines === 0 && c.n > 1) bad.push(`block ${i}: empty but kept`);
      if (pair && i && c.headers[i - 1].used + h.used <= MERGE_MAX) bad.push(`blocks ${i - 1},${i}: ${c.headers[i - 1].used} + ${h.used} B <= ${MERGE_MAX} (H1 invariant)`);
      const sig = ss.SRC_SIG | ((h.bank ^ ss.SRC_SIG_XOR) << 8);   // P6.6 2.1: bytes 6-7 are the block's signature (they were reserved, zero)
      if (h.reserved !== sig) bad.push(`block ${i}: signature ${h.reserved.toString(16)}, want ${sig.toString(16)}`);
      sum += h.used;
    });
    if (c.n && c.headers[0].prev !== 0xFF) bad.push('head has a previous block');
    if (c.n && (cell('SRC_HEAD') !== c.banks[0] || cell('SRC_TAIL') !== c.banks[c.banks.length - 1])) bad.push('SRC_HEAD or SRC_TAIL wrong');
    if (c.n && floor() !== 5 && !held) bad.push(`floor ${floor()} with blocks held (want 5)`);
    for (const w of k.rebuild()) bad.push(`rebuild: ${w}`);
    return { bad, bytes: sum, n: c.n };
  };
  return { SY, S, m, k, far, op, free, floor, nblk, check, takeTo, giveBack, cell, w16: (a) => w16(m, a), fk: () => fileKit(m, SY) };
}

// a seeded generator
export function lcg(seed) { let s = seed; return (n) => { s = (s * 1103515245 + 12345) & 0x7FFFFFFF; return (s >> 8) % n; }; }
export const lineOf = (n, ch = 'a') => 'REM ' + String.fromCharCode(97 + (ch % 26)).repeat(Math.max(0, n - 4));

// P6.1: a program that takes every block the manager will give (56 on the 512K machine, free count 4) with the first block exactly full (8,184 B), so that
// any edit of line 1 that makes it longer needs a split and is refused: PROGRAM FULL. (Replaces the pool tests' "110 + 70 x 127 leave 3 B".)
export function fullProgram() {   // line 1 is 50 characters (one row on the screen, with five typed more); 53 + 133 + 31 x 258 = 8,184 B in the first block
  return ['f'.repeat(50), 'e'.repeat(130), ...Array.from({ length: 31 + 55 * 31 }, () => 'g'.repeat(255)), 'h'.repeat(183)];   // the last line fills the last block exactly: an append needs a new block too
}
