// P5.5 (docs/parts/P5.5.md 8, 9): what the number-function units share: a kit that calls bank 1's entry (B1_E_NUM) the way BUILTIN_FN_NUM does, the
// model (tools/p55-model.mjs, bit-exact), and the sample sets of the accuracy units (a seed that differs from the dense sweep's and the fit's).
import { runUntil, poke, peek, ticks, remapCounter } from '../../tools/machine.mjs';
import * as M from '../../tools/p55-model.mjs';
export { M };

export const intForm = (n) => [0, n < 0 ? 255 : 0, n & 255, (n >> 8) & 255, 0];             // the small-integer form a typed INT argument arrives in
export const bytesOf = (v) => M.pack(M.fromDouble(v));
export const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export const fromHex = (h) => Array.from({ length: 5 }, (_, i) => parseInt(h.slice(2 * i, 2 * i + 2), 16));
export const mulberry = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// The kit: the machine at its key wait, a stub at $F700 (LD A,idx / CALL FARCALL / DB 1 / DW B1_E_NUM / JR $), the argument written to CALC_STACK[0] with CALC_SP = 1.
export function bankKit(ctx) {
  const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), st = m.cpu.state;
  if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('no IO_READ_KEY');
  const CSP = S('CALC_SP'), CST = S('CALC_STACK'), FC = S('FARCALL'), EN = S('B1_E_NUM'), STUB = 0xF700, rc = remapCounter(m);
  const call = (idx, arg, { peak = false } = {}) => {
    poke(m, CSP, [1]); poke(m, CST, arg);
    poke(m, STUB, [0x3E, idx, 0xCD, FC & 255, FC >> 8, 1, EN & 255, EN >> 8, 0x18, 0xFE]);
    st.sp = 0xFF00; st.pc = STUB; st.halted = 0;
    const t0 = ticks(m), r0 = rc.n;
    let hi = 1;
    if (peak) {                                             // step by hand to see the deepest calculator stack
      for (let i = 0; i < 4_000_000; i++) { m.stepInstruction(); hi = Math.max(hi, peek(m, CSP)[0]); if (st.pc === STUB + 8) break; }
    } else if (runUntil(m, [STUB + 8], { maxInstr: 20_000_000 }).status !== 'HIT') return { hang: true };
    if (st.pc !== STUB + 8) return { hang: true };
    return { out: Array.from(peek(m, CST, 5)), sp: peek(m, CSP)[0], T: (ticks(m) - t0) / 8, remaps: rc.n - r0, peak: hi };
  };
  return { m, S, call, st };
}

// ---- the sample sets (a unit's own seed; the fit has no seed, the dense sweep uses its own)
export function samples(idx, seed, n) {
  const r = mulberry(seed), u = (a, b) => a + (b - a) * (r() + r() / 4294967296), lu = (a, b) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * r());
  const sg = (v) => (r() < 0.5 ? -v : v), out = [];
  const add = (v) => out.push(bytesOf(v));
  for (let i = 0; i < n; i++) {
    if (idx === 34) { add(u(-88.7, 88.0)); add(u(-1, 1)); add(sg(lu(1e-12, 1e-2))); add(u(-30, 30)); }
    if (idx === 35) { add(lu(1e-38, 1.7e38)); add(u(0.7071, 1.4143)); add(1 + sg(lu(1e-9, 1e-1))); add(u(0.5, 4)); }
    if (idx === 36) { add(u(-1, 1)); add(sg(1 - lu(1e-9, 0.3))); add(sg(lu(1e-30, 1e-3))); add(u(0.4, 0.8)); }
    if (idx === 37) { add(u(-1, 1)); add(1 - lu(1e-9, 0.3)); add(-1 + lu(1e-9, 0.3)); add(sg(lu(1e-30, 1e-3))); }
    if (idx === 38) { add(sg(lu(1e-38, 1.7e38))); add(u(-2, 2)); add(sg(u(0.3, 0.6))); add(sg(lu(1e-30, 1e-4))); }
  }
  return out;
}
const L2 = Math.LN2;
// branch points: the model's switches (EXP: k changes at (k + 1/2) ln 2; LN: the 0.707 split; ATN: the reduction edge; ASN: the tiny and the ACS switch), +/- a few ulps
export const BRANCH = {
  34: [0.5 * L2, -0.5 * L2, 1.5 * L2, 10.5 * L2, -63.5 * L2, 126.5 * L2, 87.5 * L2],
  35: [0.70703125, 1.4140625, 1, 2, 0.5, 4, 1 + 2 ** -10],
  36: [0.609375, 0.5, 2 ** -18, 0.75, 0.25, 0.7071067811865476],
  37: [0.609375, 0.5, -0.5, 0.25, 2 ** -18],
  38: [0.4140625, 1 / 0.4140625, 2, 0.5, 2.414213562373095, 0.25],
};
export function branchSamples(idx) {
  const out = [];
  for (const b of BRANCH[idx]) for (const j of [-3, -2, -1, 0, 1, 2, 3, 100, -100]) { const t = M.fromDouble(b); out.push(M.pack(M.fromDouble(M.toDouble(t) + j * 2 ** (t[1] - 128 - 32)))); }
  return out;
}
// the edges, in the float form and (for whole numbers) the INT form: [argument bytes, label]
export const EDGES = {
  34: [[0, '0'], [1, '1'], [-1, '-1'], [88.0, '88'], [-88.7, '-88.7'], [10, '10'], [-128, '-128 INT'], [127, '127 INT'], [-127, '-127 INT'], [0.5, '.5'], [1e-30, '1e-30'], [-1e-30, '-1e-30'], [2.5, '2.5'], [-100.5, '-100.5']],
  35: [[1, '1'], [2, '2'], [10, '10'], [32767, '32767'], [0.5, '.5'], [1e-38, '1e-38'], [1.7e38, '1.7e38'], [2.718281828459045, 'e'], [3, '3']],
  36: [[0, '0'], [1, '1'], [-1, '-1'], [0.5, '.5'], [-0.5, '-.5'], [0.6, '.6'], [1e-30, '1e-30'], [3e-39, '3e-39'], [-3e-39, '-3e-39'], [0.999999, '.999999']],
  37: [[0, '0'], [1, '1'], [-1, '-1'], [0.5, '.5'], [-0.5, '-.5'], [1e-30, '1e-30'], [0.999999, '.999999'], [-0.999999, '-.999999']],
  38: [[0, '0'], [1, '1'], [-1, '-1'], [1e38, '1e38'], [-1e38, '-1e38'], [0.5, '.5'], [2, '2'], [1e-30, '1e-30'], [3e-39, '3e-39'], [32767, '32767'], [-32768, '-32768']],
};
export const INT_ARGS = { 34: [-128, -1, 0, 1, 2, 10, 88, 127], 35: [1, 2, 3, 32767], 36: [-1, 0, 1], 37: [-1, 0, 1], 38: [-32768, -1, 0, 1, 2, 32767] };

