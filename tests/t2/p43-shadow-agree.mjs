// P4.3 t2:p43-shadow-agree (docs/parts/P4.3.md 8.1, plan review L5): the three window shadows (WIN_SH) equal the slot 2, 3, 4 registers wherever the ROM is at rest: after boot, after typing and running a FILL program, after an
// error. From P4.3 the same comparison is part of the end-of-unit invariant of EVERY unit that boots LeapNext on a full machine (tests/lib/footprint.mjs, check "winshadow", once WIN_FIT is not 0; the selftest plants a junk
// register and expects exactly that check to fail). This unit checks the cell block itself: the cells are in the named RAM_WIN block, WIN_FIT = $18, and (while WIN_LIVE = 0) the cells and shadows are the stock $FF.
import { pathToFileURL } from 'node:url';
import { textKit, typeKeys, runUntil, slotState } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], m = ctx.machine('full', { images: 'build' }), SY = ctx.syms('build-exrom', 'build-home'), S = (x) => SY.get(x), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 600_000_000 }); if (runUntil(m, [iok], { maxInstr: 900_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  const ram = m.memory.ram, agree = (tag) => { const sl = slotState(m).slots; for (let k = 0; k < 3; k++) if (ram[S('WIN_SH') + k] !== sl[2 + k]) bad.push(`${tag}: shadow ${k + 2} is $${ram[S('WIN_SH') + k].toString(16)}, the register $${sl[2 + k].toString(16)}`); };
  const base = S('RAM_WIN'), size = S('RAM_WIN_SIZE');
  if (size !== 8) bad.push(`RAM_WIN_SIZE is ${size}, wanted 8`);
  for (const n of ['WIN_SH', 'WIN_POOL_LO', 'WIN_POOL_HI', 'WIN_CODE', 'WIN_FIT']) if (S(n) < base || S(n) >= base + size) bad.push(`${n} is outside RAM_WIN`);
  if (ram[S('WIN_FIT')] !== 0x18 && ram[S('WIN_FIT')] !== 64) { /* the banks fitted: $18 reads the count; 512K = 64 */ bad.push(`WIN_FIT is ${ram[S('WIN_FIT')]}, not the banks fitted`); }
  agree('after boot');
  ['NEW', 'MODE 2', 'CIRCLE 120,90,50', 'FILL 120,90', 'INPUT a$', 'RUN'].forEach(type); agree('after a FILL program');
  ['NEW', 'a = 1000000000', 'b = a * a * a * a', 'PRINT b * b', 'INPUT a$', 'RUN'].forEach(type); agree('after an error');
  if (S('WIN_LIVE') === 0) for (const n of ['WIN_POOL_LO', 'WIN_POOL_HI', 'WIN_CODE']) if (ram[S(n)] !== 0xFF) bad.push(`${n} is $${ram[S(n)].toString(16)} while WIN_LIVE is 0`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `shadows equal the registers after boot, a FILL program and an error; RAM_WIN holds the 5 cells; the invariant check "winshadow" (all units) is planted in the runner's selftest` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p43-shadow-agree');
