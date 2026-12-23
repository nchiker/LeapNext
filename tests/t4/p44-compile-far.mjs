// P4.4 T4 t4:p44-compile-far (note 5.1): an interrupt at every instruction boundary of the shell -> bank 3 far call and its return, at the real site (V2_COMPILE_AT_BASE, rst $30 / DB 3 / DW
// COMPILER_INIT, reached by RUN; P4.4-2: the site was CALL FARCALL), callee included; then an interrupt at every STRIDE-th boundary of the whole compile of a short program (the next far call, COMPILE_PROGRAM). Each pass starts from the
// same RAM and registers, just after a frame interrupt. End state equal to the reference (the same pass with its interrupt before the CALL): registers, SP, IFF, GATE_SHOWN, $32, GATE_JP and all RAM
// but the free stack below SP and FRAMES. In every ISR run: no instruction in the gate, none in $2000-$3FFF, $32 and GATE_SHOWN as the ISR found them. $32 changes only at gate PCs, after GATE_SHOWN.
// Control: a handler that spoils the gate's saved bank word on the stack must be seen.
// P12.5b size picks: bank 2's cold compiler routines on a program of 1,800 lines (two code banks, three source blocks): one CHUNK_REFILL_X call that steps to the next source block, CODE_CLOSE_X during RUN and SYMREL_X on the
// line edit after it, each from its first fetch to its return in the caller; every boundary outside loops, a loop's by p64-isr's rule.
import { pathToFileURL } from 'node:url';
import { runUntil, typeKeys, peek, w16, doorCounts, readMapped, poke, addedRamHashExcept, chipPort, fileKit } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const LOOPN = 40;   // a PC fetched more often than this in one routine call is part of a loop (p64-isr)
const STRIDE = 97, MARK = 0xF600, STACK_LOW = 0xFA00, RAM = 0x4000, NONE = 4096;   // RAM: $4000-$FFFF as the CPU sees it (the windows included); NONE: no added bank is left out of the hash

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home', 'build-bank3'), S = (n) => SY.get(n);
  const m = ctx.machine('full', { images: 'build' }), st = m.cpu.state;
  const KEY = S('IO_READ_KEY'), GS = S('GATE_START'), GE = S('GATE_END'), GJ = S('GATE_JP'), SHOWN = S('GATE_SHOWN'), FRAMES = S('FRAMES');
  const inGate = (pc) => (pc >= GS && pc < GE) || pc === GJ;
  const cmd = () => doorCounts(m).command;
  const shown = () => peek(m, SHOWN, 1)[0];
  const go = () => { if (runUntil(m, [KEY], { maxInstr: 600_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
  go();
  for (const line of ['NEW', 'a = 2', 'PRINT a * 3 + 0.5']) { typeKeys(m, SY, [...Buffer.from(line, 'latin1'), 13], { maxInstr: 300_000_000 }); go(); }
  typeKeys(m, SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 300_000_000 });
  const site = S('V2_COMPILE_STORED');   // P6.1 (named change): the stored program's entry runs the init FIRST (then V2_BUILD_SOURCE primes the refill); it was V2_COMPILE_AT_BASE + 3, past `ld (SRC_PTR),hl`
  if (runUntil(m, [site], { maxInstr: 600_000_000 }).status !== 'HIT') throw new Error('RUN did not reach the compile call');
  const record = (at, label) => {
    const want = [0xF7, 3, S(label) & 255, S(label) >> 8], got = Array.from(readMapped(m, at, 4));
    if (String(got) !== String(want)) throw new Error(`$${at.toString(16)} is not rst $30 / DB 3 / DW ${label}: ${got.join(' ')}`);
  };
  record(site, 'B3_E_COMPILER_INIT');
  const site2 = S('V2_COMPILE_GO') + 6;       // ld hl,VM_CODE_BASE / ld (EMIT_PTR),hl (P6.1: V2_COMPILE_GO, past V2_BUILD_SOURCE)
  record(site2, 'B3_E_COMPILE_PROGRAM');
  const REGS = ['a', 'f', 'b', 'c', 'd', 'e', 'h', 'l', 'af_', 'bc_', 'de_', 'hl_', 'ix', 'iy', 'sp', 'iff1', 'iff2'];
  const view = () => peek(m, RAM, 0x10000 - RAM);
  const snapshot = () => ({ ram: view(), regs: Object.fromEntries(REGS.map((k) => [k, st[k]])), pc: st.pc });
  // a frame interrupt, then more than 50,000 T to the next; then the snapshot's RAM and registers
  function restore(s) {
    poke(m, MARK, [0x18, 0xFE]);
    Object.assign(st, { iff1: 1, iff2: 1, ei: 0, halted: 0, prefix: 0, pc: MARK, sp: 0xFF00 });
    const f0 = w16(m, FRAMES); let n = 0;
    while (w16(m, FRAMES) === f0 || st.pc !== MARK) { m.stepInstruction(); if (++n > 800_000) throw new Error('no frame interrupt'); }
    const sh = S('WIN_SH') - RAM;   // the poke below writes $4000-$9FFF through the windows: slots 2-4 first show what the snapshot saw
    for (let i = 0; i < 3; i++) chipPort(m, 0x12 + i, s.ram[sh + i]);
    poke(m, RAM, s.ram);
    chipPort(m, 0x32, s.ram[SHOWN - RAM]);   // the bank over slot 1, as the snapshot's GATE_SHOWN says (a bank-2 routine starts with its bank shown)
    Object.assign(st, s.regs, { pc: s.pc, ei: 0, halted: 0, prefix: 0 });
  }
  // From the snapshot to `end` (SP back), an interrupt before boundary `at`. spoil: the control's handler.
  function pass(s, end, at, { spoil = null, trace = null, inComp = null, endSp = s.regs.sp, bank = 3 } = {}) {
    restore(s);
    const sp0 = endSp;
    let k = 0, injected = false, fault = null, isrSp = null, entry = null, natural = 0, prev = cmd();
    for (let n = 0; st.pc !== end || st.sp !== sp0; n++) {
      if (n > 3_000_000) return { fault: `did not return (pc $${st.pc.toString(16)})` };
      const pc = st.pc;
      if (pc === 0x38 && isrSp === null) { isrSp = st.sp; entry = `${cmd()},${shown()}`; }
      if (isrSp === null) {
        if (at >= 0 && k >= at && !injected && !st.ei) {   // EI delay: taken one instruction later, as the CPU does
          injected = true;
          if (!m.cpu.irq()) return { fault: `the interrupt was refused at $${pc.toString(16)}` };
          if (spoil) spoil.armed = true;
          continue;
        }
        trace?.push(pc); inComp?.push(shown() === bank); k++;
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
  function sweep(what, s, end, stride) {
    const trace = [], inComp = [], plain = pass(s, end, -1, { trace, inComp });
    if (plain.fault) { bad.push(`${what}: plain run: ${plain.fault}`); return null; }
    const ref = pass(s, end, 0), N = trace.length, gateSites = trace.filter(inGate).length, inBank = inComp.filter(Boolean).length;   // P4.4-2: the site itself is HOME chunk 1 (slot 1), so bank 3 is told by GATE_SHOWN, not by the address
    if (ref.fault) bad.push(`${what}: reference run: ${ref.fault}`);
    let tried = 0, fails = 0, first = null;
    for (let at = 0; at < N; at++) {
      if (at % stride && !inGate(trace[at])) continue;   // every gate boundary is tried whatever the stride
      tried++;
      const r = pass(s, end, at), d = !r.injected && !r.fault ? 'no interrupt was injected' : differs(ref, r, s.regs.sp);
      if (d) { fails++; first ??= `at ${at} ($${trace[at].toString(16)}): ${d}`; }
    }
    if (fails) bad.push(`${what}: ${fails} of ${tried} interrupted runs differ; first ${first}`);
    if (!gateSites || !inBank) bad.push(`${what}: ${gateSites} gate and ${inBank} bank boundaries (the sweep missed the far call)`);
    notes.push(`${what}: ${N} boundaries (${gateSites} in the gate, ${inBank} in bank 3), ${tried} interrupted`);
    return { ref, trace, inComp };
  }
  const s1 = snapshot();
  const init = sweep('COMPILER_INIT call and return', s1, site + 4, 1);
  restore(s1);
  if (runUntil(m, [site2], { maxInstr: 5_000_000 }).status !== 'HIT') throw new Error('the second compile call was not reached');
  const s2 = snapshot();
  sweep('COMPILE_PROGRAM, the whole compile', s2, site2 + 4, STRIDE);
  // control: after the ISR, while bank 3 is shown, the old-bank word of the gate's frame becomes 3: the return leaves the bank shown
  if (init) {
    const at = init.inComp.indexOf(true);
    const frame = s1.regs.sp - 4;   // [old bank][&record + 3] below the SP at the call
    let was = null;
    const r = pass(s1, site + 4, at, { spoil: { armed: false, fn: () => { was = peek(m, frame, 1)[0]; poke(m, frame, [3]); } } });
    const d = differs(init.ref, r, s1.regs.sp);
    if (was !== 0xFF || !d) bad.push(`control: the spoiled frame was not seen (old-bank byte ${was}, ${d})`);
    else notes.push(`control seen: ${d.slice(0, 60)}`);
  }
  // back to a clean end: the compile and the run finish. The control leaves bank 3 shown ($32 = 3); P4.4-2: the call site is now HOME chunk 1, which that hides, so $32 is put back first.
  chipPort(m, 0x32, 0xFF);
  restore(s1);
  go();
  if (cmd() !== null || shown() !== 0xFF || peek(m, S('COMPILE_ERROR_CODE'), 1)[0] !== 0) bad.push(`after the sweeps: bank ${cmd()}, GATE_SHOWN ${shown()}, compile error ${peek(m, S('COMPILE_ERROR_CODE'), 1)[0]}`);
  // bank 2's routines (P12.5b)
  const B2 = (n) => ctx.sym('file:out/build/banks/2/bank.sym', n);
  const F = fileKit(m, SY);
  const key = (t) => typeKeys(m, SY, [...Buffer.from(t, 'latin1'), 13], { maxInstr: 900_000_000 });
  const ret = (s) => { const i = s.regs.sp + 4 - RAM; return s.ram[i] | s.ram[i + 1] << 8; };   // the far call's frame: the return address at SP+4, popped by FARCALL_BACK with SP = start + 6
  // to the first fetch of a bank-2 routine (bank 3 has other code at the same address)
  function reach(label) {
    const at = B2(label);
    for (;;) {
      const r = runUntil(m, [at, KEY], { maxInstr: 900_000_000 });
      if (r.status !== 'HIT' || st.pc === KEY) return false;
      if (shown() === 2) return true;
      m.stepInstruction();
    }
  }
  function routine(what, s) {
    const end = ret(s), endSp = s.regs.sp + 6, o = { endSp, bank: 2 };
    const trace = [], inComp = [], plain = pass(s, end, -1, { ...o, trace, inComp });
    if (plain.fault) { bad.push(`${what}: plain run: ${plain.fault}`); return; }
    const ref = pass(s, end, 0, o), N = trace.length, cnt = new Map(), seen = new Map();
    if (ref.fault) bad.push(`${what}: reference run: ${ref.fault}`);
    for (const pc of trace) cnt.set(pc, (cnt.get(pc) || 0) + 1);
    let tried = 0, fails = 0, first = null;
    for (let at = 0; at < N; at++) {
      const pc = trace[at], occ = seen.get(pc) || 0, c = cnt.get(pc); seen.set(pc, occ + 1);
      if (c > LOOPN && occ > 1 && occ < c - 1 && at % STRIDE && !inGate(pc)) continue;
      tried++;
      const r = pass(s, end, at, o), d = !r.injected && !r.fault ? 'no interrupt was injected' : differs(ref, r, endSp);
      if (d) { fails++; first ??= `at ${at} ($${pc.toString(16)}): ${d}`; }
    }
    if (fails) bad.push(`${what}: ${fails} of ${tried} interrupted runs differ; first ${first}`);
    if (!inComp.some(Boolean)) bad.push(`${what}: no bank 2 boundary`);
    notes.push(`${what}: ${N} boundaries (${inComp.filter(Boolean).length} in bank 2), ${tried} interrupted`);
  }
  // back to the snapshot and on to the end of what was typed
  const finish = (s) => { chipPort(m, 0x32, 0xFF); restore(s); go(); };
  const anyKey = () => { typeKeys(m, SY, [32], { maxInstr: 300_000_000 }); go(); };
  anyKey();
  F.setProgram([...Array.from({ length: 1800 }, () => 'f = f + 1'), 'PRINT f', 'END']);

  key('RUN');
  let s3 = null;
  const blk = S('CHUNK_BLK');
  while (!s3 && reach('CHUNK_REFILL_X')) {
    const s = snapshot(), b = peek(m, blk, 1)[0];
    for (let n = 0; st.pc !== ret(s) || st.sp !== s.regs.sp + 6; n++) { if (n > 3_000_000) throw new Error('CHUNK_REFILL_X did not return'); m.stepInstruction(); }
    if (peek(m, blk, 1)[0] !== b) s3 = s;
  }
  if (!s3) bad.push('no CHUNK_REFILL_X call crossed a source block');
  else { routine('CHUNK_REFILL_X across a source block', s3); finish(s3); }
  anyKey();

  key('RUN');
  if (!reach('CODE_CLOSE_X')) bad.push('CODE_CLOSE_X was not reached in RUN');
  else { const s = snapshot(); routine('CODE_CLOSE_X in RUN', s); finish(s); }
  anyKey();

  key('f = 0');
  if (!reach('SYMREL_X')) bad.push('SYMREL_X was not reached on the line edit');
  else {
    if (!peek(m, S('CODE_NB'), 1)[0]) bad.push('SYMREL_X: no code bank to release (the inner bank-0 call is not tested)');
    const s = snapshot(); routine('SYMREL_X on a line edit', s); finish(s);
  }
  if (cmd() !== null || shown() !== 0xFF) bad.push(`after the bank 2 sweeps: bank ${cmd()}, GATE_SHOWN ${shown()}`);
  for (const l of notes) ctx.log(l);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : notes.join(' | ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't4:p44-compile-far');
