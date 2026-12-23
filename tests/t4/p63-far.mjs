// P6.3 T4 t4:p63-far (docs/parts/P6.3.md section 7): a frame interrupt at EVERY instruction boundary of the chunk-1 bodies that cross a code bank: VM_JMP3 (far GOTO), VM_CALL3 (far call), VM_RET3 (far return) and OP_FOR_NEXT's
// far path (VM_FN_FAR: a NEXT whose loop top is in another bank), each from the first dispatch to the return to VM_RUN.loop. Each pass starts from the same RAM and registers just after a frame interrupt. End state equal to the
// reference (the same pass with its interrupt before the first boundary): registers, SP, IFF, the gate state, WIN_CODE/WIN_SH (inside RAM) and all RAM but the free stack below SP and FRAMES. In every ISR run: no instruction in the
// gate, none in $2000-$3FFF (slot 1), and $32 changed only at gate PCs (the ISR never touches slot 4: R1). The far path writes WIN_CODE, then CHIP_IDLE, then MAP_S4 (R3/R4/R8): a stride-1 sweep sees any order fault as a difference.
// Control: a handler that spoils WIN_CODE after the ISR must be seen.
import { pathToFileURL } from 'node:url';
import { runUntil, typeKeys, peek, w16, doorCounts, readMapped, poke, addedRamHashExcept, chipPort, fileKit } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const MARK = 0xF600, STACK_LOW = 0xFA00, RAM = 0x4000, NONE = 4096;
const fill = (n) => Array.from({ length: n }, () => 'f = f + 1');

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
  function sweep(what, s, end, stride, minN = 40) {
    const trace = [], inComp = [], plain = pass(s, end, -1, { trace, inComp });
    if (plain.fault) { bad.push(`${what}: plain run: ${plain.fault}`); return null; }
    const ref = pass(s, end, 0), N = trace.length;   // P4.4-2: the site itself is HOME chunk 1 (slot 1), so bank 3 is told by GATE_SHOWN, not by the address
    if (ref.fault) bad.push(`${what}: reference run: ${ref.fault}`);
    let tried = 0, fails = 0, first = null;
    for (let at = 0; at < N; at++) {
      if (at % stride && !inGate(trace[at])) continue;   // every gate boundary is tried whatever the stride
      tried++;
      const r = pass(s, end, at), d = !r.injected && !r.fault ? 'no interrupt was injected' : differs(ref, r, s.regs.sp);
      if (d) { fails++; first ??= `at ${at} ($${trace[at].toString(16)}): ${d}`; }
    }
    if (fails) bad.push(`${what}: ${fails} of ${tried} interrupted runs differ; first ${first}`);
    if (N < minN) bad.push(`${what}: only ${N} boundaries (the sweep missed the body)`);
    notes.push(`${what}: ${N} boundaries, ${tried} interrupted`);
    return { ref, trace, inComp };
  }
  const LOOP = S('VM_RUN.loop');
  const cases = [
    ['far GOTO (VM_JMP3)', ['GOTO l1', ...fill(1800), 'l1:', 'PRINT "x"', 'END'], 'VM_JMP3'],
    ['far CALL (VM_CALL3)', ['CALL p(1)', 'PRINT "x"', 'END', ...fill(1800), 'PROC p(n):', 'ENDP'], 'VM_CALL3'],
    ['far RET (VM_RET3)', ['CALL p(1)', 'PRINT "x"', 'END', ...fill(1800), 'PROC p(n):', 'ENDP'], 'VM_RET3'],
    ['far NEXT (VM_FN_FAR)', ['FOR i = 1 TO 2', ...fill(1800), 'NEXT i', 'PRINT "x"'], 'VM_FN_FAR'],
  ];
  let ctl = null;
  for (const [what, lines, label] of cases) {
    F.setProgram(lines);
    typeKeys(m, SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 900_000_000 });
    const at = S(label);
    // P8.2: the compile bank (bank 3, GATE_SHOWN 3) now has an instruction at VM_RET3's address (COMPILE_STACK_CHECK landed there; the address moves whenever bank 3 grows, so none is written here): a hit while the compiler is shown is not the handler
    let hit = runUntil(m, [at], { maxInstr: 900_000_000 });
    while (hit.status === 'HIT' && shown() === 3) { m.stepInstruction(); hit = runUntil(m, [at], { maxInstr: 900_000_000 }); }
    if (hit.status !== 'HIT') throw new Error(`${what}: ${label} was not reached`);
    const s = snapshot();
    const r = sweep(what, s, s.regs.iy, 1, 8);   // the dispatch address the handler ends on: jp (iy)
    ctl ??= { s, r };
    chipPort(m, 0x32, 0xFF);
    restore(s);
    go();
    if (peek(m, S('VM_ERROR_CODE'), 1)[0] !== 0 || peek(m, S('COMPILE_ERROR_CODE'), 1)[0] !== 0) bad.push(`${what}: the program ended with an error after the sweep`);
    typeKeys(m, SY, [32], { maxInstr: 300_000_000 }); go();
  }
  // control: the handler that runs after the ISR spoils WIN_CODE: the end state must differ
  if (ctl && ctl.r) {
    const wc = S('WIN_CODE');
    const r = pass(ctl.s, ctl.s.regs.iy, 3, { spoil: { armed: false, fn: () => poke(m, wc, [(peek(m, wc, 1)[0] + 1) & 255]) } });
    const d = differs(ctl.r.ref, r, ctl.s.regs.sp);
    if (!d) bad.push('control: a spoiled WIN_CODE was not seen');
    else notes.push(`control seen: ${d.slice(0, 60)}`);
  }
  for (const l of notes) ctx.log(l);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : notes.join(' | ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't4:p63-far');
