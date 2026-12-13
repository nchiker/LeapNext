// P4.3 t2:p43-fill-restore (docs/parts/P4.3.md 8.1, plan review R2): FILL puts the window pair back through the slot-0 mappers. A mode-2 FILL (normal end, full screen) and a BREAK after 40 seed pops, on a machine with the windows
// as the ROM has them: after the statement slots 2 and 3 show what WIN_POOL_LO/HI say (stock $FF while WIN_LIVE is 0, F-6/F-7 from P4.3b), the shadows WIN_SH agree with the slot registers, and the bytes of $4000-$9FFF as the CPU
// sees them (pool, segment 2, bytecode) are the same at FILL's entry and on its return (SHA-256). The control: the same check on a machine whose slot 3 was set to the wrong bank (the pre-P4.3 `ld e,$FF` restore) fails.
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { textKit, peek, w16, typeKeys, runUntil, slotState, watchFetches, showSlot, doorCounts } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const sha = (u8) => createHash('sha256').update(u8).digest('hex').slice(0, 16);
  const kit = () => {
    const m = ctx.machine('full', { images: 'build' }), SY = ctx.syms('build-exrom', 'build-home'), S = (x) => SY.get(x), K = textKit(m, S); K.boot();
    const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 600_000_000 }); if (runUntil(m, [iok], { maxInstr: 900_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
    return { m, S, SY, iok, type };
  };
  const state = (k) => { const { m, S } = k, sl = slotState(m).slots, ram = m.memory.ram; return { sl, sh: [0, 1, 2].map((i) => ram[S('WIN_SH') + i]), lo: ram[S('WIN_POOL_LO')], hi: ram[S('WIN_POOL_HI')], cd: ram[S('WIN_CODE')] }; };
  const verdict = (k, tag) => {
    const s = state(k), why = [];
    if (s.sl[2] !== s.lo || s.sl[3] !== s.hi || s.sl[4] !== s.cd) why.push(`slots 2,3,4 = ${s.sl.slice(2, 5).join(',')} but the cells say ${s.lo},${s.hi},${s.cd}`);
    if (s.sh.join() !== s.sl.slice(2, 5).join()) why.push(`shadows ${s.sh.join(',')} disagree with the registers ${s.sl.slice(2, 5).join(',')}`);
    return why.map((w) => `${tag}: ${w}`);
  };
  const B5 = ctx.syms('file:out/build/banks/5/bank.sym');
  // P4.4: HOME chunk 1 has code at bank 5's addresses, so a watch counts only while bank 5 is shown.
  const watch5 = (m, addrs, fn) => watchFetches(m, addrs, () => { if (doorCounts(m).command === 5) fn(); });
  for (const mode of ['normal', 'break']) {
    const k = kit(), { m } = k;
    ['NEW', 'MODE 2', 'INK 0', 'PAPER 7', 'CLS', 'CIRCLE 120,90,70', 'INK 5', 'FILL 120,90', 'INPUT a$'].forEach((l) => k.type(l));
    let h0 = null, h1 = null, entered = 0, pops = 0, fired = false;
    watch5(m, [B5.get('B5_FILL')], () => {
      if (entered++) return;
      h0 = sha(peek(m, 0x4000, 0x6000));
      const ret = w16(m, m.cpu.state.sp);
      watchFetches(m, [ret], () => { if (h1 === null) h1 = sha(peek(m, 0x4000, 0x6000)); });
    });
    if (mode === 'break') watch5(m, [B5.get('F5_POP')], () => { if (++pops === 40 && !fired) { fired = true; m.memory.ram[k.S('VM_HALTED')] = 1; } });
    typeKeys(m, k.SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 900_000_000 }); runUntil(m, [k.iok], { maxInstr: 900_000_000 });
    if (!entered) bad.push(`${mode}: FILL never ran`);
    if (mode === 'break' && !fired) bad.push('break: the fill made fewer than 40 pops');
    if (h1 === null) bad.push(`${mode}: FILL did not return to a watched address`);
    else if (h0 !== h1) bad.push(`${mode}: the pool/segment/bytecode view changed across FILL (${h0} -> ${h1})`);
    bad.push(...verdict(k, mode));
    if (mode === 'normal') {   // the control: the wrong restore (slot 3 left at another bank) must fail the check
      const st = state(k); showSlot(m, 3, st.hi === 0xFF ? 0x20 : 0xFF);
      m.memory.ram[k.S('WIN_SH') + 1] = st.hi === 0xFF ? 0x20 : 0xFF;
      if (verdict(k, 'control').length === 0) bad.push('control: a wrongly restored slot 3 was not detected');
      showSlot(m, 3, st.hi); m.memory.ram[k.S('WIN_SH') + 1] = st.hi;   // put it back: the invariant at the end of the unit
    }
    notes.push(`${mode}: slots ${state(k).sl.slice(2, 5).join(',')}, cells ${state(k).lo},${state(k).hi},${state(k).cd}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `FILL normal end and BREAK: windows back as the cells say, shadows agree, the $4000-$9FFF view is unchanged across the statement; control fails as it should (${notes.join('; ')})` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p43-fill-restore');
