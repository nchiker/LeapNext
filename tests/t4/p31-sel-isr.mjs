// P3.1 t4:p31-sel-isr (R1, PLAN 1.8; the method of t4:p24-sel-isr): an interrupt at instruction boundaries of a scrolling 31-character PRINT, an INVERT and a CLS, and (P4.7a) of the editor's mode-4 paths. The ISR is the real one (m.cpu.irq());
// at its RETI a helper changes register select $27 and, in mode 'restore', puts it back (what an R1-keeping ISR does): the picture and the records equal the run without interrupts. Control (mode 'leave'):
// at the boundaries between a select and its access the driver reads or writes the wrong register and the end state must DIFFER at some of them (else the method proves nothing).
// Passes are not replays of one another in time (the ISR's own time moves the engine), so the signature is the end state only, and the last few boundaries may fall after the end (counted).
import { pathToFileURL } from 'node:url';
import { textKit, chipPicture, chipRecord, selDisturb, poke, chipState, chipWide, selected } from '../../tools/machine.mjs';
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

export default async function run(ctx) {
  const bad = [], notes = [], S = (n) => ctx.sym('build-home', n);
  const home = ctx.file('out/build/leapnext-0.rom'), bank = ctx.file('out/build/banks/4/bank.bin');
  const OPS = [
    ['31-character PRINT with a scroll', (K) => { K.put('0123456789ABCDEFGHIJKLMNOPQRSTU', 23, 0, 0x16); }, 1],
    ['INVERT', (K) => { K.call('GFX_INVERT_ATTR', { b: 4, c: 4 }, { iff: 1 }); }, 1],
    ['CLS', (K) => { K.call('GFX_CLS_ATTR', { a: 0x2D }, { iff: 1 }); }, 23],
  ];
  const fresh = (leave, wide) => { const m = ctx.machine('full', leave ? { images: 'build', invariant: { off: 'the control leaves $27 changed on purpose: the driver then writes the wrong register, which may show a command bank' }, fence: { off: 'the control leaves $27 changed between the gate\'s select of $32 and its write: the bank is not switched and the bank-4 entry address runs HOME, on purpose' } } : { images: 'build' }), K = textKit(m, S); K.boot(); if (wide) wideSetup(K, m); else { K.progScreen(); K.put('BEFORE', 5, 5, 0x38); } return { m, K }; };
  const sig = (m) => { const img = chipPicture(m); let h = 0; for (let i = 0; i < img.length; i++) h = (h * 31 + img[i]) >>> 0; const r = []; for (let c = 0; c < 32; c++) r.push(chipRecord(m, 23, c).paper); return `${h}:${img.purity}:${r.join('')}`; };
  for (const [name, op, stride, wide] of [...OPS, ...WIDE_OPS.map((o) => [...o, true])]) {
    const sites = [];
    const pass = (at, mode) => {
      const { m, K } = fresh(mode === 'leave', wide); let k = 0, injected = false;
      const st = m.cpu.state, orig = K.call;
      const wrap = (inner) => { const each = (n, pc) => {
        if (pc >= 0x4000) return;
        if (sites && at < 0) sites.push(pc);
        if (k++ !== at || injected) return;
        injected = true; const sp0 = st.sp;
        if (!m.cpu.irq()) { injected = false; return; }
        let guard = 0; do { m.stepInstruction(); if (++guard > 20000) throw new Error('the ISR did not return'); } while (st.sp < sp0);
        selDisturb(m, mode);
      }; return each; };
      const K2 = { ...K, call: (e, r, o = {}) => K.call(e, r, { ...o, iff: 1, each: wrap() }), put: (t, row, col, a, ov) => K.put(t, row, col, a, ov, { iff: 1, each: wrap() }) };
      op(K2, m);
      const s = wide ? wideSig(m) : sig(m); ctx.release(m);   // the machine is done: checked and freed, so the hundreds of passes do not pile up
      return { s, injected };
    };
    const base = pass(-1, 'restore'), N = sites.length;
    let diff = 0, hit = 0, first = null;
    for (let at = 0; at < N; at += stride === 1 ? Math.max(1, Math.floor(N / 400)) : stride) {
      const r = pass(at, 'restore'); if (r.injected) hit++;
      if (r.s !== base.s) { diff++; first ??= `at ${at} ($${sites[at]?.toString(16)})`; }
    }
    if (diff) bad.push(`${name}: ${diff} boundaries changed the end state with a restoring handler; first ${first}`);
    if (hit < 20) bad.push(`${name}: only ${hit} boundaries were reached`);
    // control: leave $27 changed between a select and its access (the next instruction is in a,($2F) / out ($2F),a / outi / inir)
    let tried = 0, differs = 0;
    for (let at = 0; at < N && tried < 40; at++) {
      const pc = sites[at], b0 = pc < 0x2000 ? home[pc] : bank[pc - 0x2000], b1 = pc < 0x2000 ? home[pc + 1] : bank[pc - 0x2000 + 1];
      if (!((b0 === 0xDB && b1 === 0x2F) || (b0 === 0xD3 && b1 === 0x2F) || (b0 === 0xED && (b1 === 0xA3 || b1 === 0xB2 || b1 === 0xB3)))) continue;
      tried++; let s; try { s = pass(at, 'leave').s; } catch { s = 'hang'; }
      if (s !== base.s) differs++;
    }
    if (tried === 0 || differs === 0) bad.push(`${name} control: a handler that leaves $27 changed made no difference at ${tried} select/access boundaries (the method proves nothing)`);
    notes.push(`${name}: ${N} boundaries, ${hit} sampled and reached, all equal the run without interrupts with a restoring handler; control: leaving $27 changed breaks ${differs} of ${tried}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't4:p31-sel-isr');
