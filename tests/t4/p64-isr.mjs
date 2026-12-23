// P6.4 T4 t4:p64-isr (docs/parts/P6.4.md section 8; plan review M5, E9): a frame interrupt at the instruction boundaries of the spill: the HOME stubs SPILL_CALL / SPILL_FOR / SPILL_PSP (full-stack push), SPILL_RET (refill) and V2_SPILL_EXIT
// (release), each with bank 0's SPILL_OUT / SPILL_IN / SPILL_FREE running underneath (the cut walk, the claim, the LDIR / LDDR copies). Every boundary outside the loops is tried (code review M-4 (b)); inside a loop (a PC fetched more than 40 times: the cut walk, the copies) the first, second and last fetch of each instruction, every gate boundary and every STRIDE-th boundary; SPILL_OUT's walk is over about 1,000 frames. Control: a handler that spoils SPILL_TOP after the ISR must be seen.
// Compare p63-far for the method: Each pass starts from the same RAM and registers just after a frame interrupt. End state equal to the
// reference (the same pass with its interrupt before the first boundary): registers, SP, IFF, the gate state, WIN_CODE/WIN_SH (inside RAM) and all RAM but the free stack below SP and FRAMES. In every ISR run: no instruction in the
// gate, none in $2000-$3FFF (slot 1), and $32 changed only at gate PCs (the ISR never touches slot 4: R1). The far path writes WIN_CODE, then CHIP_IDLE, then MAP_S4 (R3/R4/R8): a stride-1 sweep sees any order fault as a difference.
// Control: a handler that spoils WIN_CODE after the ISR must be seen.
import { pathToFileURL } from 'node:url';
import { runUntil, typeKeys, peek, w16, doorCounts, readMapped, poke, addedRamHashExcept, chipPort, fileKit } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const LOOPN = 40;   // a PC fetched more often than this in one routine call is part of a loop
const MARK = 0xF600, STACK_LOW = 0xFA00, RAM = 0x4000, NONE = 4096;

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home', 'build-bank3'), S = (n) => SY.get(n);
  const m = ctx.machine('full', { images: 'build' }), st = m.cpu.state;
  const KEY = S('IO_READ_KEY'), GS = S('GATE_START'), GE = S('GATE_END'), GJ = S('GATE_JP'), SHOWN = S('GATE_SHOWN'), FRAMES = S('FRAMES');
  const inGate = (pc) => (pc >= GS && pc < GE) || pc === GJ;
  const cmd = () => doorCounts(m).command;
  const shown = () => peek(m, SHOWN, 1)[0];
  const go = () => { if (runUntil(m, [KEY], { maxInstr: 900_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
  go();
  const F = fileKit(m, SY);
  const REGS = ['a', 'f', 'b', 'c', 'd', 'e', 'h', 'l', 'af_', 'bc_', 'de_', 'hl_', 'ix', 'iy', 'sp', 'iff1', 'iff2'];
  const view = () => peek(m, RAM, 0x10000 - RAM);
  const snapshot = () => ({ ram: view(), regs: Object.fromEntries(REGS.map((k) => [k, st[k]])), pc: st.pc });
  // a frame interrupt, then more than 50,000 T to the next; then the snapshot's RAM and registers
  function restore(s) {
    poke(m, MARK, [0x18, 0xFE]);
    Object.assign(st, { iff1: 1, iff2: 1, ei: 0, halted: 0, prefix: 0, pc: MARK, sp: 0xFF00 });
    const f0 = w16(m, FRAMES); let n = 0;
    while (w16(m, FRAMES) === f0 || st.pc !== MARK) { m.stepInstruction(); if (++n > 800_000) throw new Error('no frame interrupt'); }
    poke(m, RAM, s.ram);
    Object.assign(st, s.regs, { pc: s.pc, ei: 0, halted: 0, prefix: 0 });
  }
  // From the snapshot to `end` (SP back), an interrupt before boundary `at`. spoil: the control's handler.
  function pass(s, end, at, { spoil = null, trace = null, inComp = null } = {}) {
    restore(s);
    const sp0 = s.regs.sp;
    let k = 0, injected = false, fault = null, isrSp = null, entry = null, natural = 0, prev = cmd();
    for (let n = 0; st.pc !== end; n++) {
      if (n > 3_000_000) return { fault: `did not return (pc $${st.pc.toString(16)}, sp $${st.sp.toString(16)} want $${sp0.toString(16)}, k ${k}, start $${s.pc.toString(16)})` };
      const pc = st.pc;
      if (pc === 0x38 && isrSp === null) { isrSp = st.sp; entry = `${cmd()},${shown()}`; }
      if (isrSp === null) {
        if (at >= 0 && k >= at && !injected && !st.ei) {   // EI delay: taken one instruction later, as the CPU does
          injected = true;
          if (!m.cpu.irq()) return { fault: `the interrupt was refused at $${pc.toString(16)}` };
          if (spoil) spoil.armed = true;
          continue;
        }
        trace?.push(pc); inComp?.push(false); k++;
      } else {
        if (inGate(pc)) fault ??= `G1: gate instruction $${pc.toString(16)} inside the ISR`;
        if (pc >= 0x2000 && pc <= 0x3FFF) fault ??= `the ISR ran $${pc.toString(16)}, in slot 1`;
      }
      const inIsr = isrSp !== null, shownB = shown();
      m.stepInstruction();
      const c = cmd();
      if (c !== prev) {
        if (!inGate(pc)) fault ??= `$32 changed by the instruction at $${pc.toString(16)}, outside the gate`;
        else if (shownB !== (c === null ? 0xFF : c)) fault ??= `R4: GATE_SHOWN was ${shownB} before the OUT at $${pc.toString(16)}`;
        prev = c;
      }
      if (inIsr && st.sp > isrSp) {
        if (`${cmd()},${shown()}` !== entry) fault ??= `the ISR left bank/GATE_SHOWN ${cmd()},${shown()}, found ${entry}`;
        isrSp = null; if (!injected) natural++;
        if (spoil?.armed) { spoil.armed = false; spoil.fn(); }
      }
    }
    return {
      fault, injected, natural, boundaries: k,
      regs: REGS.map((r) => `${r}=${st[r]}`).join(' '), gate: `shown ${shown()} bank ${cmd()} jp ${Array.from(peek(m, GJ, 3)).join(',')}`,
      ram: view(), added: addedRamHashExcept(m, NONE),
    };
  }
  function differs(a, b, sp) {
    if (b.fault) return b.fault;
    if (a.regs !== b.regs) return `registers ${b.regs} want ${a.regs}`;
    if (a.gate !== b.gate) return `gate state ${b.gate} want ${a.gate}`;
    for (let j = 0; j < a.ram.length; j++) { const i = RAM + j; if (a.ram[j] !== b.ram[j] && !(i >= STACK_LOW && i < sp) && i !== FRAMES && i !== FRAMES + 1 && i !== FRAMES + 2) return `RAM $${i.toString(16)} is ${b.ram[j]}, want ${a.ram[j]}`; }
    if (a.added !== b.added) return 'the added RAM differs';
    return null;
  }
  function sweep(what, s, end, stride, minN = 40, endSp = s.regs.sp) {
    const trace = [], inComp = [], plain = pass(s, end, -1, { trace, inComp });
    if (plain.fault) { bad.push(`${what}: plain run: ${plain.fault}`); return null; }
    const ref = pass(s, end, 0), N = trace.length;   // P4.4-2: the site itself is HOME chunk 1 (slot 1), so bank 3 is told by GATE_SHOWN, not by the address
    if (ref.fault) bad.push(`${what}: reference run: ${ref.fault}`);
    let tried = 0, fails = 0, first = null;
    // M-4 (b) / plan review Q13: every boundary outside the loops is tried; a PC that repeats (the cut walk's body, the LDIR / LDDR copies, SPILL_FREE's loop: more than LOOPN fetches) is tried at its first, its second and its last
    // fetch, and the stride covers the rest (the stride inside the loop)
    const cnt = new Map(), seen = new Map();
    for (const pc of trace) cnt.set(pc, (cnt.get(pc) || 0) + 1);
    let dense = 0;
    for (let at = 0; at < N; at++) {
      const pc = trace[at], occ = seen.get(pc) || 0, c = cnt.get(pc); seen.set(pc, occ + 1);
      const sparse = c > LOOPN && occ > 1 && occ < c - 1;
      if (sparse && at % stride && !inGate(pc)) continue;   // inside a loop: only the stride (and its gate boundaries)
      if (!sparse) dense++;
      tried++;
      const r = pass(s, end, at), d = !r.injected && !r.fault ? 'no interrupt was injected' : differs(ref, r, endSp);
      if (d) { fails++; first ??= `at ${at} ($${trace[at].toString(16)}): ${d} (sp0 $${s.regs.sp.toString(16)}; fails so far ${fails})`; }
    }
    if (fails) bad.push(`${what}: ${fails} of ${tried} interrupted runs differ; first ${first}`);
    if (N < minN) bad.push(`${what}: only ${N} boundaries (the sweep missed the body)`);
    notes.push(`${what}: ${N} boundaries, ${tried} interrupted (${dense} outside the loops or at a loop's first, second or last fetch)`);
    return { ref, trace, inComp };
  }
  const w = (a) => w16(m, a);
  const HOMEUP = () => shown() === 0xFF;   // the compile bank shows other code at the same addresses while it compiles
  // run to the first fetch of `label` with HOME shown and `cond` true; false if the program ended (the key wait) first
  function reach(label, cond = () => true) {
    const at = S(label);
    for (let i = 0; i < 200_000; i++) {
      const r0 = runUntil(m, [at, KEY], { maxInstr: 900_000_000 }); if (r0.status !== 'HIT') throw new Error(`${label}: ${r0.status}`);
      if (st.pc === KEY) return false;
      if (HOMEUP() && cond()) return true;
      m.stepInstruction();
    }
    throw new Error(`${label}: no matching fetch`);
  }
  const prog = (d, bottom, body = ['CALL r(n - 1)'], extra = 0) => [...Array.from({ length: extra }, (_, i) => `q${i} = 0`), `CALL r(${d})`, 'PRINT "done"', 'END', 'PROC r(n):', 'IF n > 0 THEN', ...body, 'ELSE', bottom, 'ENDIF', 'ENDP'];
  const withFor = ['FOR i = 1 TO 1', 'CALL r(n - 1)', 'NEXT i'];
  // candidates: the alignment of the full stack at the first spill decides which push meets it, so a few FOR counts and name counts are tried until the label is hit. The alignment comes from the stack's room H (not from the
  // depth): a level with a FOR is 4 + 9 + 12 = 25 B and each extra name takes 8 B of H, so 26 name counts reach every alignment (P12.5: four more float temporaries moved H by 20 B and the one alignment the depths gave was lost)
  const plainK = (k) => () => ['t = 0', ...Array.from({ length: k }, (_, i) => `FOR z${i} = 1 TO 1`), 'CALL r(2500)', ...Array.from({ length: k }, (_, i) => `NEXT z${k - 1 - i}`), 'END', 'PROC r(n):', 'IF n > 0 THEN', 'CALL r(n - 1)', 'ELSE', 'PRINT 1', 'ENDIF', 'ENDP'];
  const cands = (f, n) => Array.from({ length: n }, (_, i) => f(i));
  const cases = [
    ['full-stack CALL (SPILL_CALL, SPILL_OUT)', 'SPILL_CALL', () => true, (s) => s.regs.iy, 211, cands((i) => plainK(i), 13)],
    ['full-stack FOR (SPILL_FOR, SPILL_OUT)', 'SPILL_FOR', () => true, (s) => s.regs.iy, 211, cands((i) => () => prog(2500, 'PRINT 1', withFor, i), 26)],
    ['full-stack PARAM (SPILL_PSP, SPILL_OUT)', 'SPILL_PSP', () => true, (s) => w(s.regs.sp + 4), 211, [() => prog(2500, 'PRINT 1')]],
    ['refill (SPILL_RET, SPILL_IN)', 'SPILL_RET', () => true, (s) => s.regs.iy, 97, [() => prog(2500, 'PRINT 1')]],
    ['release (V2_SPILL_EXIT, SPILL_FREE)', 'V2_SPILL_EXIT', () => peek(m, S('SPILL_NB'), 1)[0] > 0, (s) => w(s.regs.sp), 1, [() => prog(2500, 'PRINT 1 / 0')]],
  ];
  let ctl = null;
  for (const [what, label, cond, endOf, stride, cs] of cases) {
    let got = false;
    for (const mk of cs) {
      F.setProgram(mk());
      typeKeys(m, SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 900_000_000 });
      if (reach(label, cond)) { got = true; break; }
      typeKeys(m, SY, [32], { maxInstr: 300_000_000 }); go();
    }
    if (!got) { bad.push(`${what}: ${label} was never entered by any candidate program`); continue; }
    const s = snapshot(), end = endOf(s);
    const endSp = s.regs.sp + (label === 'SPILL_PSP' ? 6 : label === 'V2_SPILL_EXIT' || label === 'SPILL_CALL' ? 2 : 0);   // SPILL_CALL: the retry at VM_CALL3.alloc pops the pushed return word, so that word is dead stack at the end (found by the dense sweep, code review M-4 (b))   // the dead stack is below the SP the routine returns with
    const r = sweep(what, s, end, stride, 8, endSp);
    ctl ??= { s, r, end, endSp };
    chipPort(m, 0x32, 0xFF);
    restore(s);
    go();
    typeKeys(m, SY, [32], { maxInstr: 300_000_000 }); go();
    if (peek(m, S('SPILL_NB'), 1)[0] !== 0) bad.push(`${what}: SPILL_NB ${peek(m, S('SPILL_NB'), 1)[0]} after the run`);
  }
  // control: a handler that spoils SPILL_TOP after the ISR: the end state must differ
  if (ctl && ctl.r) {
    const st0 = S('SPILL_TOP');
    const r = pass(ctl.s, ctl.end, 3, { spoil: { armed: false, fn: () => poke(m, st0, [(peek(m, st0, 1)[0] + 1) & 255]) } });
    const d = differs(ctl.r.ref, r, ctl.endSp);
    if (!d) bad.push('control: a spoiled SPILL_TOP was not seen');
    else notes.push(`control seen: ${d.slice(0, 60)}`);
  }
  for (const l of notes) ctx.log(l);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : notes.join(' | ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't4:p64-isr');
