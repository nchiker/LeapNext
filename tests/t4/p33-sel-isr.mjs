// P3.3 t4:p33-sel-isr (the method of t4:p32-sel-isr, same control) over the new bank paths: MODE 6 (B4_E_MODE), PALETTE (B5_E_PALETTE) and a scrolling wide print in mode 4 (B5_E_PRINT, nested far call to the scroll). Original text of the method: P3.2 t4:p32-sel-isr (R1, G1, PLAN 1.8; the method of t4:p31-sel-isr): the REAL frame interrupt (m.cpu.irq(), now with the native-key sampling that selects $20-$23 and puts $27 back), a native key held so the
// sampling runs, is injected at instruction boundaries of a scrolling 31-character PRINT, an INVERT and a CLS: the picture, the cell records and $27 equal the run without interrupts. Injected at EVERY
// boundary whose next instruction is a select or an access of the pair (in/out ($2F), out ($27), outi/inir/otir) and every boundary inside the gate (GATE_START-GATE_END), and at every floor(N/400)th other
// boundary. G1: no instruction run by the interrupt is in the gate. Control: a MUTANT ISR (NK_SAMPLE's restore `ld a,b / out ($27),a` replaced by three NOPs, patched in the HOME bytes) leaves $27 = $23, and
// at the boundaries between a select and its access the driver must then go wrong: the end state must DIFFER at some of them (else the method proves nothing).
// The gate and storage proofs with the real interrupt are t4:p22-gate-irq and t4:p24-sel-isr (they rerun in the same suite run, the harness having changed).
import { pathToFileURL } from 'node:url';
import { textKit, chipWide, chipState, chipColour, selected, nativeKey, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

// RUNBOOK 12.4 (P6.2b step 1): the unit is split by operation into the shards below, which run side by side under --jobs. Each operation (its base pass, injections and control) is in exactly one shard, so the shards together run exactly the cases the single unit ran; the assertions, the mutant ISR and the control are unchanged. Proof: docs/parts/P6.2b.md 'Step 1: test split'.
const SHARDS = {
  'p33-sel-isr-mode6': [0],
  'p33-sel-isr-palette': [1],
  'p33-sel-isr-wideprint': [2],
  'p33-sel-isr-editor': [3],
  'p33-sel-isr-statusbar': [4],
};
const NOPS = 5;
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
  const STUB = 0xF940, STUB2 = 0xF950, STUB3 = 0xF960, STUB4 = 0xF970, STUB5 = 0xF980;
  const OPS = [
    ['MODE 6 switch', (K) => { K.call(STUB, { a: 6 }, { iff: 1 }); }, 1, () => {}],
    ['PALETTE 7,1,2,3', (K) => { K.call(STUB2, { b: 7, c: 1, d: 2, e: 3 }, { iff: 1 }); }, 1, () => {}],
    ['wide print with a scroll in mode 4', (K, m) => { poke(m, K.STR, [...Buffer.from('0123456789ABCDEFGHIJ', 'latin1'), 0]); K.call(STUB3, { h: K.STR >> 8, l: K.STR & 255, b: 23, c: 55, a: 0x38, d: 0 }, { iff: 1 }); }, 1, (K, m) => { K.call(STUB, { a: 4 }); }],
    // code review L10: the editor return with a dirty palette (B4_SETMODE: switch back, clear, B4_PALRESET with about 800 data writes; the pair boundaries inside the palette loop are sampled, every 4th (P3.6: was 24) and the signature covers all 256 palette entries (was 12)) and the wide status bar (B4_STATUS_W)
    ['editor return from mode 5 with a dirty palette', (K) => { K.call(STUB4, {}, { iff: 1 }); }, 1, (K, m) => { K.call(STUB, { a: 5 }); K.call(STUB2, { b: 3, c: 1, d: 2, e: 3 }); K.call(STUB2, { b: 9, c: 200, d: 100, e: 50 }); }, 4],
    ['wide status bar in mode 6', (K, m) => { K.call(STUB5, { h: K.STR >> 8, l: K.STR & 255 }, { iff: 1 }); }, 1, (K, m) => { poke(m, K.STR, [...Buffer.from('ERROR', 'latin1'), 0]); K.call(STUB, { a: 6 }); }],
  ];
  const fresh = (leave, setup) => {
    const m = leave ? ctx.machine('full', { images: 'build', home: mutant, invariant: { off: 'the control runs a mutant ISR (the HOME bytes are patched) that leaves $27 changed on purpose: the driver then writes the wrong register, which may show a command bank' } }) : ctx.machine('full', { images: 'build' });
    const K = textKit(m, S); K.boot(); const fc = (at, bank, e) => poke(m, at, [0xCD, S('FARCALL') & 255, S('FARCALL') >> 8, bank, e & 255, e >> 8, 0xC9]); fc(STUB, 4, S('B4_E_MODE')); fc(STUB2, 5, S('B5_E_PALETTE')); fc(STUB3, 5, S('B5_E_PRINT')); fc(STUB4, 4, S('B4_E_SETMODE')); fc(STUB5, 4, S('B4_E_STATUS')); K.put('BEFORE', 5, 5, 0x38); setup && setup(K, m); nativeKey(m, 3, true); return { m, K };
  };
  const sig = (m) => { const w = chipWide(m), st = chipState(m); let h = st.mode * 7 + st.link * 3 + st.regset; for (let y = 0; y < w.shape.height; y += 3) for (let x = 0; x < w.shape.width; x += 3) h = (h * 31 + w.pixel(x, y)) >>> 0; for (let n = 0; n < 256; n++) for (const v of chipColour(m, n)) h = (h * 31 + v) >>> 0; return `${h}:$27=${selected(m)}`; };
  const isPair = (b0, b1) => (b0 === 0xDB && b1 === 0x2F) || (b0 === 0xD3 && (b1 === 0x2F || b1 === 0x27)) || (b0 === 0xED && (b1 === 0xA3 || b1 === 0xB2 || b1 === 0xB3 || b1 === 0xA2));   // P3.6 code review L4: ED B0 (LDIR) is a memory instruction, not a port access: counting it let the attribute-copy clear fill the control samples
  const byteAt = (pc) => (pc < 0x2000 ? home[pc] : bank[pc - 0x2000]), byteAt5 = (pc) => (pc < 0x2000 ? home[pc] : bank5[pc - 0x2000]);
  let gateRun = 0;
  if (OPS.length !== NOPS) throw new Error('NOPS is out of date');
  for (const [name, op, stride, setup, mustStep = 1] of OPS.filter((_, i) => SHARDS[id].includes(i))) {
    const sites = [];
    const pass = (at, leave) => {
      const { m, K } = fresh(leave, setup); let k = 0, injected = false;
      const st = m.cpu.state;
      const each = (n, pc) => {
        if (pc >= 0x4000) return;
        if (at < 0 && !leave) sites.push(pc);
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
    // P3.6: at most 4 control sites per distinct PC (a repeated port-instruction loop, e.g. the palette reset, would otherwise fill the 40 samples); LDIR is no longer counted as a pair (code review L4)
    const perPc = new Map(), mustL = [...must].filter((i) => !(sites[i] >= GS && sites[i] < GE)).filter((i) => { const c = perPc.get(sites[i]) ?? 0; perPc.set(sites[i], c + 1); return c < 4; }), mstep = Math.max(1, Math.floor(mustL.length / 40));   // P3.3: spread over the whole operation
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
