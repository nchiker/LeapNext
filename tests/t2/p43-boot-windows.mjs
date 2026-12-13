// P4.3 t2:p43-boot-windows (docs/parts/P4.3.md 8.1, plan review Q-B): the cold start. (1) on a 512K machine with every added bank pre-filled $A5 (banks survive a Reset on the hardware), after the boot slots 2, 3, 4 show F-6, F-7, F-8
// (F = banks fitted: $18 reads 64), WIN_SH agrees with the registers and the cells hold those banks, WIN_FIT = 64; segment 2 + pool (`$4000-$7FFF`) and the bytecode (`$8000-$9FFF`) read zero as the CPU sees them (the second cold
// clear covers the three windows); the shim's copy bank (F-1) and FILL's four banks (F-2 .. F-5) are not disturbed (the pre-fill is still there in F-2..F-5). (2) a machine with fewer than 64 banks (plus-128k) halts at WIN_HALT
// (interrupts off, HALT) with no window mapped: the 512K floor (OD19). It draws the refusal screen first (P4.5, t2:p45-refusal).
import { pathToFileURL } from 'node:url';
import { runUntil, peek, slotState, poisonAddedRam, bankBytes } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), iok = S('IO_READ_KEY');
  const m = ctx.machine('full', { images: 'build' });
  poisonAddedRam(m, 0xA5);
  if (runUntil(m, [iok], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('the 512K machine did not reach IO_READ_KEY');
  const F = m.memory.ram[S('WIN_FIT')], sl = slotState(m).slots, cells = [S('WIN_POOL_LO'), S('WIN_POOL_HI'), S('WIN_CODE')].map((a) => m.memory.ram[a]), sh = [0, 1, 2].map((k) => m.memory.ram[S('WIN_SH') + k]);
  if (F !== 64) bad.push(`WIN_FIT is ${F}, wanted 64 (512K)`);
  const want = [F - 6, F - 7, F - 8];
  if (sl.slice(2, 5).join() !== want.join()) bad.push(`slots 2,3,4 show ${sl.slice(2, 5).join(',')}, wanted F-6,F-7,F-8 = ${want.join(',')}`);
  if (cells.join() !== want.join()) bad.push(`the cells hold ${cells.join(',')}, wanted ${want.join(',')}`);
  if (sh.join() !== want.join()) bad.push(`the shadows hold ${sh.join(',')}, wanted ${want.join(',')}`);
  const view = peek(m, 0x4000, 0x6000);   // segment 2 + pool + bytecode, as the CPU sees them
  const dirty = view.findIndex((v) => v !== 0);
  if (dirty >= 0) bad.push(`the windows are not clear after the boot: $${(0x4000 + dirty).toString(16)} holds $${view[dirty].toString(16)}`);
  for (let b = F - 5; b <= F - 2; b++) { const bytes = bankBytes(m, b); if (bytes.some((v) => v !== 0xA5)) bad.push(`FILL's bank F-${F - b} (${b}) was disturbed by the boot`); }
  // (2) the 512K floor
  const s = ctx.machine('full', { images: 'build', memory: 'plus-128k', invariant: { off: 'a machine below the 512K floor halts in WIN_BOOT, before WIN_FIT is set' } });
  const r = runUntil(s, [iok], { maxInstr: 5_000_000 });
  const st = s.cpu.state, hl = S('WIN_HALT');
  if (r.status === 'HIT') bad.push('the 128K machine reached the key wait: no halt below 64 banks');
  else if (!st.halted || st.pc < hl + 5 || st.pc > hl + 8) bad.push(`the 128K machine is at $${st.pc.toString(16)}, not in WIN_HALT $${hl.toString(16)}`);
  if (slotState(s).slots.slice(2, 5).some((v) => v !== 0xFF)) bad.push('the 128K machine has a window mapped');
  if (s.memory.ram[S('WIN_FIT')] !== 0) bad.push('the 128K machine set WIN_FIT');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `512K machine with every bank pre-filled $A5: slots 2,3,4 = ${want.join(',')} = F-6,F-7,F-8 (F=${F}), shadows and cells agree, $4000-$9FFF reads zero as the CPU sees it, FILL's banks F-2..F-5 untouched; a 128K machine halts in WIN_HALT with no window mapped` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p43-boot-windows');
