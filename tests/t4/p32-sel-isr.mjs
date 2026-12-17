// P3.2 t4:p32-sel-isr (R1, G1, PLAN 1.8; the method of t4:p31-sel-isr): the REAL frame interrupt (m.cpu.irq(), now with the native-key sampling that selects $20-$23 and puts $27 back), a native key held so the
// sampling runs, is injected at instruction boundaries of a scrolling 31-character PRINT, an INVERT and a CLS (and, P4.7a, the editor's mode-4 paths): the picture, the cell records and $27 equal the run without interrupts. Injected at EVERY
// boundary whose next instruction is a select or an access of the pair (in/out ($2F), out ($27), outi/inir/otir) and every boundary inside the gate (GATE_START-GATE_END), and at every floor(N/400)th other
// boundary. G1: no instruction run by the interrupt is in the gate. Control: a MUTANT ISR (NK_SAMPLE's restore `ld a,b / out ($27),a` replaced by three NOPs, patched in the HOME bytes) leaves $27 = $23, and
// at the boundaries between a select and its access the driver must then go wrong: the end state must DIFFER at some of them (else the method proves nothing).
// The gate and storage proofs with the real interrupt are t4:p22-gate-irq and t4:p24-sel-isr (they rerun in the same suite run, the harness having changed).
import { pathToFileURL } from 'node:url';
import { textKit, chipPicture, chipRecord, selected, nativeKey, poke, chipState, chipWide } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

// P4.7a code review M2: the editor's mode-4 drawing paths. They run on the editor's own screen (after boot, no progScreen), at columns 32-63 where a column matters.
// Signed with the whole 512 x 192 picture and the 64 x 24 cell records (chipPicture is strict in mode 4: it has no 32-column reading of this screen).
const STUB = 0xF980;                                                        // rst $30 / DB 4 / DW B4_E_ED_ROW ($3FF9) / ret
const text = (K, m, s) => { poke(m, K.STR, [...Buffer.from(s, 'latin1'), 0]); return { h: K.STR >> 8, l: K.STR & 255 }; };
const edRow = (K, m, s, row, o) => K.call(STUB, { ...text(K, m, s), b: row, c: s.length, d: 0, e: 0 }, o);
// the screen the cases start from: text at columns 32-63 of rows 5 and 6, the cursor at 5,41
function wideSetup(K, m) {
  if (chipState(m).mode !== 4) throw new Error(`wideSetup: chip mode ${chipState(m).mode}, not the editor's 4`);
  poke(m, STUB, [0xF7, 4, 0xF9, 0x3F, 0xC9]);
  const half = ' '.repeat(32) + 'abcdefghijklmnopqrstuvwxyz012345';
  edRow(K, m, half, 5); edRow(K, m, half, 6);
  K.call('GFX_INVERT_ATTR', { b: 5, c: 41 });
}
// [name, op(K, m), stride]; op's calls go through the unit's wrapped K (interrupts on, a hook before every instruction)
const WIDE_OPS = [
  ['mode 4 INVERT', (K) => { K.call('GFX_INVERT_ATTR', { b: 5, c: 40 }, { iff: 1 }); }, 1],
  ['mode 4 CELL_DEFAULT', (K) => { K.call('GFX_CELL_DEFAULT', { b: 5, c: 41 }, { iff: 1 }); }, 1],
  ['mode 4 CLEAR_ROW', (K) => { K.call('GFX_CLEAR_ROW', { b: 6 }, { iff: 1 }); }, 1],
  ['mode 4 STATUS_BAR', (K, m) => { K.call('GFX_STATUS_BAR', text(K, m, 'LINE 12/34'), { iff: 1 }); }, 1],
  ['mode 4 ED_ROW at columns 32-63', (K, m) => { edRow(K, m, ' '.repeat(32) + 'QRSTUVWXYZ0123456789+-*/=<>;:,.?', 7, { iff: 1 }); }, 1],
];
function wideSig(m) {
  chipWide(m);                                                          // draws the pending marks
  const v = m.added.video;
  const base = v.drawn * 196608; let h = 0;
  for (let i = 0; i < 512 * 192; i++) h = (h * 31 + v.ram[base + i]) >>> 0;
  let a = 0;
  for (let i = 0; i < 64 * 24; i++) { const r = v.record(i); a = (((a * 31 + r.ink) * 31 + r.paper) * 31 + r.flags) >>> 0; }
  return `${v.mode}:${h}:${a}:$27=${selected(m)}`;
}

// RUNBOOK 12.4 (P6.2b step 1): the unit is split by operation into the shards below, which run side by side under --jobs. Each operation (its base pass, injections and control) is in exactly one shard, so the shards together run exactly the cases the single unit ran; the assertions, the mutant ISR and the control are unchanged. Proof: docs/parts/P6.2b.md 'Step 1: test split'.
const SHARDS = {
  'p32-sel-isr-print': [0],
  'p32-sel-isr-invert-cls': [1, 2],
  'p32-sel-isr-mode4-cells': [3, 4, 5],
  'p32-sel-isr-mode4-status': [6],
  'p32-sel-isr-mode4-edrow': [7],
};
const NOPS = 8;
{ const all = Object.values(SHARDS).flat().sort((a, b) => a - b); if (all.length !== NOPS || all.some((v, i) => v !== i)) throw new Error('the shards do not cover every operation exactly once'); }
export function cases() { return Object.keys(SHARDS); }

