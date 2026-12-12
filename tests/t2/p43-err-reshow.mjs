// P4.3 t2:p43-err-reshow (docs/parts/P4.3.md 8.1, plan review R4/M2): the error and BREAK path puts the windows back (PLAN 1.8 R6 step 3, WIN_RESHOW at the tail of CHIP_ERR_RESET, after the engine wait). Before each error a junk bank is put
// over slot 3 (and slot 4) by a fetch hook at CHIP_ERR_RESET's entry (the head of VM_ERR_COMMON), with the shadow left claiming what the slot showed before (so a mapper that trusted its shadow would skip the OUT). Cases: a run-time error 6 from the VM
// (a numeric overflow) and a subscript error. A BREAK of a running program does NOT pass CHIP_ERR_RESET or VM_ERR_COMMON (measured: the VM halts normally, hits 0), so the re-show has no BREAK case; FILL's own BREAK exit restores through MAP_Pn (`t2:p43-fill-restore`). The GATE_ERR entry reaches the same VM_ERR_COMMON -> CHIP_ERR_RESET tail: `t4:p24-r6-unwind` and `t4:p22-gate-exit` rerun by footprint cover its own steps. After each: slots 2,3,4 show the cells' banks, the shadows agree, PROG_END is unchanged
// (the program is kept). The control: with no re-show (the junk left in place) the same check fails.
import { pathToFileURL } from 'node:url';
import { textKit, w16, typeKeys, runUntil, runFrames, pressKeys, slotState, watchFetches, showSlot } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const kit = () => {
    const m = ctx.machine('full', { images: 'build' }), SY = ctx.syms('build-exrom', 'build-home'), S = (x) => SY.get(x), K = textKit(m, S); K.boot();
    const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 600_000_000 }); if (runUntil(m, [iok], { maxInstr: 900_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
    return { m, S, SY, iok, type };
  };
  const check = (k, tag) => {
    const { m, S } = k, sl = slotState(m).slots, ram = m.memory.ram, why = [];
    const cells = [ram[S('WIN_POOL_LO')], ram[S('WIN_POOL_HI')], ram[S('WIN_CODE')]], sh = [0, 1, 2].map((i) => ram[S('WIN_SH') + i]);
    if (sl.slice(2, 5).join() !== cells.join()) why.push(`slots 2,3,4 = ${sl.slice(2, 5).join(',')}, cells ${cells.join(',')}`);
    if (sh.join() !== sl.slice(2, 5).join()) why.push(`shadows ${sh.join(',')} vs registers ${sl.slice(2, 5).join(',')}`);
    return why.map((w) => `${tag}: ${w}`);
  };
  const JUNK3 = 0x30, JUNK4 = 0x31;
  const cases = [
    ['error 6', ['a = 1000000000', 'b = a * a * a * a', 'PRINT b * b'], null],
    ['error (subscript out of range)', ['DIM q(3)', 'q(9) = 1'], null],
  ];
  for (const [name, lines, kind] of cases) {
    const k = kit(), { m, S } = k;
    k.type('NEW'); lines.forEach((l) => k.type(l)); k.type('INPUT a$');
    const progEnd = w16(m, S('PROG_END'));
    let planted = 0;
    watchFetches(m, [S('CHIP_ERR_RESET')], () => { if (planted++) return; showSlot(m, 3, JUNK3); showSlot(m, 4, JUNK4); });   // shadows untouched: they still claim the old banks
    let r;
    if (kind === 'imm') { typeKeys(m, k.SY, [...Buffer.from('LOAD "NONE"', 'latin1'), 13], { maxInstr: 900_000_000 }); r = runUntil(m, [k.iok], { maxInstr: 900_000_000 }); }   // RUNTIME ERROR 22 from bank 6 through jp GATE_ERR
    else if (kind === 'break') {
      typeKeys(m, k.SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 5_000_000 }); runFrames(m, 20);
      pressKeys(m, [[0, 0], [7, 0]], true); runFrames(m, 5);
      r = runUntil(m, [k.iok], { maxInstr: 200_000_000 }); pressKeys(m, [[0, 0], [7, 0]], false);
    } else { typeKeys(m, k.SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 900_000_000 }); r = runUntil(m, [k.iok], { maxInstr: 900_000_000 }); }
    if (!planted) bad.push(`${name}: CHIP_ERR_RESET never ran (no error was raised): ${k.m.cpu.state.pc.toString(16)}`);
    if (r.status !== 'HIT') bad.push(`${name}: the machine did not return to the key wait`);
    bad.push(...check(k, name));
    if (w16(m, S('PROG_END')) !== progEnd) bad.push(`${name}: PROG_END changed (${progEnd.toString(16)} -> ${w16(m, S('PROG_END')).toString(16)})`);
    if (name === 'error 6') {   // the control: junk left in place fails the check
      const was = slotState(m).slots[3];
      showSlot(m, 3, JUNK3);
      if (check(k, 'control').length === 0) bad.push('control: a junk bank over slot 3 was not detected');
      showSlot(m, 3, was);
    }
    notes.push(name);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `after ${notes.join(', ')}: a junk bank over slots 3 and 4 is replaced by the cells' banks, shadows agree, PROG_END kept; control fails` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p43-err-reshow');
