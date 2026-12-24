// P12.7 t4:p127-sel-isr (the method of t4:p33-sel-isr, same control): the REAL frame interrupt injected while a string is printed in a window: between the $53 write and the letters, at every
// select or access of the register pair and every gate boundary (and every floor(N/400)th other): the picture, $53, $27, the window's record and the position returned equal the run without interrupts.
// G1: no instruction run by the interrupt is in the gate. Control: the MUTANT ISR (NK_SAMPLE's restore of $27 replaced by NOPs) must break it at some select/access boundary.
import { pathToFileURL } from 'node:url';
import { textKit, chipWide, chipReg, selected, nativeKey, poke, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [], S = (n) => ctx.sym('build-home', n);
  const home = ctx.file('out/build/leapnext-0.rom'), bank5 = ctx.file('out/build/banks/5/bank.bin');
  const GS = S('GATE_START'), GE = S('GATE_END'), NKS = S('NK_SAMPLE');
  // the mutant HOME: the restore (ld a,b = $78; out ($27),a = $D3 $27 just before the ret at the end of NK_SAMPLE) replaced by NOPs
  const mutant = ctx.derived(home); let at = -1;
  for (let i = NKS; i < NKS + 120; i++) if (mutant[i] === 0x78 && mutant[i + 1] === 0xD3 && mutant[i + 2] === 0x27 && mutant[i + 3] === 0xC9) at = i;
  if (at < 0) throw new Error('the restore sequence was not found in NK_SAMPLE');
  mutant[at] = mutant[at + 1] = mutant[at + 2] = 0;
  const STUB = 0xF940, STUB2 = 0xF950;
  const S5 = S('S5_A0');
  // WINDOW 1, 2, 2, 6, 3 and WINDOW 1 (bank 5's own entry), then a string of 40 letters in it: wraps and scrolls inside command 3
  const win = (K, m, fn, vals) => { poke(m, S5, vals.flatMap((v) => [v & 255, v >> 8])); K.call(STUB, { a: fn }); };
  const OPS = [
    ['a string in a window', (K, m) => { poke(m, K.STR, [...Buffer.from('abcdefghijklmnopqrstuvwxyz0123456789ABCD', 'latin1'), 0]); const r = K.call(STUB2, { h: K.STR >> 8, l: K.STR & 255, b: 0, c: 0, a: 0x38, d: 0 }, { iff: 1 }); K.ret = [r.b, r.c]; }, 1, (K, m) => { win(K, m, 5, [1, 2, 2, 6, 3]); win(K, m, 1, [1]); }],
  ];
  const fresh = (leave, setup) => {
    const m = leave ? ctx.machine('full', { images: 'build', home: mutant, invariant: { off: 'the control runs a mutant ISR (the HOME bytes are patched) that leaves $27 changed on purpose: the driver then writes the wrong register, which may show a command bank' } }) : ctx.machine('full', { images: 'build' });
    const K = textKit(m, S); K.boot(); const fc = (at, bank, e) => poke(m, at, [0xCD, S('FARCALL') & 255, S('FARCALL') >> 8, bank, e & 255, e >> 8, 0xC9]); fc(STUB, 5, S('B5_E_WIN')); fc(STUB2, 5, S('B5_E_PRINT')); K.put('BEFORE', 8, 5, 0x38); setup && setup(K, m); nativeKey(m, 3, true); return { m, K };
  };
  const sig = (m, K) => { const w = chipWide(m); let h = w.mode; for (let y = 0; y < w.shape.height; y++) for (let x = 0; x < w.shape.width; x += 1) h = (h * 31 + w.pixel(x, y)) >>> 0; for (const v of m.added.video.windowRecord(2)) h = (h * 31 + v) >>> 0; return `${h}:$27=${selected(m)}:$53=${chipReg(m, 0x53)}:${K.ret}`; };
  const isPair = (b0, b1) => (b0 === 0xDB && b1 === 0x2F) || (b0 === 0xD3 && (b1 === 0x2F || b1 === 0x27)) || (b0 === 0xED && (b1 === 0xA3 || b1 === 0xB2 || b1 === 0xB3 || b1 === 0xA2));   // P3.6 code review L4: ED B0 (LDIR) is a memory instruction, not a port access: counting it let the attribute-copy clear fill the control samples
  const byteAt5 = (pc) => (pc < 0x2000 ? home[pc] : bank5[pc - 0x2000]);
  let gateRun = 0;
  for (const [name, op, stride, setup, mustStep = 1] of OPS) {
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
      const K2 = { ...K, get STR() { return K.STR; }, call: (e, r, o = {}) => K.call(e, r, { ...o, iff: 1, each }), put: (t, row, col, a, ov) => K.put(t, row, col, a, ov, { iff: 1, each }) };
      op(K2, m);
      const s = sig(m, K2); ctx.release(m);   // the machine is done: checked and freed, so the hundreds of passes do not pile up
      return { s, injected };
    };
    const base = pass(-1, false), N = sites.length;
    const step = stride === 1 ? Math.max(1, Math.floor(N / 400)) : stride;
    const must = new Set();
    for (let i = 0; i < N; i++) { const pc = sites[i]; if ((pc >= GS && pc < GE) || ((isPair(byteAt5(pc), byteAt5(pc + 1))) && i % mustStep === 0)) must.add(i); }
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

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't4:p127-sel-isr');
