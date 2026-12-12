// P4.1 t1:p41-mapper-cost (owner ruling 2026-12-11 item 3 and C): the cost of a mapper per access, T-states and bus remaps per call, so that P4.3 can state its mapper's cost as a number and re-measure its real mapper with this unit.
// Cases: (1) the controls: a plain CALL+RET (27 T) and the gate, near (216 T, 0 remaps) and far (456 T, 2 remaps) [P2.2.md:116]; (2) P4.3: the REAL MAP_S2/S3/S4 and MAP_POOL by symbol, hit and miss (LN_SCRMAP and the P4.1 stub are gone: LN_SCRMAP read 53 T / 1 remap, the stub 45 / 99 T, equal to the real MAP_Sn).
// The unit runs with interrupts off (DI): the figures are the routine's own cost, not an in-ISR figure. Records, not limits: it fails only on a control mismatch or when two fresh machines give different readings.
import { pathToFileURL } from 'node:url';
import { runUntil, poke, peek, ticks, remapCounter } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const N = 64, STUB = 0xF600, SP0 = 0xFF00;

function measureAll(ctx) {
  const S = (n) => ctx.sym('build-home', n);
  const m = ctx.machine('full', { images: 'build' }), st = m.cpu.state, rc = remapCounter(m);
  if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('the machine did not reach IO_READ_KEY');
  const bin0 = ctx.file('out/build/banks/0/bank.bin'), retAt = ctx.sym('file:out/build/banks/0/bank.sym', 'T4_RET');
  let entry = null;
  for (let k = 0; k < 16 && entry === null; k++) { const o = 0x10 + 3 * k; if (bin0[o] === 0xC3 && (bin0[o + 1] | (bin0[o + 2] << 8)) === retAt) entry = 0x2010 + 3 * k; }
  if (entry === null) throw new Error('no entry-table entry for T4_RET in bank 0');
  const lo = (a) => a & 255, hi = (a) => a >> 8;   // (the real mappers' cells are named lo / hiC below)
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
  // (2) the REAL mappers by symbol (P4.3): MAP_S2/S3/S4 (E = the bank), hit (shadow matches) and miss (bank changes); MAP_POOL (slots 2 and 3 from WIN_POOL_LO/HI), both shadows matching and both missing, and slot 3 only missing.
  // LN_SCRMAP (no shadow, 53 T / 1 remap, measured here at P4.1) was removed by P4.3, so it is a recorded constant, not a reading.
  const sh = S('WIN_SH'), loC = S('WIN_POOL_LO'), hiC = S('WIN_POOL_HI');
  const stock = () => { for (const [slot, name] of [[2, 'MAP_S2'], [3, 'MAP_S3'], [4, 'MAP_S4']]) once([0xCD, lo(S(name)), hi(S(name))], { e: 0xFF }); };
  for (const [slot, name] of [[2, 'MAP_S2'], [3, 'MAP_S3'], [4, 'MAP_S4']]) {
    const addr = S(name);
    for (const [what, bk] of [['miss (bank changes)', [2, 3]], ['hit (shadow matches)', [2, 2]]]) {
      stock();
      once([0xCD, lo(addr), hi(addr)], { e: bk[1] });   // prime: the shadow holds bk[1], so the first measured call is a miss for [2,3] and a hit for [2,2]
      let t = 0, rm = 0;
      for (let i = 0; i < N; i++) { const r = once([0xCD, lo(addr), hi(addr)], { e: bk[i & 1] }); t += r.t; rm += r.remaps; }
      out[`${name} slot ${slot} ${what}`] = { t: t / N, remaps: rm / N };
    }
    stock();
  }
  const pool = S('MAP_POOL');
  poke(m, loC, [5]); poke(m, hiC, [6]);
  const poolRun = (what, setup) => { let t = 0, rm = 0; for (let i = 0; i < N; i++) { setup(i); const r = once([0xCD, lo(pool), hi(pool)]); t += r.t; rm += r.remaps; } out[`MAP_POOL ${what}`] = { t: t / N, remaps: rm / N }; };
  stock(); once([0xCD, lo(pool), hi(pool)]);   // the windows now show the pool banks (5, 6)
  poolRun('both hit', () => {});
  poolRun('both miss', () => { poke(m, sh, [0xFE, 0xFE]); });
  poolRun('slot 3 only misses', () => { poke(m, sh + 1, [0xFE]); });
  stock();
  poke(m, loC, [0xFF]); poke(m, hiC, [0xFF]); poke(m, sh, [0xFF, 0xFF, 0xFF]);
  return out;
}

export default async function run(ctx) {
  const a = measureAll(ctx), b = measureAll(ctx), bad = [];
  if (JSON.stringify(a) !== JSON.stringify(b)) bad.push('two fresh machines gave different readings');
  const want = { plain: [27, 0], gateNear: [216, 0], gateFar: [456, 2] };
  for (const [k, [t, r]] of Object.entries(want)) if (a[k].t !== t || a[k].remaps !== r) bad.push(`control ${k}: ${a[k].t} T / ${a[k].remaps} remaps, wanted ${t} / ${r}`);
  // P4.3 limits (+0), set from the first by-symbol reading (plan review M1: the note's 134/242/188 were the cost of an inlined 14 B form, not of the 3 B MAP_POOL built; hand count of the built form 148 / 256 / 202):
  const real = { 'MAP_S2 slot 2 hit (shadow matches)': [45, 0], 'MAP_S2 slot 2 miss (bank changes)': [99, 1], 'MAP_S3 slot 3 hit (shadow matches)': [45, 0], 'MAP_S3 slot 3 miss (bank changes)': [99, 1],
    'MAP_S4 slot 4 hit (shadow matches)': [45, 0], 'MAP_S4 slot 4 miss (bank changes)': [99, 1], 'MAP_POOL both hit': [148, 0], 'MAP_POOL both miss': [256, 2], 'MAP_POOL slot 3 only misses': [202, 1] };
  for (const [k, [t, r]] of Object.entries(real)) if (!a[k] || a[k].t !== t || a[k].remaps !== r) bad.push(`${k}: ${a[k] ? `${a[k].t} T / ${a[k].remaps}` : 'missing'}, wanted ${t} / ${r}`);
  const f = (x) => `${Number.isInteger(x.t) ? x.t : x.t.toFixed(2)} T/${Number.isInteger(x.remaps) ? x.remaps : x.remaps.toFixed(2)} remaps`;
  const rows = Object.entries(a).map(([k, v]) => `${k}: ${f(v)}`);
  for (const l of rows) ctx.log(l);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `controls ok (plain 27, gate near 216 / 0, gate far 456 / 2); per call, ${N} calls, interrupts off: ${rows.slice(3).join('; ')}` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p41-mapper-cost');
