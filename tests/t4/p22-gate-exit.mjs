// P2.2 T4 t4:p22-gate-exit: every exit of the gate that is not a plain return (P2.2 note "Every exit path" E3, E4, E8, E11, G8). Cases err-d1-b0, err-d1-b1, err-d8,
// err-near (E3 from a near-called routine), err-home (E11, the permitted form: an error raised inside a $FF callee), break-b0, break-b1 (real held keys).
// Each ends at the planted return with VM_ERROR_CODE 90 (err-*), 64 (err-home) or 66 (break-*), VM_HALTED 1, SP = VM_RUN_SP + 2, GATE_SHOWN and the hardware
// $FF, IFF1 = IFF2 = 1 (G8 on the ret exit; on the error exit Leap's own `ei` at $0EC8 makes it 1, case err-d1-b0-di starts with 0). The error cases are also swept with an interrupt at every gate boundary. VM_RUN_SP is set by the unit.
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
  const K = kit(ctx), bad = [], notes = [];
  const VER = K.S('VM_ERROR_CODE'), VH = K.S('VM_HALTED');
  if (!K.g1Control()) bad.push('G1 control failed');
  const snap = () => ({ sp: K.st.sp, shown: K.rd(K.SHOWN)[0], cmd: K.cmd(), err: K.rd(VER)[0], halted: K.rd(VH)[0], iff1: K.st.iff1, iff2: K.st.iff2 });
  const arm = (mk) => { K.align(); K.wr(VER, [0]); K.wr(VH, [0]); mk(); };
  const R9 = { a: 9, f: 0x45, h: 0xF8, l: 0 }, nest = (b, c) => () => { K.wr(K.LOG, new Array(64).fill(0xEE)); K.setup(0, K.entry(0, 'T4_NEST'), { ...R9, b, c }, 0xFF00); };
  const check = (id, e, code, boundaries) => {
    if (e.err !== code || e.halted !== 1 || e.shown !== 0xFF || e.cmd !== null || e.sp !== 0xFF02 || e.iff1 !== 1 || e.iff2 !== 1) bad.push(`${id}: ${JSON.stringify(e)} (want code ${code}, halted 1, SP $FF02, $32 stock, IFF 1/1)`);
    notes.push(`${id}: code ${e.err}, halted ${e.halted}, SP $${e.sp.toString(16)}, shown ${e.shown}, IFF ${e.iff1}${e.iff2}${boundaries === undefined ? '' : `, ${boundaries} boundaries swept`}`);
  };
  let isrGate = 0;
  const errCase = (id, code, mk) => {
    arm(mk); const ref = K.run({ errSp: 0xFF00 }); const e0 = snap(); if (ref.bad) bad.push(`${id}: reference run: ${ref.bad}`); isrGate += K.gateInIsr(ref.isr);
    check(id, e0, code, ref.pcs.length);
    let fails = 0;
    for (let k = 0; k < ref.pcs.length; k++) {
      arm(mk); const r = K.run({ injectAt: k, errSp: 0xFF00 }); isrGate += K.gateInIsr(r.isr);
      if (r.bad || !K.eq(snap(), e0)) { fails++; if (fails < 3) bad.push(`${id} k=${k}: ${r.bad ?? JSON.stringify(snap())}`); }
    }
    if (fails) bad.push(`${id}: ${fails} failures in the interrupt sweep`);
  };
  errCase('err-d1-b0', 90, nest(1, 1));
  // Code review M1: the error exit ENDS with interrupts ON whatever they were at the start: VM_ERR_COMMON ends `jp BANK_PAGE_EXROM_IN` ($2641) and that
  // routine ends `ei` ($0EC8, home.lst). This case starts with IFF1 = IFF2 = 0 (a bank routine that ran `di`) and `check` asserts IFF 1/1 at the end, so a change
  // to that path (P4's error entry) must keep it. No interrupt sweep: with IFF 0 no interrupt can be injected.
  arm(nest(1, 1)); K.st.iff1 = 0; K.st.iff2 = 0;
  if (K.st.iff1 !== 0) bad.push('err-d1-b0-di: could not start with IFF 0');
  { const r = K.run({ errSp: 0xFF00 }); if (r.bad) bad.push(`err-d1-b0-di: ${r.bad}`); check('err-d1-b0-di (IFF 0 at the start, 1 at the end)', snap(), 90, r.pcs.length); }
  errCase('err-d1-b1', 90, () => { K.wr(K.LOG, new Array(64).fill(0xEE)); K.setup(1, K.entry(1, 'T4_NEST'), { ...R9, b: 1, c: 1 }, 0xFF00); });
  errCase('err-d8', 90, nest(8, 1));
  errCase('err-near', 90, () => { K.wr(K.LOG, new Array(64).fill(0xEE)); K.setup(0, K.entry(0, 'T4_NEARERR'), { ...R9 }, 0xFF00); });
  errCase('err-home', 64, () => K.setup(0, K.entry(0, 'T4_HOMEERR'), { ...R9 }, 0xFF00));
  // BREAK: CAPS SHIFT + SPACE held; T4_BREAK loops until the ISR sets VM_HALTED, then leaves by `ld a,66 / jp GATE_ERR`
  for (const b of [0, 1]) {
    arm(() => K.setup(b, K.entry(b, 'T4_BREAK'), { a: 1 }, 0xFF00));
    pressKeys(K.m, [[0, 0], [7, 0]], true);
    let n = 0;
    while (K.st.pc !== K.END) { K.m.stepInstruction(); if (++n > 3_000_000) { bad.push(`break-b${b}: no exit after ${n} instructions`); break; } }
    pressKeys(K.m, [[0, 0], [7, 0]], false);
    check(`break-b${b}`, snap(), 66);
  }
  if (isrGate !== 0) bad.push(`G1: ${isrGate} gate instruction(s) inside an ISR`);
  notes.push(`G1: ${isrGate} gate instructions inside any injected ISR`);
  for (const l of notes) ctx.log(l);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : notes.join(' | ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't4:p22-gate-exit');
