// P13.D stage 1 t4:p13d-fill-isr (docs/parts/P13.D_drawing.md 3): the real frame interrupt injected at boundaries of B5_FILL up to its return (every instruction of the routine at its first and last occurrences, and an even spread over the status polls) and at thinned
// select/access boundaries of the statement; the picture, records and $27 must equal the run without interrupts. Also with PLAY running (PL_TAIL maps bank 1 and writes the second sound chip through $27/$2F).
// Control: the mutant interrupt that does not restore $27 must break some.
import { pathToFileURL } from 'node:url';
import { textKit, chipWide, chipState, chipColour, selected, nativeKey, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';
import { kit } from '../lib/p13d.mjs';

export default async function run(ctx) {
  const bad = [], notes = [], S = (n) => ctx.sym('build-home', n);
  const home = ctx.file('out/build/leapnext-0.rom'), bank5 = ctx.file('out/build/banks/5/bank.bin'), bank = bank5;
  const GS = S('GATE_START'), GE = S('GATE_END'), NKS = S('NK_SAMPLE');
  // the mutant HOME: the restore (ld a,b = $78; out ($27),a = $D3 $27 just before the ret at the end of NK_SAMPLE) replaced by NOPs
  const mutant = ctx.derived(home); let at = -1;
  for (let i = NKS; i < NKS + 120; i++) if (mutant[i] === 0x78 && mutant[i + 1] === 0xD3 && mutant[i + 2] === 0x27 && mutant[i + 3] === 0xC9) at = i;
  if (at < 0) throw new Error('the restore sequence was not found in NK_SAMPLE');
  mutant[at] = mutant[at + 1] = mutant[at + 2] = 0;
  const STUB = 0xF940;
  const words = (a) => a.flatMap((v) => [v & 255, (v >> 8) & 255]);
  const draw = (K, m) => { poke(m, S('S5_A0'), words([60, 60, 90, 80])); K.call(STUB + 0x10, { a: 0x39, b: 0 }); };   // FRAME 60,60,90,80 (ink 1) drawn before the sampled statement
  const fillAt = (K, m) => { poke(m, S('S5_A0'), words([66, 64])); K.call(STUB, { a: 0x3A, b: 0 }, { iff: 1 }); };
  const OPS = [
    ['FILL inside a frame', fillAt, 1, draw, 120],
    ['FILL inside a frame with PLAY running', fillAt, 1, draw, 120, true],
  ];
  const fc = (m, at, bank, e) => poke(m, at, [0xCD, S('FARCALL') & 255, S('FARCALL') >> 8, bank, e & 255, e >> 8, 0xC9]);
  const why = 'the control runs a mutant ISR (the HOME bytes are patched) that leaves $27 changed on purpose: the driver then writes the wrong register, which may show a command bank';
  const fresh = (leave, setup, play) => {
    let m, K;
    if (play) {   // a stored program starts a tune that never ends and waits at its INPUT: PL_TAIL runs in every interrupt
      const k = kit(ctx, leave ? { patch: (banks, rom) => rom.set(mutant) } : {}); k.run(['MODE 2', 'CLS', 'PLAY "cdefgab))"']); m = k.m;
      if (m.memory.ram[S('PL_ON')] !== 1) throw new Error('PLAY did not start');
      K = textKit(m, S);
    } else {
      m = leave ? ctx.machine('full', { images: 'build', home: mutant, invariant: { off: why } }) : ctx.machine('full', { images: 'build' });
      K = textKit(m, S); K.boot(); K.progScreen();
    }
    fc(m, STUB, 5, S('B5_E_FILL')); fc(m, STUB + 0x10, 5, S('B5_E_FRAME')); setup && setup(K, m); nativeKey(m, 3, true); return { m, K };
  };
  // P3.5 code review L5: the signature hashes EVERY pixel (the 8 pattern bytes of every cell: all 49,152 / 196,608 pixels, not one in nine) and every cell record, besides the mode, $45, the register set, the colours and $27
  const sig = (m) => { const w = chipWide(m), st = chipState(m), { cols, rows } = w.shape; let h = st.mode * 7 + st.link * 3 + st.regset; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const cl = w.cell(r, c); h = (h * 31 + cl.ink * 7 + cl.paper * 3 + cl.flags) >>> 0; for (let k = 0; k < 8; k++) h = (h * 31 + cl.bytes[k]) >>> 0; } for (let n = 0; n < 12; n++) for (const v of chipColour(m, n)) h = (h * 31 + v) >>> 0; return `${h}:$27=${selected(m)}`; };
  const isPair = (b0, b1) => (b0 === 0xDB && b1 === 0x2F) || (b0 === 0xD3 && (b1 === 0x2F || b1 === 0x27)) || (b0 === 0xED && (b1 === 0xA3 || b1 === 0xB2 || b1 === 0xB3 || b1 === 0xA2 || b1 === 0xB0));
  const byteAt = (pc) => (pc < 0x2000 ? home[pc] : bank[pc - 0x2000]), byteAt5 = (pc) => (pc < 0x2000 ? home[pc] : bank5[pc - 0x2000]);
  let gateRun = 0;
  const B5 = ctx.syms('file:out/build/banks/5/bank.sym'), POP = B5.get('B5_FILL'), END = B5.get('B5_FILL.out');
  for (const [name, op, stride, setup, mustStep = 1, play = false] of OPS) {
    const sites = []; let firstPop = -1;
    const pass = (at, leave) => {
      const { m, K } = fresh(leave, setup, play); let k = 0, injected = false;
      const st = m.cpu.state;
      const each = (n, pc) => {
        if (pc >= 0x4000) return;
        if (at < 0 && !leave) { if (pc === POP && firstPop < 0) firstPop = sites.length; sites.push(pc); }
        if (k++ !== at || injected) return;
        injected = true; const sp0 = st.sp;
        if (!m.cpu.irq()) { injected = false; return; }
        let guard = 0;
        do { if (st.pc >= GS && st.pc < GE) gateRun++; m.stepInstruction(); if (++guard > 20000) throw new Error('the ISR did not return'); } while (st.sp < sp0);
      };
      const K2 = { ...K, call: (e, r, o = {}) => K.call(e, r, { ...o, iff: 1, each }), put: (t, row, col, a, ov) => K.put(t, row, col, a, ov, { iff: 1, each }) };
      op(K2, m);
      const s = sig(m); ctx.release(m);   // the machine is done: checked and freed, so the hundreds of passes do not pile up
      return { s, injected };
    };
    const base = pass(-1, false), N = sites.length;
    const step = stride === 1 ? Math.max(1, Math.floor(N / 400)) : stride;
    const must = new Set();
    // every boundary from B5_FILL's entry to its return (the fill's own instructions, at most 600 of the polls' boundaries thinned evenly), and every mustStep-th select/access or gate boundary of the rest
    const own = []; let inFill = false;
    for (let i = firstPop; i < N; i++) { const pc = sites[i]; if (pc === END) break; own.push(i); }
    const ownStep = Math.max(1, Math.floor(own.length / (play ? 60 : 250))), edge = play ? 2 : 4, seenAt = new Map();
    for (const i of own) { const a = seenAt.get(sites[i]); if (a) a.push(i); else seenAt.set(sites[i], [i]); }
    for (const a of seenAt.values()) for (const i of [...a.slice(0, edge), ...a.slice(-edge)]) must.add(i);
    own.forEach((i, j) => { if (j % ownStep === 0) must.add(i); });
    for (let i = 0; i < N; i++) { const pc = sites[i]; if ((pc >= GS && pc < GE && i % (play ? 8 : 1) === 0) || ((isPair(byteAt(pc), byteAt(pc + 1)) || isPair(byteAt5(pc), byteAt5(pc + 1))) && i % (mustStep * (play ? 8 : 1)) === 0)) must.add(i); }
    const todo = [...new Set([...must, ...Array.from({ length: Math.ceil(N / step / (play ? 8 : 1)) }, (_, j) => j * step * (play ? 8 : 1))])].sort((a, b) => a - b);
    let diff = 0, hit = 0, first = null;
    for (const at of todo) { const r = pass(at, false); if (r.injected) hit++; if (r.s !== base.s) { diff++; first ??= `at ${at} ($${sites[at]?.toString(16)})`; } }
    if (diff) bad.push(`${name}: ${diff} boundaries changed the end state with the real ISR; first ${first}`);
    if (hit < 20) bad.push(`${name}: only ${hit} boundaries were reached`);
    // control: the mutant ISR at the boundaries between a select and its access
    let tried = 0, differs = 0;
    const pairs = Array.from({ length: N }, (_, i) => i).filter((i) => i >= firstPop && !(sites[i] >= GS && sites[i] < GE) && (isPair(byteAt(sites[i]), byteAt(sites[i] + 1)) || isPair(byteAt5(sites[i]), byteAt5(sites[i] + 1)))),
      mustL = pairs.filter((i) => own.includes(i)),   // the FILL's own select/access boundaries
      mstep = Math.max(1, Math.floor(mustL.length / (play ? 12 : 40)));   // P3.3: spread over the whole operation
    for (const at of mustL.filter((_, j) => j % mstep === 0)) {
      if (tried >= (play ? 12 : 40)) break; tried++;
      let s; try { s = pass(at, true).s; } catch { s = 'hang'; }
      if (s !== base.s) differs++;
    }
    if (tried === 0 || differs === 0) bad.push(`${name} control: the mutant ISR (no restore) made no difference at ${tried} select/access boundaries (the method proves nothing)`);
    notes.push(`${name}: ${N} boundaries, FILL's own ${own.length} (every instruction at its first and last ${edge} times, every ${ownStep}th between), ${hit} injected, all equal the run without interrupts; control: the mutant ISR breaks ${differs} of ${tried}`);
  }
  if (gateRun) bad.push(`G1: ${gateRun} instruction(s) of the gate ran inside an interrupt routine`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') + '; G1: no gate instruction ran inside the ISR' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't4:p13d-fill-isr');
