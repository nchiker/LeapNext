// P6.2 t1:p62-isr (note 7; plan review M6): a frame interrupt at the boundaries inside the compile space's routines. A stored program of 560 labels (bank 255 fills and the compile claims bank 254, the hash is built at
// 48 records) is RUN to the COMPILE_PROGRAM call; from the same RAM and registers, just after a frame interrupt, the compile runs to the call's return with one interrupt injected before the boundary N of the pass.
// Tried boundaries (see the sample comment below: hot routines every boundary of the sampled windows, loop routines stride 3 plus every distinct address). The end state must equal the
// reference (an interrupt before the first boundary): registers, SP, IFF, GATE_SHOWN, $32, GATE_JP, all RAM but the free stack below SP and FRAMES, the added RAM; in every ISR run no instruction in the gate or in $2000-$3FFF,
// and $32 and GATE_SHOWN as the ISR found them. Control: a handler that spoils the gate's saved bank word is seen (as t4:p44-compile-far).
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { runUntil, typeKeys, peek, w16, doorCounts, poke, addedRamHashExcept, chipPort } from '../../tools/machine.mjs';
import { session } from '../lib/p53.mjs';
import { labels } from '../lib/p62.mjs';
import { standalone } from '../lib/standalone.mjs';

const MARK = 0xF600, STACK_LOW = 0xFA00, RAM = 0x4000, NONE = 4096;

// Split (P6.6b ruling, as RUNBOOK 12.4): the sorted boundary list is dealt out in turn, place j to shard j % 4, so the four units together interrupt exactly the boundaries the single unit did. Each shard builds the whole list and
// asserts the coverage rules on it, asserts that it ran its whole share, and runs the reference, the plain run, the control and the end check itself.
const SHARDS = ['p62-isr-1', 'p62-isr-2', 'p62-isr-3', 'p62-isr-4'];
export function cases() { return SHARDS; }

