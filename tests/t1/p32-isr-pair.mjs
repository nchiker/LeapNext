// P3.2 t1:p32-isr-pair (R1, PLAN 1.8; docs/parts/P3.2.md section 4): the frame interrupt's key sampling uses the register pair $27/$2F and puts $27 back. KBD_ISR_TICK is run with $27 = each of
// 0, $52, $C1, $32, $FF (and a mapped native key held, so the sampling runs), and then with the part absent (NK_PRESENT = 0). Checked from the register traffic (isrTrace) and the machine:
//   - $27 is the same after the routine as before, and AF, BC, DE, HL are preserved;
//   - the first access is a READ of $27, then the selects are exactly $20, $21, $22, $23 (each followed by one read of $2F), then the saved value is written back last;
//   - no write to $2F (so no write to $32, $45, $4A or any chip register), and no select of $32, $4A, $45 or $50-$57;
//   - no write to stock screen memory ($4000-$5AFF: the P3.1 hold rule: a write while $45 is not 9 would be a drawn write);
//   - with NK_PRESENT = 0: no port access at all.
// A mutant with the restore removed (NK_SAMPLE's `ld a,b / out ($27),a`, patched in the HOME bytes) must FAIL this unit (the tooling check of the note: tools of scratch m32/restore).
import { pathToFileURL } from 'node:url';
import { textKit, isrTrace, chipSelect, selected, nativeKey, peek, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [];
  const m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const st = m.cpu.state, screen = () => Buffer.from(peek(m, 0x4000, 0x1B00)).toString('hex');
  nativeKey(m, 3, true);                                   // DOWN held: NK_ANY will be non-zero
  const REGS = { f: 0x45, a: 0x12, b: 0x34, c: 0x56, d: 0x78, e: 0x9A, h: 0xBC, l: 0xDE };
  const before = (reg) => {
    chipSelect(m, reg);
    const scr0 = screen(), tr = isrTrace(m);
    const r = K.call('KBD_ISR_TICK', { ...REGS });
    tr.stop();
    return { tr, r, scr0, scr1: screen() };
  };
  for (const reg of [0x00, 0x52, 0xC1, 0x32, 0xFF, 0x12, 0x13, 0x14]) {   // P4.3 code review L4: $12-$14 (the slot registers the mappers select) added
    const { tr, r, scr0, scr1 } = before(reg), tag = `$27=$${reg.toString(16)}`;
    if (selected(m) !== reg) bad.push(`${tag}: $27 is $${selected(m).toString(16)} after the ISR`);
    for (const k of Object.keys(REGS)) if (r[k] !== REGS[k]) bad.push(`${tag}: register ${k} is $${r[k].toString(16)} after the ISR, was $${REGS[k].toString(16)}`);
    const ev = tr.ev, selW = ev.filter((e) => e.w && e.port === 0x27).map((e) => e.v);
    if (!(ev[0] && !ev[0].w && ev[0].port === 0x27)) bad.push(`${tag}: the first access is not a read of $27`);
    if (JSON.stringify(selW) !== JSON.stringify([0x20, 0x21, 0x22, 0x23, reg])) bad.push(`${tag}: $27 writes ${JSON.stringify(selW.map((v) => '$' + v.toString(16)))}, wanted $20 $21 $22 $23 then $${reg.toString(16)}`);
    const dataW = ev.filter((e) => e.w && e.port === 0x2F);
    if (dataW.length) bad.push(`${tag}: ${dataW.length} write(s) to $2F (register $${dataW[0].sel.toString(16)})`);
    const dataR = ev.filter((e) => !e.w && e.port === 0x2F).map((e) => e.sel);
    if (JSON.stringify(dataR) !== JSON.stringify([0x20, 0x21, 0x22, 0x23])) bad.push(`${tag}: $2F reads of registers ${JSON.stringify(dataR)}, wanted $20-$23`);
    if (ev[ev.length - 1]?.w !== 1 || ev[ev.length - 1]?.port !== 0x27 || ev[ev.length - 1]?.v !== reg) bad.push(`${tag}: the last access is not the write that puts $27 back`);
    if (scr0 !== scr1) bad.push(`${tag}: the ISR wrote stock screen memory ($4000-$5AFF)`);
    if (peek(m, S('NK_ANY'))[0] === 0) bad.push(`${tag}: NK_ANY is 0 with DOWN held`);
  }
  // P3.2 code review L4: the stack depth. Held native key, first sighting and later ticks: KBD_ISR_TICK called 60 times with DOWN held (debounce, latch and repeat all run): the deepest point is 14 B counting the return address the interrupt pushes (4 pushes 8 + return 2 + NK_KSCAN 2 + IO_KEY_SCAN_ALL 2), the same as Leap's. (The code review said 16; the measurement and the static count give 14.)
  let depth = 0;
  for (let i = 0; i < 60; i++) { depth = Math.max(depth, 0xFEFE + 2 - K.call('KBD_ISR_TICK', { ...REGS }).minSp); }
  if (depth > 14) bad.push(`the ISR key path uses ${depth} B of stack including the return address, wanted at most 14`);
  notes.push(`ISR stack depth ${depth} B (return address included; limit 14, Leap 14)`);
  notes.push('KBD_ISR_TICK with $27 = $00 $52 $C1 $32 $FF: $27 and AF BC DE HL as before; accesses = read $27, selects $20-$23 each read once, write $27 back; no $2F write; no stock screen write');
  // part absent
  nativeKey(m, 3, false); poke(m, S('NK_PRESENT'), [0]); poke(m, S('NK_ANY'), [0]); chipSelect(m, 0x52);
  const tr = isrTrace(m); K.call('KBD_ISR_TICK', { ...REGS }); tr.stop();
  if (tr.ev.length) bad.push(`part absent: ${tr.ev.length} chip port access(es) in the ISR`);
  notes.push('NK_PRESENT = 0: no port access at all');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p32-isr-pair');
