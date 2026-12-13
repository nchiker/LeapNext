// P4.3 t2:p43-win-writers (docs/parts/P4.3.md 8.1, PLAN 1.8 R3/R4, plan review L6): every data write ($2F) with a window slot register ($12, $13, $14) selected comes from slot-0 mapper code, MAP_S2 .. MAP_P2 (the three MAP_Sn),
// during a typed session, a RUN with FILL, an error; the shim (SHIM_START..SHIM_END) is exempt (it maps the copy bank at boot, before this unit's trace starts, so it is listed for a cold-start unit). The T0 `r3` check covers fixed
// opcode patterns only; a register select is not one, so this is the run-time check. The control: a stub in stock RAM that writes slot 3 by hand is caught.
import { pathToFileURL } from 'node:url';
import { textKit, fileKit, typeKeys, runUntil, slotWriters, diskHost, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], m = ctx.machine('full', { images: 'build' }), SY = ctx.syms('build-exrom', 'build-home'), S = (x) => SY.get(x), K = textKit(m, S);
  const W = slotWriters(m);   // from reset: includes the shim's own writes and the cold start
  K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 600_000_000 }); if (runUntil(m, [iok], { maxInstr: 900_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  ['NEW', 'MODE 2', 'CIRCLE 120,90,50', 'FILL 120,90', 'INPUT a$', 'RUN'].forEach(type);
  ['NEW', 'a = 1000000000', 'b = a * a * a * a', 'PRINT b * b', 'INPUT a$', 'RUN'].forEach(type);
  // P4.5 (plan review L7): the address view's writes: POKE, PEEK, USR (a RET at 30720) and ... CODE, typed on a second machine so the program really runs
  const m3 = ctx.machine('full', { images: 'build', disk: diskHost().host }), W3 = slotWriters(m3), F = fileKit(m3, SY); F.boot();
  const n3 = W3.out.length;
  ['NEW', 'POKE 30720,201', 'POKE 16384,PEEK(24576)', 'a = USR(30720)', 'PAUSE 0', 'RUN'].forEach(F.type); F.dismiss(); F.dismiss();
  const nRun = W3.out.length - n3;
  F.cmd('SAVE "c:w" CODE 30720,8'); F.cmd('LOAD "c:w" CODE');
  const nCode = W3.out.length - n3 - nRun;
  W3.stop();
  if (nRun < 12 || nCode < 12) bad.push(`the view session made only ${nRun} (program) and ${nCode} (CODE) slot writes`);
  const lo = S('MAP_S2'), hi = S('MAP_P2'), sLo = S('SHIM_START'), sHi = S('SHIM_END');
  const inMap = (pc) => pc >= lo && pc <= hi, inShim = (pc) => pc >= sLo && pc <= sHi + 1;
  const outside = [...W.out, ...W3.out].filter((e) => !inMap(e.pc) && !inShim(e.pc));
  if (W.out.length === 0) bad.push('no slot-register write at all was seen (FILL maps slots 2 and 3): the trace is vacuous');
  if (outside.length) bad.push(`${outside.length} slot writes from outside MAP_Sn: first sel $${outside[0].sel.toString(16)} value $${outside[0].v.toString(16)} pc $${outside[0].pc.toString(16)}`);
  // the control: slot 3 written by hand from stock RAM
  const n0 = W.out.length;
  poke(m, 0xF600, [0x3E, 0x13, 0xD3, 0x27, 0x3E, 0xFF, 0xD3, 0x2F, 0x18, 0xFE]);
  const st = m.cpu.state; Object.assign(st, { iff1: 0, iff2: 0, pc: 0xF600, sp: 0xFF00, halted: 0 });
  for (let i = 0; i < 6; i++) m.stepInstruction();
  const ctl = W.out.slice(n0).filter((e) => !inMap(e.pc) && !inShim(e.pc));
  if (ctl.length !== 1) bad.push(`control: the hand-written slot 3 write was ${ctl.length === 0 ? 'not caught' : 'counted ' + ctl.length + ' times'}`);
  poke(m, 0xF600, [0x3E, 0x13, 0xD3, 0x27, 0x3A, ...[S('WIN_POOL_HI') & 255, S('WIN_POOL_HI') >> 8], 0xD3, 0x2F, 0x18, 0xFE]);   // put slot 3 back (the control wrote $FF): LD A,(WIN_POOL_HI)
  Object.assign(st, { pc: 0xF600 }); for (let i = 0; i < 6; i++) m.stepInstruction();
  W.stop();
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `${W.out.length - ctl.length} slot-register writes from reset through boot, a FILL program and an error, plus ${nRun} from POKE / PEEK / USR and ${nCode} from SAVE and LOAD CODE, all from MAP_S2..MAP_P2 or the shim; the control stub's write is caught` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p43-win-writers');