export async function run(ctx, id) {
  const shard = SHARDS.indexOf(id);
  if (shard < 0) throw new Error(`no shard ${id}`);
  const bad = [], notes = [];
  const sess = session(ctx), { m, F } = sess, st = m.cpu.state;
  const SY = ctx.syms('build-exrom', 'build-home', 'build-bank3'), S = (n) => SY.get(n);
  const KEY = S('IO_READ_KEY'), GS = S('GATE_START'), GE = S('GATE_END'), GJ = S('GATE_JP'), SHOWN = S('GATE_SHOWN'), FRAMES = S('FRAMES');
  const inGate = (pc) => (pc >= GS && pc < GE) || pc === GJ;
  const cmd = () => doorCounts(m).command;
  const shown = () => peek(m, SHOWN, 1)[0];
  const go = () => { if (runUntil(m, [KEY], { maxInstr: 600_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
  // M1: a linear phase with hits first (x, y, z: fewer than 48 records, so SYM_FIND walks .lin, compares inline and takes .hit), then the 560 labels (the hash is built at 48 records)
  F.setProgram(['x = 1', 'y = x + 1', 'z = y + x', ...labels(560), 'PRINT x + y + z', 'END']);
  typeKeys(m, SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 300_000_000 });
  const site2 = S('V2_COMPILE_GO') + 6;
  if (runUntil(m, [site2], { maxInstr: 600_000_000 }).status !== 'HIT') throw new Error('RUN did not reach the compile call');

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
  function pass(s, end, at, { spoil = null, trace = null, inComp = null, inB2 = null } = {}) {
    restore(s);
    const sp0 = s.regs.sp;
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
        trace?.push(pc); inComp?.push(shown() === 3); inB2?.push(shown() === 2); k++;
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
  // P12.5b pick 6: the add path (SYM_ADD_X, HASH_LINK_X, HASH_BUILD_X, CS_GROW_X) is bank 2's; bank 3 keeps the SYM_ADD stub. An entry is matched by its address and by the bank shown.
  const names = ['CS_SHOW', 'SYM_FIND', 'SYM_ADD', 'CS_LEAVE'].map((n) => [n, S(n), 3]).concat(['SYM_ADD_X', 'HASH_LINK_X', 'HASH_BUILD_X', 'CS_GROW_X'].map((n) => [n, ctx.sym('file:out/build/banks/2/bank.sym', n), 2]));
  const s2 = snapshot();
  const trace = [], inComp = [], inB2 = [], plain = pass(s2, site2 + 4, -1, { trace, inComp, inB2 });
  if (plain.fault) bad.push(`plain run: ${plain.fault}`);
  const ref = pass(s2, site2 + 4, 0);
  // The sample (P6.2 stride, speed-of-test change, not a weakening): HOT routines (CS_SHOW, SYM_FIND with its inline hit test and walk head, SYM_ADD, SYM_ADD_X, HASH_LINK_X) keep EVERY boundary of the window after the sampled entries (the first and every 600th;
  // SYM_FIND every 150th, window 64, since its inline window test is the new code). The DENSE routines (HASH_BUILD_X, CS_GROW_X: one entry; CS_LEAVE) run loops, so their 60-boundary window repeats the same instructions: stride 3, plus every
  // boundary whose instruction address has not been tried yet in that routine (every distinct instruction address of the window is interrupted at least once; only repeats of an address are skipped).
  const pick = new Set(), seen = {}, addrDone = {};
  trace.forEach((pc, i) => {
    const nm = names.find(([, a, bank]) => a === pc && (bank === 3 ? inComp[i] : inB2[i]));
    if (!nm) return;
    const n = nm[0];
    seen[n] = (seen[n] ?? 0) + 1;
    const dense = ['HASH_BUILD_X', 'CS_GROW_X'].includes(n), every = n === 'SYM_FIND' ? 150 : ['CS_SHOW', 'SYM_ADD', 'SYM_ADD_X', 'HASH_LINK_X'].includes(n) ? 600 : 1;
    if (seen[n] % every !== 1 && every !== 1) return;
    const win = dense ? 60 : n === 'SYM_FIND' ? 64 : 24;
    for (let j = 0; j < win; j++) {
      const k = i + j, a = trace[k];
      if (!dense && n !== 'CS_LEAVE') { pick.add(k); continue; }   // hot: every boundary
      addrDone[n] ??= new Set();
      if (j % 3 === 0 || !addrDone[n].has(a)) pick.add(k);
      addrDone[n].add(a);
    }
  });
  // M1 coverage rule: EVERY distinct instruction address the compile executes in the table code (SYM_RESET .. the end of CSTK_TOP) and in CLAMP_IDENT_LEN .. the end of NAME_CMP_FOLD is interrupted at least once, in every routine, not only the
  // dense ones: after the windows, the first execution of each address the windows missed is added (and asserted below). Repeats of an address are the same instruction in the same code; the windows keep the hot routines' every-boundary runs.
  const symAddrs = [...ctx.syms('build-bank3').values()].filter((v) => v > 0x1FFF && v < 0x4000).sort((x, y) => x - y);
  const after = (a) => symAddrs.find((v) => v > a) ?? 0x4000;
  const ranges = [[S('SYM_RESET_RELEASE'), after(S('CSTK_TOP'))], [S('CLAMP_IDENT_LEN'), after(S('NAME_CMP_FOLD.same'))]];
  const inRange = (a) => ranges.some(([lo, hi]) => a >= lo && a < hi);
  const executed = new Set(), covered = new Set();
  trace.forEach((pc, i) => { if (inComp[i] && inRange(pc)) executed.add(pc); });
  for (const k of pick) if (k < trace.length && inComp[k] && inRange(trace[k])) covered.add(trace[k]);
  const windowCovered = covered.size;
  trace.forEach((pc, i) => { if (inComp[i] && inRange(pc) && !covered.has(pc)) { pick.add(i); covered.add(pc); } });
  // P12.5b size picks: the compiler's cold routines in bank 2 (banks/ln_compcold.inc). Their addresses overlap bank 3's, so they have their own sets (shown() === 2, CC_SHOW .. $3FFF): every executed address is interrupted at least once
  const B2 = (n) => ctx.sym('file:out/build/banks/2/bank.sym', n), lo2 = B2('CC_SHOW');
  const executed2 = new Set(), covered2 = new Set(), interrupted2 = new Set();
  const in2 = (i) => inB2[i] && trace[i] >= lo2 && trace[i] < 0x4000;
  trace.forEach((pc, i) => { if (in2(i)) executed2.add(pc); });
  for (const k of pick) if (k < trace.length && in2(k)) covered2.add(trace[k]);
  trace.forEach((pc, i) => { if (in2(i) && !covered2.has(pc)) { pick.add(i); covered2.add(pc); } });
  let tried = 0, fails = 0, first = null;
  const interrupted = new Set();   // over the whole list: the four shards together
  const list = [...pick].filter((i) => i < trace.length).sort((a, b) => a - b), mine = list.filter((_, j) => j % SHARDS.length === shard);
  for (const at of list) { if (inComp[at]) interrupted.add(trace[at]); if (in2(at)) interrupted2.add(trace[at]); }
  for (const at of mine) {
    tried++;
    const r = pass(s2, site2 + 4, at), d = !r.injected && !r.fault ? 'no interrupt was injected' : differs(ref, r, s2.regs.sp);
    if (d) { fails++; first ??= `at ${at} ($${trace[at].toString(16)}): ${d}`; }
  }
  if (tried !== mine.length || tried < Math.floor(list.length / SHARDS.length)) bad.push(`shard ${id} ran ${tried} of its ${mine.length} boundaries`);
  if (fails) bad.push(`${fails} of ${tried} interrupted runs differ; first ${first}`);
  for (const [n] of names) if (!seen[n]) bad.push(`${n} was never entered in the compile (the unit does not test it)`);
  const missed = [...executed].filter((a) => !interrupted.has(a)).sort((x, y) => x - y);
  if (missed.length) bad.push(`M1 coverage: ${missed.length} of ${executed.size} executed addresses never interrupted, first $${missed[0].toString(16)}`);
  const hitA = S('SYM_FIND.hit'), missA = S('CS_SHOW.hit') - 4;   // CS_SHOW's miss path: the call MAP_S2 just before .hit
  if (!executed.has(hitA)) bad.push('M1: SYM_FIND .hit never ran in the compile (no linear find with a hit)');
  if (!executed.has(missA)) bad.push('M1: the CS_SHOW miss path (call MAP_S2) never ran in the compile');
  if (!interrupted.has(hitA) || !interrupted.has(missA)) bad.push('M1: SYM_FIND .hit or the CS_SHOW miss path was never interrupted');
  const missed2 = [...executed2].filter((a) => !interrupted2.has(a)).sort((x, y) => x - y);
  if (missed2.length) bad.push(`bank 2 coverage: ${missed2.length} of ${executed2.size} executed addresses never interrupted, first $${missed2[0].toString(16)}`);
  for (const [n, a] of [['LABEL_CHECK_ALL_X', B2('LABEL_CHECK_ALL_X')], ['CHUNK_REFILL_X', B2('CHUNK_REFILL_X')], ['the CC_SHOW miss path', B2('CC_SHOW.hit') - 4]]) if (!executed2.has(a) || !interrupted2.has(a)) bad.push(`bank 2: ${n} never ran or was never interrupted`);
  notes.push(`bank 2: ${executed2.size} distinct addresses executed, ${executed2.size - missed2.length} interrupted`);
  notes.push(`${trace.length} boundaries, ${tried} of ${list.length} interrupted in this shard (list ${createHash('sha256').update(list.join()).digest('hex').slice(0, 12)}); entries seen ${JSON.stringify(seen)}; coverage: ${executed.size} distinct table-code addresses executed, the windows reach ${windowCovered}, ${executed.size - missed.length} interrupted at least once, 0 missed required`);
  // control: the gate frame's old-bank word is spoiled after the ISR, as in t4:p44-compile-far
  const at0 = inComp.indexOf(true), frame = s2.regs.sp - 4;
  let was = null;
  const r = pass(s2, site2 + 4, at0, { spoil: { armed: false, fn: () => { was = peek(m, frame, 1)[0]; poke(m, frame, [3]); } } });
  const d = differs(ref, r, s2.regs.sp);
  if (was !== 0xFF || !d) bad.push(`control: the spoiled frame was not seen (old-bank byte ${was}, ${d})`);
  chipPort(m, 0x32, 0xFF);
  restore(s2);
  go();
  if (cmd() !== null || shown() !== 0xFF || peek(m, S('COMPILE_ERROR_CODE'), 1)[0] !== 0) bad.push(`after the sweeps: bank ${cmd()}, GATE_SHOWN ${shown()}, compile error ${peek(m, S('COMPILE_ERROR_CODE'), 1)[0]}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : notes.join(' | ') + '; control seen' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await standalone((ctx) => run(ctx, process.argv[2]), `t1:${process.argv[2]}`);
