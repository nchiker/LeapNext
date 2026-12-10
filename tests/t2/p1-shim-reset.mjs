// P1.1: Reset re-runs the shim, and so does a jump to $0000 after boot. The protect is per slot, so a write through slot 2 can corrupt the copy
// (proving that Reset's re-copy is real): after Reset, slot 0 is stock again, the shim re-ran and the copy equals HOME. Then a jump to $0000 (USR 0).
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { runUntil, poke, callRoutine, readMapped, slotState, resetMachine, doorCounts, instructions, bankDump } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const hex = (u8) => Buffer.from(u8).toString('hex');

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n);
  const shimStart = S('SHIM_START'), shimGo = S('SHIM_GO'), iok = S('IO_READ_KEY');
  const bank = 63, homeHex = hex(ctx.file('out/build/leapnext-0.rom').subarray(0, 0x2000));
  const m = ctx.machine('full', { images: 'build' }), st = m.cpu.state, problems = [];
  const check = (what, ok) => { if (!ok) problems.push(what); };
  const zeroDoors = () => { const d = doorCounts(m); return d.startups === 0 && d.vectors === 0 && d.errors === 0 && d.entries.every((x) => x === 0) && d.command === null; };
  check('boot: IO_READ_KEY not reached', runUntil(m, [iok], { maxInstr: 80_000_000 }).status === 'HIT');

  // corrupt the copy through slot 2: select reg $12, show the copy bank, store $AA at $4000, show stock again (DI first)
  const code = [0xF3, 0x3E, 0x12, 0xD3, 0x27, 0x3E, bank, 0xD3, 0x2F, 0x3E, 0xAA, 0x32, 0x00, 0x40, 0x3E, 0x12, 0xD3, 0x27, 0x3E, 0xFF, 0xD3, 0x2F, 0x18, 0xFE], end = 0x8000 + code.length - 2;
  poke(m, 0x8000, code);
  callRoutine(m, 0x8000, { retTo: end });
  check('the corrupting routine did not finish', runUntil(m, [end], { maxInstr: 1000 }).status === 'HIT');
  check('the write through slot 2 did not reach slot 0 (the protect is per slot)', readMapped(m, 0, 1)[0] === 0xAA);

  // Reset
  resetMachine(m);
  const s0 = slotState(m);
  check('after Reset slots are not all stock, $19 not 0, register not 0 or pc not 0', s0.slots.every((x) => x === 0xFF) && s0.protect === 0 && s0.selected === 0 && st.pc === 0);
  check('boot: SHIM_START not reached after Reset', runUntil(m, [shimStart], { maxInstr: 100 }).status === 'HIT');
  check('Reset: slot 0 was not stock at SHIM_START', slotState(m).slots[0] === 0xFF);
  const a = runUntil(m, [shimGo], { maxInstr: 20000 });
  check('Reset: SHIM_GO not reached', a.status === 'HIT');
  const s1 = slotState(m);
  check('Reset: at SHIM_GO slot 0 is not the copy bank or not protected', s1.slots[0] === bank && (s1.protect & 1) === 1);
  check('Reset: the copy does not equal HOME again (the shim did not re-copy)', bankDump(m, bank) === homeHex);
  check('Reset: IO_READ_KEY not reached', runUntil(m, [iok], { maxInstr: 80_000_000 }).status === 'HIT');
  check('Reset: a door counter is not 0', zeroDoors());

  // a jump to $0000 after boot (USR 0): the shim runs again from the RAM copy
  const before = instructions(m);
  st.pc = 0; st.halted = 0;
  const b = runUntil(m, [shimGo], { maxInstr: 20000 });
  check('jump to $0000: SHIM_GO not reached', b.status === 'HIT');
  const s2 = slotState(m);
  check('jump to $0000: at SHIM_GO slot 0 is not the copy bank or not protected, or slot 2 is mapped', s2.slots[0] === bank && (s2.protect & 1) === 1 && s2.slots[2] === 0xFF);
  check('jump to $0000: IO_READ_KEY not reached', runUntil(m, [iok], { maxInstr: 80_000_000 }).status === 'HIT');
  const s3 = slotState(m);
  check('jump to $0000: invariant broken at IO_READ_KEY', s3.slots[0] === bank && (s3.protect & 1) === 1 && zeroDoors());
  check('jump to $0000: the copy no longer equals HOME', bankDump(m, bank) === homeHex);
  const detail = `Reset: shim re-ran (${a.instr} instructions to SHIM_GO), copy equals HOME; jump to $0000: ${b.instr} instructions to SHIM_GO, ${instructions(m) - before} to IO_READ_KEY; doors 0`;
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') : detail };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p1-shim-reset');
