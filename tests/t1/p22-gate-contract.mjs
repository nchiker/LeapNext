// P2.2 T1 t1:p22-gate-contract: the register and flag contract of the far-call gate (P2.2 note, "Register and flag contract").
// For 40 fixed pseudo-random register sets plus all 256 F values, each with IFF1 = IFF2 = 1 and with 0, on three routes (far; far then near; near from HOME, code review H1): `CALL FARCALL / DB 0 / DW <entry of T4_MIX>` equals
// the same routine called plainly from RAM (A F BC DE HL, the alternate set, IX, IY, SP, IFF1 and IFF2), $32 is stock again, GATE_SHOWN is $FF, GATE_JP is $C3.
import { pathToFileURL } from 'node:url';
import { runUntil, poke, peek, w16, ticks, pressKeys, doorCounts } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

// ---- the gate kit (the same text is in each p22 unit: a unit may import nothing but the named harness modules) ----
// A case is a stub in stock RAM at $F600 (CALL FARCALL / DB bank / DW target, then JR $) run with SP = $FF00 on a machine that has booted to IO_READ_KEY.
// Cases start just after a serviced frame interrupt (align), so the ~3,000 T of a case never meet a second, machine-made interrupt. An interrupt is
// injected with m.cpu.irq() at an instruction boundary (it takes the interrupt only with IFF1 set), so no cpuBus wrapper is needed (P0.3 TBD closed).
// Addresses of the T4_* routines come from the bank's own .sym through ctx.sym and the entry table (nothing is hard-coded).
function kit(ctx) {
  const S = (n) => ctx.sym('build-home', n);
  const BANKSYM = (b, n) => ctx.sym(`file:out/build/banks/${b}/bank.sym`, n);
  const m = ctx.machine('full', { images: 'build' }), st = m.cpu.state;
  const GS = S('GATE_START'), GE = S('GATE_END'), GJ = S('GATE_JP'), SHOWN = S('GATE_SHOWN'), FARB = S('FARCALL_FAR'), FARCALL = S('FARCALL'), FRAMES = S('FRAMES'), GERR = S('GATE_ERR');
  const STUB = 0xF600, MARK = 0xF610, SP0 = 0xFF00, END = STUB + 6, LOG = 0xF800;
  const bins = [ctx.file('out/build/banks/0/bank.bin'), ctx.file('out/build/banks/1/bank.bin')];
  // the entry-table address ($2010 + 3k) whose `C3 lo hi` jumps to the label `name` of bank `b`
  const entry = (b, name) => {
    const want = BANKSYM(b, name);
    for (let k = 0; k < 16; k++) { const o = 0x10 + 3 * k; if (bins[b][o] === 0xC3 && (bins[b][o + 1] | (bins[b][o + 2] << 8)) === want) return 0x2010 + 3 * k; }
    throw new Error(`no entry-table entry for ${name} in bank ${b}`);
  };
  if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('the machine did not reach IO_READ_KEY');
  poke(m, MARK, [0x18, 0xFE]);
  const cmd = () => doorCounts(m).command;     // the bank the hardware shows over slot 1 (null = stock)
  const regs = () => ({ a: st.a, f: st.f, b: st.b, c: st.c, d: st.d, e: st.e, h: st.h, l: st.l, af_: st.af_, bc_: st.bc_, de_: st.de_, hl_: st.hl_, ix: st.ix, iy: st.iy, sp: st.sp, iff1: st.iff1, iff2: st.iff2 });
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const hex = (a) => Buffer.from(a).toString('hex');
  const inGate = (pc) => (pc >= GS && pc < GE) || pc === GJ;
  function align() {            // after a frame interrupt has been serviced: more than 50,000 T to the next
    Object.assign(st, { iff1: 1, iff2: 1, ei: 0, halted: 0, prefix: 0, sp: SP0, pc: MARK });
    const f0 = w16(m, FRAMES); let n = 0;
    while (w16(m, FRAMES) === f0) { m.stepInstruction(); if (++n > 400000) throw new Error('no frame interrupt'); }
    while (!(st.pc === MARK || st.pc === S('IO_READ_KEY'))) { m.stepInstruction(); if (++n > 800000) throw new Error('the frame interrupt did not end'); }
  }
  function setup(bank, addr, init, vmrunsp) {
    poke(m, STUB, [0xCD, FARCALL & 255, FARCALL >> 8, bank, addr & 255, addr >> 8, 0x18, 0xFE]);
    Object.assign(st, { iff1: 1, iff2: 1, ei: 0, halted: 0, prefix: 0, sp: SP0, pc: STUB }, init);
    if (vmrunsp !== undefined) { poke(m, S('VM_RUN_SP'), [vmrunsp & 255, vmrunsp >> 8]); poke(m, vmrunsp, [END & 255, END >> 8]); }
  }
  // G1 (finding 5): the PCs of one ISR run, from an accepted interrupt (PC $0038) to its RETI, must hold no gate instruction.
  const gateInIsr = (traces) => traces.reduce((n, t) => n + t.filter(inGate).length, 0);
  const g1Control = () => gateInIsr([[0x38, 0x3A, GS + 3, 0x40]]) === 1 && gateInIsr([[0x38, 0x3A, 0x40]]) === 0;
  // Run to END. opts.injectAt = k: an interrupt before the k-th gate instruction. Returns the instruction counts, the gate PCs, the $32 changes,
  // the instructions fetched at FARCALL_FAR, and the ISR traces.
  function run(opts = {}) {
    let n = 0, k = 0, injected = false, bad = null, farFetch = 0, changes = 0, isrSp = null, cur = null;
    const pcs = [], isr = [];
    let prev = cmd();
    const t0 = ticks(m);
    while (st.pc !== END) {
      const pc = st.pc;
      if (isrSp === null && pc === 0x38) { isrSp = st.sp; cur = []; }
      if (isrSp !== null) cur.push(pc);
      if (inGate(pc) && isrSp === null) {
        if (opts.injectAt === k && !injected) { injected = true; if (!m.cpu.irq()) throw new Error('the interrupt was refused at $' + pc.toString(16)); continue; }
        pcs.push(pc); k++;
      }
      if (pc === FARB) farFetch++;
      const spB = st.sp, shownB = peek(m, SHOWN, 1)[0];
      m.stepInstruction(); n++;
      const c = cmd();
      if (c !== prev) {
        changes++; if (!inGate(pc) && !opts.allowCmdOutside) bad = `$32 changed by the instruction at $${pc.toString(16)} (outside the gate)`;
        // code review L1, R4: the shadow already holds the new value BEFORE the OUT that changes the hardware (so an ISR between them sees the new one)
        if (inGate(pc) && shownB !== (c === null ? 0xFF : c)) bad ??= `R4: GATE_SHOWN was ${shownB} before the OUT at $${pc.toString(16)} that made the hardware ${c === null ? 'stock' : c}`;
        // code review L1, R6: in GATE_ERR, SP is already VM_RUN_SP (step 1) when the bank is reset (step 2)
        if (opts.errSp !== undefined && pc >= GERR && pc < GE && spB !== opts.errSp) bad ??= `R6: SP was $${spB.toString(16)} at the bank reset $${pc.toString(16)}, not VM_RUN_SP $${opts.errSp.toString(16)}`;
        prev = c;
      }
      if (isrSp !== null && st.sp > isrSp) { isr.push(cur); isrSp = null; cur = null; }
      if (n > 200000) throw new Error('budget at pc $' + st.pc.toString(16) + ' sp $' + st.sp.toString(16));
    }
    return { n, pcs, ticks: (ticks(m) - t0) / 8, bad, farFetch, changes, isr };
  }
  const rnd = (() => { let s = 12345; return () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296; })();
  const sets = [];
  for (let i = 0; i < 40; i++) sets.push({ a: rnd() * 256 | 0, f: rnd() * 256 | 0, b: rnd() * 256 | 0, c: rnd() * 256 | 0, d: rnd() * 256 | 0, e: rnd() * 256 | 0, h: rnd() * 256 | 0, l: rnd() * 256 | 0, af_: rnd() * 65536 | 0, bc_: rnd() * 65536 | 0, de_: rnd() * 65536 | 0, hl_: rnd() * 65536 | 0, ix: rnd() * 65536 | 0, iy: rnd() * 65536 | 0 });
  return { S, m, st, GS, GE, GJ, SHOWN, FARB, STUB, SP0, END, LOG, entry, cmd, regs, eq, hex, inGate, align, setup, run, gateInIsr, g1Control, sets, BANKSYM, bins, rd: (a, n = 1) => peek(m, a, n), wr: (a, b) => poke(m, a, b) };
}