// ---- the accuracy unit of one function (docs/parts/P5.5.md 8): the Z80 equals the model in all five bytes on every input, and the model's error is within 1e-9
export async function accuracyUnit(ctx, idx) {
  const K = bankKit(ctx), name = M.NAMES[idx], pins = JSON.parse(Buffer.from(ctx.file('tests/lib/p55-worst.json')).toString('utf8'));
  const inputs = [];
  for (const [v, label] of EDGES[idx]) inputs.push([bytesOf(v), label]);
  for (const v of INT_ARGS[idx]) inputs.push([intForm(v), `INT ${v}`]);
  for (const b of branchSamples(idx)) inputs.push([b, 'branch']);
  for (const p of pins.pins[name].top) inputs.push([fromHex(p.x), 'pinned worst']);
  for (const p of pins.pins[name].found || []) inputs.push([fromHex(p.x), 'pinned worst (code review)']);
  for (const b of samples(idx, 20261215 + idx, 120)) inputs.push([b, 'random']);
  const bad = [];
  let worst = 0, worstAt = '', ran = 0, errs = 0, zeros = 0;
  for (const [arg, label] of inputs) {
    const want = M.run(idx, arg);
    if (want.err !== undefined) { errs++; continue; }                        // the error cases are t2:p55-errors, through the VM
    const r = K.call(idx, arg); ran++;
    if (r.hang) { bad.push(`${label} ${hex(arg)}: did not return`); continue; }
    if (hex(r.out) !== hex(want.out)) { bad.push(`${label} ${hex(arg)}: Z80 ${hex(r.out)}, model ${hex(want.out)}`); continue; }
    if (r.sp !== 1) bad.push(`${label} ${hex(arg)}: CALC_SP ${r.sp}`);
    const xt = M.unpack(arg), got = M.unpack(r.out), v = M.toDouble(got);
    if (got[1] === 0 && (r.out.some((b) => b !== 0))) bad.push(`${label} ${hex(arg)}: zero result is not five zero bytes: ${hex(r.out)}`);
    if (got[1] === 0) {
      zeros++;
      if (idx === 34 && M.REF[34](M.toDouble(xt)) > 2 ** -128 * 1.000001) bad.push(`${label} ${hex(arg)}: underflow too early`);
      if (idx !== 34 && M.REF[idx](M.toDouble(xt)) !== 0) bad.push(`${label} ${hex(arg)}: zero result where the host gives ${M.REF[idx](M.toDouble(xt))}`);   // only the roots (LN 1, ASN 0, ACS 1, ATN 0) are zero
      continue;
    }
    const e = M.relErr(idx, xt, got);
    if (e > worst) { worst = e; worstAt = `${M.toDouble(xt)} (${label})`; }
    if (e > 1e-9) bad.push(`${label} ${hex(arg)} x=${M.toDouble(xt)}: relative error ${e.toExponential(3)}`);
    void v;
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ${bad.slice(0, 3).join('; ')}` : `${name}: ${ran} inputs (${errs} error cases left to p55-errors, ${zeros} zero results), the Z80 equals the model in all 5 bytes, worst relative error ${worst.toExponential(2)} at ${worstAt}` };
}