export async function run(ctx, id) {
  const bad = [], notes = [], S = (n) => ctx.sym('build-home', n);
  const home = ctx.file('out/build/leapnext-0.rom'), bank = ctx.file('out/build/banks/4/bank.bin');
  const GS = S('GATE_START'), GE = S('GATE_END'), NKS = S('NK_SAMPLE');
  // the mutant HOME: the restore (ld a,b = $78; out ($27),a = $D3 $27 just before the ret at the end of NK_SAMPLE) replaced by NOPs
  const mutant = ctx.derived(home); let at = -1;
  for (let i = NKS; i < NKS + 120; i++) if (mutant[i] === 0x78 && mutant[i + 1] === 0xD3 && mutant[i + 2] === 0x27 && mutant[i + 3] === 0xC9) at = i;
  if (at < 0) throw new Error('the restore sequence was not found in NK_SAMPLE');
  mutant[at] = mutant[at + 1] = mutant[at + 2] = 0;
  const OPS = [
    ['31-character PRINT with a scroll', (K) => { K.put('0123456789ABCDEFGHIJKLMNOPQRSTU', 23, 0, 0x16); }, 1],
    ['INVERT', (K) => { K.call('GFX_INVERT_ATTR', { b: 4, c: 4 }, { iff: 1 }); }, 1],
    ['CLS', (K) => { K.call('GFX_CLS_ATTR', { a: 0x2D }, { iff: 1 }); }, 23],
  ];
  const fresh = (leave, wide) => {
    const m = leave ? ctx.machine('full', { images: 'build', home: mutant, invariant: { off: 'the control runs a mutant ISR (the HOME bytes are patched) that leaves $27 changed on purpose: the driver then writes the wrong register, which may show a command bank' } }) : ctx.machine('full', { images: 'build' });
    const K = textKit(m, S); K.boot(); if (wide) wideSetup(K, m); else { K.progScreen(); K.put('BEFORE', 5, 5, 0x38); } nativeKey(m, 3, true); return { m, K };
  };
  const sig = (m) => { const img = chipPicture(m); let h = 0; for (let i = 0; i < img.length; i++) h = (h * 31 + img[i]) >>> 0; const r = []; for (let c = 0; c < 32; c++) r.push(chipRecord(m, 23, c).paper); return `${h}:${img.purity}:${r.join('')}:$27=${selected(m)}`; };
  const isPair = (b0, b1) => (b0 === 0xDB && b1 === 0x2F) || (b0 === 0xD3 && (b1 === 0x2F || b1 === 0x27)) || (b0 === 0xED && (b1 === 0xA3 || b1 === 0xB2 || b1 === 0xB3 || b1 === 0xA2 || b1 === 0xB0));
  const byteAt = (pc) => (pc < 0x2000 ? home[pc] : bank[pc - 0x2000]);
  let gateRun = 0;
  const ALL = [...OPS, ...WIDE_OPS.map((o) => [...o, true])];
  if (ALL.length !== NOPS) throw new Error('NOPS is out of date');
  for (const [name, op, stride, wide] of ALL.filter((_, i) => SHARDS[id].includes(i))) {
    const sites = [];
    const pass = (at, leave) => {
      const { m, K } = fresh(leave, wide); let k = 0, injected = false;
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
      const s = wide ? wideSig(m) : sig(m); ctx.release(m);   // the machine is done: checked and freed, so the hundreds of passes do not pile up
      return { s, injected };
    };
    const base = pass(-1, false), N = sites.length;
    const step = stride === 1 ? Math.max(1, Math.floor(N / 400)) : stride;
    const must = new Set();
    for (let i = 0; i < N; i++) { const pc = sites[i]; if ((pc >= GS && pc < GE) || isPair(byteAt(pc), byteAt(pc + 1))) must.add(i); }
    const todo = [...new Set([...must, ...Array.from({ length: Math.ceil(N / step) }, (_, j) => j * step)])].sort((a, b) => a - b);
    let diff = 0, hit = 0, first = null;
    for (const at of todo) { const r = pass(at, false); if (r.injected) hit++; if (r.s !== base.s) { diff++; first ??= `at ${at} ($${sites[at]?.toString(16)})`; } }
    if (diff) bad.push(`${name}: ${diff} boundaries changed the end state with the real ISR; first ${first}`);
    if (hit < 20) bad.push(`${name}: only ${hit} boundaries were reached`);
    // control: the mutant ISR at the boundaries between a select and its access
    let tried = 0, differs = 0;
    for (const at of [...must].filter((i) => !(sites[i] >= GS && sites[i] < GE))) {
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
