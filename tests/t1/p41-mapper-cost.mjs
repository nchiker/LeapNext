// P4.1 t1:p41-mapper-cost (owner ruling 2026-12-11 item 3 and C): the cost of a mapper per access, T-states and bus remaps per call, so that P4.3 can state its mapper's cost as a number and re-measure its real mapper with this unit.
// Cases: (1) the controls: a plain CALL+RET (27 T) and the gate, near (216 T, 0 remaps) and far (456 T, 2 remaps) [P2.2.md:116: 189 and 419 T are the gate's increments over a plain call]; (2) LN_SCRMAP, the one mapper that exists
// (P3.5, slot 2 or 3; it has NO shadow, so a "hit" and a "miss" are the same code: it is recorded as one case, bank changing and bank repeated); (3) a shadow-checked mapper STUB written into RAM following PLAN 1.6's pattern
// ("each mapper skips the OUT when its shadow already matches"), for slots 2, 3 and 4, hit and miss. The stub is a measuring stand-in, NOT P4.3's mapper: P4.3 measures its real MAP_DATA/MAP_SRC/MAP_CODE here before its build.
// The unit runs with interrupts off (DI): the figures are the routine's own cost, not an in-ISR figure. Records, not limits: it fails only on a control mismatch or when two fresh machines give different readings.
import { pathToFileURL } from 'node:url';
import { runUntil, poke, peek, ticks, remapCounter } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const N = 64, STUB = 0xF600, MAPPER = 0xF640, SHADOW = 0xF6F0, SP0 = 0xFF00;

function measureAll(ctx) {
  const S = (n) => ctx.sym('build-home', n);
  const m = ctx.machine('full', { images: 'build' }), st = m.cpu.state, rc = remapCounter(m);
  if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('the machine did not reach IO_READ_KEY');
  const bin0 = ctx.file('out/build/banks/0/bank.bin'), retAt = ctx.sym('file:out/build/banks/0/bank.sym', 'T4_RET');
  let entry = null;
  for (let k = 0; k < 16 && entry === null; k++) { const o = 0x10 + 3 * k; if (bin0[o] === 0xC3 && (bin0[o + 1] | (bin0[o + 2] << 8)) === retAt) entry = 0x2010 + 3 * k; }
  if (entry === null) throw new Error('no entry-table entry for T4_RET in bank 0');
  const lo = (a) => a & 255, hi = (a) => a >> 8;
  // one call: `stub` bytes at STUB then JR $; run until the JR; -> { t: T-states, remaps }
  const once = (code, regs = {}) => {
    poke(m, STUB, [...code, 0x18, 0xFE]);
    Object.assign(st, { iff1: 0, iff2: 0, ei: 0, halted: 0, prefix: 0, sp: SP0, pc: STUB }, regs);
    const t0 = ticks(m), r0 = rc.n;
    for (let n = 0; st.pc !== STUB + code.length; n++) { m.stepInstruction(); if (n > 5000) throw new Error('the stub did not return'); }
    return { t: (ticks(m) - t0) / 8, remaps: rc.n - r0 };
  };
  const out = {};
  // (1) controls
  poke(m, STUB + 0x20, [0xC9]);
  out.plain = once([0xCD, lo(STUB + 0x20), hi(STUB + 0x20)]);
  const far = S('FARCALL');
  out.gateNear = once([0xCD, lo(far), hi(far), 0xFF, lo(S('CHUNK_REFILL.done')), hi(S('CHUNK_REFILL.done'))]);
  out.gateFar = once([0xCD, lo(far), hi(far), 0, lo(entry), hi(entry)]);
  // (2) LN_SCRMAP (A = $12 / $13 the slot register, E = the bank), through a CALL
  const scr = S('LN_SCRMAP');
  for (const [slot, reg] of [[2, 0x12], [3, 0x13]]) {
    for (const [what, banks] of [['bank changes', [2, 3]], ['bank repeated', [2, 2]]]) {
      let t = 0, rm = 0;
      once([0x3E, reg, 0x1E, 4, 0xCD, lo(scr), hi(scr)]);   // warm: a known bank first
      for (let i = 0; i < N; i++) { const r = once([0xCD, lo(scr), hi(scr)], { a: reg, e: banks[i & 1] }); t += r.t; rm += r.remaps; }
      out[`LN_SCRMAP slot ${slot} ${what}`] = { t: t / N, remaps: rm / N };
    }
    once([0x3E, reg, 0x1E, 0xFF, 0xCD, lo(scr), hi(scr)]);   // stock again
  }
  // (3) the shadow-checked stub: ld a,(SHADOW); cp e; ret z; ld a,e; ld (SHADOW),a; ld a,REG; out ($27),a; ld a,e; out ($2F),a; ret
  const stub = (reg) => [0x3A, lo(SHADOW), hi(SHADOW), 0xBB, 0xC8, 0x7B, 0x32, lo(SHADOW), hi(SHADOW), 0x3E, reg, 0xD3, 0x27, 0x7B, 0xD3, 0x2F, 0xC9];
  for (const [slot, reg] of [[2, 0x12], [3, 0x13], [4, 0x14]]) {
    poke(m, MAPPER, stub(reg));
    for (const [what, banks] of [['miss (bank changes)', [2, 3]], ['hit (shadow matches)', [2, 2]]]) {
      poke(m, SHADOW, [0xFF]);
      once([0xCD, lo(MAPPER), hi(MAPPER)], { e: banks[1] });   // prime: the shadow holds banks[1], so the first measured call is a miss for [2,3] and a hit for [2,2]
      let t = 0, rm = 0;
      for (let i = 0; i < N; i++) { const r = once([0xCD, lo(MAPPER), hi(MAPPER)], { e: banks[i & 1] }); t += r.t; rm += r.remaps; }
      out[`stub slot ${slot} ${what}`] = { t: t / N, remaps: rm / N };
    }
    once([0x3E, reg, 0x1E, 0xFF, 0xCD, lo(scr), hi(scr)]);   // stock again (the stub's own shadow is a test cell)
  }
  return out;
}

export default async function run(ctx) {
  const a = measureAll(ctx), b = measureAll(ctx), bad = [];
  if (JSON.stringify(a) !== JSON.stringify(b)) bad.push('two fresh machines gave different readings');
  const want = { plain: [27, 0], gateNear: [216, 0], gateFar: [456, 2] };
  for (const [k, [t, r]] of Object.entries(want)) if (a[k].t !== t || a[k].remaps !== r) bad.push(`control ${k}: ${a[k].t} T / ${a[k].remaps} remaps, wanted ${t} / ${r}`);
  const f = (x) => `${Number.isInteger(x.t) ? x.t : x.t.toFixed(2)} T/${Number.isInteger(x.remaps) ? x.remaps : x.remaps.toFixed(2)} remaps`;
  const rows = Object.entries(a).map(([k, v]) => `${k}: ${f(v)}`);
  for (const l of rows) ctx.log(l);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `controls ok (plain 27, gate near 216 / 0, gate far 456 / 2); per call, ${N} calls, interrupts off: ${rows.slice(3).join('; ')}` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p41-mapper-cost');