export default async function run(ctx) {
  const K = kit(ctx), { st } = K;
  // code review L4: the `kit` block is copied in four units (a unit may import only the harness modules); the copies must stay identical
  const kitOf = (f) => { const t = Buffer.from(ctx.file(f)).toString(), i = t.indexOf('function kit(ctx) {'), j = t.indexOf('\n}\n', i); if (i < 0 || j < 0) throw new Error(`no kit block in ${f}`); return t.slice(i, j); };
  const kit0 = kitOf('tests/t1/p22-gate-contract.mjs');
  const odd = ['tests/t1/p22-gate-paths.mjs', 'tests/t4/p22-gate-irq.mjs', 'tests/t4/p22-gate-exit.mjs'].filter((f) => kitOf(f) !== kit0);
  if (odd.length) return { pass: false, detail: `the kit block differs from p22-gate-contract's in ${odd.join(', ')}` };
  const o = K.BANKSYM(0, 'T4_MIX') - 0x2000, mix = [...K.bins[0].slice(o, o + 5)];
  if (mix.join() !== [0x2F, 0xEB, 0x03, 0x37, 0xC9].join()) throw new Error('T4_MIX is not cpl; ex de,hl; inc bc; scf; ret: ' + mix.join());
  const target = K.entry(0, 'T4_MIX'), bad = [];
  // Code review H1: the near (fast) path is checked too, by two more routes to the same reference:
  //   far-near: far call to bank 0's T4_NEAR, which near-calls T4_MIX (bank 0 already shown): the reference is the same plain T4_MIX call.
  //   home-near: CALL FARCALL / DB $FF / DW CHUNK_REFILL.done from HOME (bank $FF already shown, a bare RET): every register must come back as it went in.
  const routes = [
    { id: 'far', bank: 0, to: target, plain: mix, near: 0 },
    { id: 'far-near', bank: 0, to: K.entry(0, 'T4_NEAR'), plain: mix, near: 1 },
    { id: 'home-near', bank: 0xFF, to: K.S('CHUNK_REFILL.done'), plain: [0xC9], near: 1 },
  ];
  let n = 0;
  const all = [...K.sets, ...Array.from({ length: 256 }, (_, i) => ({ ...K.sets[0], f: i }))];
  for (const rt of routes) for (const iff of [0, 1]) for (const init of all) {
    n++;
    if (iff) K.align();
    K.wr(0xF700, rt.plain); K.wr(K.STUB, [0xCD, 0x00, 0xF7, 0x18, 0xFE]);
    Object.assign(st, { iff1: iff, iff2: iff, ei: 0, halted: 0, prefix: 0, sp: K.SP0, pc: K.STUB }, init);
    while (st.pc !== K.STUB + 3) K.m.stepInstruction();
    const want = K.regs();
    if (iff) K.align();
    K.setup(rt.bank, rt.to, { ...init, iff1: iff, iff2: iff });
    const r = K.run();
    const got = K.regs(), id = `${rt.id} iff ${iff} set ${n}`;
    if (!K.eq(got, want)) bad.push(`${id}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
    else if (K.rd(K.SHOWN)[0] !== 0xFF || K.cmd() !== null || K.rd(K.GJ)[0] !== 0xC3) bad.push(`${id}: GATE_SHOWN ${K.rd(K.SHOWN)[0]}, $32 ${K.cmd()}, GATE_JP ${K.rd(K.GJ)[0]}`);
    else if (got.iff1 !== iff || got.iff2 !== iff) bad.push(`${id}: IFF changed`);
    else if (r.bad) bad.push(`${id}: ${r.bad}`);
    else if (rt.id === 'home-near' && (r.farFetch !== 0 || r.changes !== 0)) bad.push(`${id}: the near route switched banks (${r.farFetch} fetches at FARCALL_FAR, ${r.changes} $32 changes)`);
    else if (rt.id === 'far-near' && (r.farFetch !== 1 || r.changes !== 2)) bad.push(`${id}: ${r.farFetch} fetches at FARCALL_FAR and ${r.changes} $32 changes, wanted 1 and 2 (the inner call must be near)`);
    if (bad.length > 2) break;
  }
  ctx.log(`${n} cases = 3 routes (far, far-then-near, near from HOME) x 296 register sets (40 random + 256 F values) x IFF 0/1`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 2).join('; ') : `${n} cases: far, far-then-near and near-from-HOME registers, SP and IFF equal to a plain call; $32 stock; GATE_SHOWN $FF; GATE_JP $C3; R4 order` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p22-gate-contract');
