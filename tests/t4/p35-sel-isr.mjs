// P3.5 t4:p35-sel-isr: the method of t4:p34-sel-isr (the real frame ISR injected at every select/access/gate boundary and every floor(N/400)th other instruction boundary of a statement; the picture, cell records and $27 must
// equal the run without interrupts; the mutant ISR that does not restore $27 must break some, the control) over bank 5's graphics: FILL inside a frame (its scratch banks are mapped over slots 2 and 3 for the whole
// statement: an interrupt must see and change nothing there), FILL with the seed limit lowered to 2 (the overflow, the sweep, the resume), and BLOCK, INVERT and COPY in mode 2 (cells, the shadow under the hold).
import { pathToFileURL } from 'node:url';
import { textKit, chipWide, chipState, chipColour, selected, nativeKey, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

// RUNBOOK 12.4 (as t4:p34-sel-isr): split by operation into the shards below, which run side by side under --jobs; each operation (base pass, injections, control) is in exactly one. P13.D: the temporary whole-screen resync after a FILL
// made the single unit longer than the runner's limit (20.7 min measured on a loaded machine).
const SHARDS = {
  'p35-sel-isr-fill': [0],
  'p35-sel-isr-fill2': [1],
  'p35-sel-isr-box': [2],
};
const NOPS = 3;
{ const all = Object.values(SHARDS).flat().sort((a, b) => a - b); if (all.length !== NOPS || all.some((v, i) => v !== i)) throw new Error('the shards do not cover every operation exactly once'); }
export function cases() { return Object.keys(SHARDS); }

export async function run(ctx, id) {
  const bad = [], notes = [], S = (n) => ctx.sym('build-home', n);
  const home = ctx.file('out/build/leapnext-0.rom'), bank = ctx.file('out/build/banks/4/bank.bin'), bank5 = ctx.file('out/build/banks/5/bank.bin');
  const GS = S('GATE_START'), GE = S('GATE_END'), NKS = S('NK_SAMPLE');
  // the mutant HOME: the restore (ld a,b = $78; out ($27),a = $D3 $27 just before the ret at the end of NK_SAMPLE) replaced by NOPs
  const mutant = ctx.derived(home); let at = -1;
  for (let i = NKS; i < NKS + 120; i++) if (mutant[i] === 0x78 && mutant[i + 1] === 0xD3 && mutant[i + 2] === 0x27 && mutant[i + 3] === 0xC9) at = i;
  if (at < 0) throw new Error('the restore sequence was not found in NK_SAMPLE');
  mutant[at] = mutant[at + 1] = mutant[at + 2] = 0;
  const STUB = 0xF940;
  const words = (a) => a.flatMap((v) => [v & 255, (v >> 8) & 255]);
  const draw = (K, m) => { poke(m, S('S5_A0'), words([60, 60, 76, 68])); K.call(STUB + 0x10, { a: 0x39, b: 0 }); };   // FRAME 60,60,76,68 (ink 1) drawn before the sampled statement
  // shard fill2: the sampled FILL starts on set dots (the setup has already filled the frame, ink 1) and fills with ink 2, so the statement spreads over set dots and recolours them
  const filled = (K, m) => { draw(K, m); poke(m, S('S5_A0'), words([66, 64])); K.call(STUB, { a: 0x39, b: 0 }); };
  const OPS = [
    ['FILL inside a frame (the chip\'s command 12)', (K, m) => { poke(m, S('S5_A0'), words([66, 64])); K.call(STUB, { a: 0x3A, b: 0 }, { iff: 1 }); }, 1, draw, 120, true],
    ['FILL a second time over the filled frame', (K, m) => { poke(m, S('S5_A0'), words([66, 64])); K.call(STUB, { a: 0x3A, b: 0 }, { iff: 1 }); }, 1, filled, 120, true],
    ['BLOCK, INVERT, COPY in modes 2 (cells, shadow under the hold)', (K, m) => { poke(m, S('S5_A0'), words([10, 10, 50, 40])); K.call(STUB + 0x20, { a: 0x3A, b: 0 }, { iff: 1 }); poke(m, S('S5_A0'), words([20, 20, 70, 60])); K.call(STUB + 0x30, { a: 0x3A, b: 1 }, { iff: 1 }); poke(m, S('S5_A0'), words([0, 0, 40, 40, 100, 100])); K.call(STUB + 0x40, { a: 0x3A, b: 0 }, { iff: 1 }); }, 1, () => {}, 6],
  ];
  const fresh = (leave, setup) => {
    const m = leave ? ctx.machine('full', { images: 'build', home: mutant, invariant: { off: 'the control runs a mutant ISR (the HOME bytes are patched) that leaves $27 changed on purpose: the driver then writes the wrong register, which may show a command bank' } }) : ctx.machine('full', { images: 'build' });
    const K = textKit(m, S); K.boot(); K.progScreen(); const fc = (at, bank, e) => poke(m, at, [0xCD, S('FARCALL') & 255, S('FARCALL') >> 8, bank, e & 255, e >> 8, 0xC9]);
    fc(STUB, 5, S('B5_E_FILL')); fc(STUB + 0x10, 5, S('B5_E_FRAME')); fc(STUB + 0x20, 5, S('B5_E_BLOCK')); fc(STUB + 0x30, 5, S('B5_E_INVERT')); fc(STUB + 0x40, 5, S('B5_E_COPY'));
    setup && setup(K, m); nativeKey(m, 3, true); return { m, K };
  };
  // P3.5 code review L5: the signature hashes EVERY pixel (the 8 pattern bytes of every cell: all 49,152 / 196,608 pixels, not one in nine) and every cell record, besides the mode, $45, the register set, the colours and $27
  const sig = (m) => { const w = chipWide(m), st = chipState(m), { cols, rows } = w.shape; let h = st.mode * 7 + st.link * 3 + st.regset; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const cl = w.cell(r, c); h = (h * 31 + cl.ink * 7 + cl.paper * 3 + cl.flags) >>> 0; for (let k = 0; k < 8; k++) h = (h * 31 + cl.bytes[k]) >>> 0; } for (let n = 0; n < 12; n++) for (const v of chipColour(m, n)) h = (h * 31 + v) >>> 0; return `${h}:$27=${selected(m)}`; };
  const isPair = (b0, b1) => (b0 === 0xDB && b1 === 0x2F) || (b0 === 0xD3 && (b1 === 0x2F || b1 === 0x27)) || (b0 === 0xED && (b1 === 0xA3 || b1 === 0xB2 || b1 === 0xB3 || b1 === 0xA2 || b1 === 0xB0));
  const byteAt = (pc) => (pc < 0x2000 ? home[pc] : bank[pc - 0x2000]), byteAt5 = (pc) => (pc < 0x2000 ? home[pc] : bank5[pc - 0x2000]);
  let gateRun = 0;
  const POP = ctx.syms('file:out/build/banks/5/bank.sym').get('B5_FILL'), END = ctx.syms('file:out/build/banks/5/bank.sym').get('B5_FILL.out');   // P13.D: the control of a FILL takes its own select/access boundaries, from its entry to its return (P13.D 2b: the resync of the attribute copy is gone)
  if (OPS.length !== NOPS) throw new Error('NOPS is out of date');
  for (const [name, op, stride, setup, mustStep = 1, ctlFill = false] of OPS.filter((_, i) => SHARDS[id].includes(i))) {
    const sites = []; let firstPop = -1;
    const pass = (at, leave) => {
      const { m, K } = fresh(leave, setup); let k = 0, injected = false;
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
    for (let i = 0; i < N; i++) { const pc = sites[i]; if ((pc >= GS && pc < GE) || ((isPair(byteAt(pc), byteAt(pc + 1)) || isPair(byteAt5(pc), byteAt5(pc + 1))) && i % mustStep === 0)) must.add(i); }
    const todo = [...new Set([...must, ...Array.from({ length: Math.ceil(N / step) }, (_, j) => j * step)])].sort((a, b) => a - b);
    let diff = 0, hit = 0, first = null;
    for (const at of todo) { const r = pass(at, false); if (r.injected) hit++; if (r.s !== base.s) { diff++; first ??= `at ${at} ($${sites[at]?.toString(16)})`; } }
    if (diff) bad.push(`${name}: ${diff} boundaries changed the end state with the real ISR; first ${first}`);
    if (hit < 20) bad.push(`${name}: only ${hit} boundaries were reached`);
    // control: the mutant ISR at the boundaries between a select and its access
    let tried = 0, differs = 0;
    const pairs = Array.from({ length: N }, (_, i) => i).filter((i) => i >= firstPop && !(sites[i] >= GS && sites[i] < GE) && (isPair(byteAt(sites[i]), byteAt(sites[i] + 1)) || isPair(byteAt5(sites[i]), byteAt5(sites[i] + 1)))),
      mustL = ctlFill ? pairs.filter((i) => i < sites.indexOf(END, firstPop)) : [...must].filter((i) => !(sites[i] >= GS && sites[i] < GE)),   // P3.5 code review L5, FILL: most boundaries are the snapshot's questions about cells far from the shape, where a wrong read changes nothing; the control takes EVERY select/access boundary from the first seed pop (the label F5_POP) on, not thinned by mustStep: the fill, the sweep, the write-back
      mstep = Math.max(1, Math.floor(mustL.length / 40));   // P3.3: spread over the whole operation
    for (const at of mustL.filter((_, j) => j % mstep === 0)) {
      if (tried >= 40) break; tried++;
      let s; try { s = pass(at, true).s; } catch { s = 'hang'; }
      if (s !== base.s) differs++;
    }
    if (tried === 0 || differs === 0) bad.push(`${name} control: the mutant ISR (no restore) made no difference at ${tried} select/access boundaries (the method proves nothing)`);
    notes.push(`${name}: ${N} boundaries; ${must.size} select/access/gate ones all injected plus every ${step}th other (${hit} injected in all), all equal the run without interrupts; control: the mutant ISR breaks ${differs} of ${tried}`);
  }
  if (gateRun) bad.push(`G1: ${gateRun} instruction(s) of the gate ran inside an interrupt routine`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') + '; G1: no gate instruction ran inside the ISR' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await standalone((ctx) => run(ctx, process.argv[2]), `t4:${process.argv[2]}`);
