// P3.4 t4:p34-sel-isr (the method of t4:p34-sel-isr, same control and same mutant ISR) over the pixel paths: a recolouring narrow PLOT (PX_SYNC: question $81, shadow write under hold, cell redraw), a LINE through
// the box filter and the walker with recolouring, an 8-bit LINE and PLOT in mode 2 (the chip's own rule, the shadow under the hold). Mode 4 (parameters 26-28 only) is not sampled here (review L4). An OVER 1 operation for PX_SHADOWCH (question $81 after the draw, the same select/access sequence as PX_SYNC's, sampled by the first operation) was tried: its mutant-ISR control made no difference at 40 boundaries (the method proves nothing there), so it is not kept. Reads (POINT, PIXEL, ATTR) leave no state to compare, so the control cannot discriminate them: they are covered by the R8 poll check of t1:p34-entries. The real frame ISR is injected at every select/access/gate boundary and every floor(N/400)th other
// boundary; the picture, cell records and $27 must equal the run without interrupts (G1: no gate instruction runs in the ISR); the mutant ISR (no restore of $27) must break some of them (the control).
import { pathToFileURL } from 'node:url';
import { textKit, chipWide, chipState, chipColour, selected, nativeKey, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

// RUNBOOK 12.4 (P6.2b step 1): the unit is split by operation into the shards below, which run side by side under --jobs. Each operation (its base pass, injections and control) is in exactly one shard, so the shards together run exactly the cases the single unit ran; the assertions, the mutant ISR and the control are unchanged. Proof: docs/parts/P6.2b.md 'Step 1: test split'.
const SHARDS = {
  'p34-sel-isr-plot': [0],
  'p34-sel-isr-line': [1],
  'p34-sel-isr-mode2': [2],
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
  const STUB = 0xF940, STUB2 = 0xF950, STUB3 = 0xF960, STUB4 = 0xF970, STUB5 = 0xF980, STUB6 = 0xF990, STUB7 = 0xF9A0;   // P3.6: STUB6 = B4_E_PLOT, STUB7 = B4_E_LINE (the slot-0 stubs GFX_WRITE_PIXEL/GFX_LINE are deleted)
  const OPS = [
    ['narrow PLOT with a recolour', (K, m) => { K.call(STUB6, { h: 0, l: 70, d: 0, e: 40, a: 0x16, b: 0 }, { iff: 1 }); K.call(STUB6, { h: 0, l: 71, d: 0, e: 41, a: 0x0D, b: 0 }, { iff: 1 }); }, 1, () => {}],
    ['narrow LINE across cells of other colours', (K, m) => { poke(m, S('GFX_LINE_X0'), [3, 5, 90, 60]); poke(m, S('GFX_LINE_ATTR'), [0x1E]); poke(m, S('GFX_LINE_OVER'), [0]); K.call(STUB7, {}, { iff: 1 }); }, 1, () => {}, 8],
    ['8-bit LINE and PLOT in mode 2 (the copy)', (K, m) => { poke(m, S('GFX_LINE_X0'), [3, 5, 90, 60]); poke(m, S('GFX_LINE_ATTR'), [0x1E]); poke(m, S('GFX_LINE_OVER'), [0]); K.call(STUB7, {}, { iff: 1 }); K.call(STUB6, { h: 0, l: 100, d: 0, e: 50, a: 0, b: 0 }, { iff: 1 }); }, 1, (K, m) => { K.call(STUB, { a: 2 }); poke(m, S('TXT_INK8'), [201]); poke(m, S('TXT_X'), [1]); }, 1],
  ];
  const fresh = (leave, setup) => {
    const m = leave ? ctx.machine('full', { images: 'build', home: mutant, invariant: { off: 'the control runs a mutant ISR (the HOME bytes are patched) that leaves $27 changed on purpose: the driver then writes the wrong register, which may show a command bank' } }) : ctx.machine('full', { images: 'build' });
    const K = textKit(m, S); K.boot(); const fc = (at, bank, e) => poke(m, at, [0xCD, S('FARCALL') & 255, S('FARCALL') >> 8, bank, e & 255, e >> 8, 0xC9]); fc(STUB, 4, S('B4_E_MODE')); fc(STUB6, 4, S('B4_E_PLOT')); fc(STUB7, 4, S('B4_E_LINE')); fc(STUB2, 5, S('B5_E_PALETTE')); fc(STUB3, 5, S('B5_E_PRINT')); fc(STUB4, 4, S('B4_E_SETMODE')); fc(STUB5, 4, S('B4_E_STATUS')); K.put('BEFORE', 5, 5, 0x38); setup && setup(K, m); nativeKey(m, 3, true); return { m, K };
  };
  const sig = (m) => { const w = chipWide(m), st = chipState(m); let h = st.mode * 7 + st.link * 3 + st.regset; for (let y = 0; y < w.shape.height; y += 3) for (let x = 0; x < w.shape.width; x += 3) h = (h * 31 + w.pixel(x, y)) >>> 0; for (let n = 0; n < 12; n++) for (const v of chipColour(m, n)) h = (h * 31 + v) >>> 0; return `${h}:$27=${selected(m)}`; };
  const isPair = (b0, b1) => (b0 === 0xDB && b1 === 0x2F) || (b0 === 0xD3 && (b1 === 0x2F || b1 === 0x27)) || (b0 === 0xED && (b1 === 0xA3 || b1 === 0xB2 || b1 === 0xB3 || b1 === 0xA2));   // P3.6 code review L4: ED B0 (LDIR) is a memory instruction, not a port access: counting it let the attribute-copy clear fill the control samples
  const byteAt = (pc) => (pc < 0x2000 ? home[pc] : bank[pc - 0x2000]), byteAt5 = (pc) => (pc < 0x2000 ? home[pc] : bank5[pc - 0x2000]);
  let gateRun = 0;
  if (OPS.length !== NOPS) throw new Error('NOPS is out of date');
  for (const [name, op, stride, setup, mustStep = 1] of OPS.filter((_, i) => SHARDS[id].includes(i))) {
    const sites = [], shown = [];
    const pass = (at, leave) => {
      const { m, K } = fresh(leave, setup); let k = 0, injected = false;
      const st = m.cpu.state;
      const each = (n, pc) => {
        if (pc >= 0x4000) return;
        if (at < 0 && !leave) { sites.push(pc); shown.push(m.memory.ram[S('GATE_SHOWN')]); }   // P3.5: the bank shown with each site (bank 5 grew over the addresses of bank 4's code, so a pair in the other bank's image is not a boundary)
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
    for (let i = 0; i < N; i++) { const pc = sites[i]; if ((pc >= GS && pc < GE) || ((shown[i] === 5 ? isPair(byteAt5(pc), byteAt5(pc + 1)) : isPair(byteAt(pc), byteAt(pc + 1))) && i % mustStep === 0)) must.add(i); }
    const todo = [...new Set([...must, ...Array.from({ length: Math.ceil(N / step) }, (_, j) => j * step)])].sort((a, b) => a - b);
    let diff = 0, hit = 0, first = null;
    for (const at of todo) { const r = pass(at, false); if (r.injected) hit++; if (r.s !== base.s) { diff++; first ??= `at ${at} ($${sites[at]?.toString(16)})`; } }
    if (diff) bad.push(`${name}: ${diff} boundaries changed the end state with the real ISR; first ${first}`);
    if (hit < 20) bad.push(`${name}: only ${hit} boundaries were reached`);
    // control: the mutant ISR at the boundaries between a select and its access
    let tried = 0, differs = 0;
    const mustL = [...must].filter((i) => !(sites[i] >= GS && sites[i] < GE)), mstep = Math.max(1, Math.floor(mustL.length / 40));   // P3.3: spread over the whole operation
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
