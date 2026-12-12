// P4.3 t1:p43-poke-view (docs/parts/P4.3.md 8.1, step 1): tools/machine.mjs poke/peek/w16 follow the CPU's view when a chunk shows an added-memory bank (slots 2-7 not $FF) and use stock RAM otherwise.
// (1) stock slots: poke lands in m.memory.ram and peek/w16 read it back; (2) slot 3 mapped to a bank by port writes: poke lands in the bank (the CPU reads it back, readMapped), peek/w16 read the bank, and
// m.memory.ram[$6000..] is NOT changed (the control); a poke across the $5FFF/$6000 edge splits between stock RAM (slot 2) and the bank (slot 3); (3) a bank that is not fitted reads $FF and a poke is ignored;
// (4) the oracle's plain machine (no added memory) takes the stock path unchanged.
import { pathToFileURL } from 'node:url';
import { poke, peek, w16, readMapped, showSlot } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const m = ctx.machine('full', { images: 'build', invariant: { off: 'a bare machine, no boot: only the harness routing is exercised' } });
  const show = (slot, bank) => showSlot(m, slot, bank), arr = (u8) => Array.from(u8);
  for (let i = 0; i < 4; i++) m.stepInstruction();   // the footprint hooks want a run
  // (1) stock
  poke(m, 0x6000, [1, 2, 3]);
  if (!eq(arr(m.memory.ram.slice(0x6000, 0x6003)), [1, 2, 3]) || !eq(arr(peek(m, 0x6000, 3)), [1, 2, 3]) || w16(m, 0x6000) !== 0x0201) bad.push('(1) stock RAM round trip');
  // (2) slot 3 shows bank 5
  show(3, 5);
  const before = m.memory.ram.slice(0x6000, 0x6008);
  poke(m, 0x6000, [0xA1, 0xB2, 0xC3, 0xD4]);
  if (!eq(arr(readMapped(m, 0x6000, 4)), [0xA1, 0xB2, 0xC3, 0xD4])) bad.push('(2) the CPU does not see the poked bytes in the bank');
  if (!eq(arr(peek(m, 0x6000, 4)), [0xA1, 0xB2, 0xC3, 0xD4]) || w16(m, 0x6000) !== 0xB2A1) bad.push('(2) peek/w16 do not read the bank');
  if (!eq(arr(m.memory.ram.slice(0x6000, 0x6008)), arr(before))) bad.push('(2) control: stock RAM under the window changed');
  poke(m, 0x5FFE, [0x11, 0x22, 0x33, 0x44]);   // two bytes in slot 2 (stock), two in slot 3 (the bank)
  if (!eq(arr(m.memory.ram.slice(0x5FFE, 0x6000)), [0x11, 0x22]) || !eq(arr(readMapped(m, 0x6000, 2)), [0x33, 0x44]) || !eq(arr(peek(m, 0x5FFE, 4)), [0x11, 0x22, 0x33, 0x44])) bad.push('(2) an edge-crossing poke does not split');
  // (3) a bank that is not fitted
  show(3, 0xC8);
  poke(m, 0x6000, [9]);
  if (peek(m, 0x6000, 1)[0] !== 0xFF) bad.push('(3) an unfitted bank does not read $FF');
  show(3, 0xFF);
  if (peek(m, 0x6000, 1)[0] !== 1) bad.push('(3) stock RAM not back after $FF');
  // (4) the oracle machine
  const o = ctx.machine('plain', { images: 'build' });
  for (let i = 0; i < 4; i++) o.stepInstruction();
  poke(o, 0x8000, [7, 8]);
  if (!eq(arr(o.memory.ram.slice(0x8000, 0x8002)), [7, 8]) || w16(o, 0x8000) !== 0x0807) bad.push('(4) the plain machine did not take the stock path');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : 'stock round trip; a mapped slot 3 takes poke/peek/w16 into the bank and leaves stock RAM alone (control); an edge-crossing poke splits; an unfitted bank reads $FF; the plain machine is unchanged' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p43-poke-view');
