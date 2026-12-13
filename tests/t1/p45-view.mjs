// P4.5 t1:p45-view (docs/parts/P4.5.md 7): VIEW_IN / VIEW_OUT at each slot boundary: exactly the slot that holds the address shows stock RAM (the byte read through the bus is the stock byte), registers kept, VIEW_OUT puts the window back and
// the shadows agree; outside $4000-$9FFF nothing changes. MAP_STOCK3: all three stock, BC DE HL kept, carry clear; WIN_RESHOW puts them back.
import { pathToFileURL } from 'node:url';
import { textKit, slotState, stockPoke, poke, readMapped, windowsBack } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const banks = slotState(m).slots.slice(2, 5);
  const regs = { b: 0x12, c: 0x34, d: 0x56, e: 0x78 };
  const kept = (r, a) => r.b === 0x12 && r.c === 0x34 && r.d === 0x56 && r.e === 0x78 && ((r.h << 8) | r.l) === a;
  const addrs = [0x3FFF, 0x4000, 0x5FFF, 0x6000, 0x7FFF, 0x8000, 0x9FFF, 0xA000];
  for (const a of addrs) {
    const inside = a >= 0x4000 && a < 0xA000, slot = a >> 13;
    if (a >= 0x4000) stockPoke(m, a, [0x5A]);
    if (inside) poke(m, a, [0xA5]);   // the window byte (the view between statements)
    const r = K.call('VIEW_IN', { ...regs, h: a >> 8, l: a & 255 });
    const want = [2, 3, 4].map((s, i) => (inside && s === slot ? 0xFF : banks[i]));
    const got = slotState(m).slots.slice(2, 5);
    if (got.join() !== want.join()) bad.push(`VIEW_IN $${a.toString(16)}: slots ${got.join(',')}, wanted ${want.join(',')}`);
    if (!kept(r, a)) bad.push(`VIEW_IN $${a.toString(16)}: BC, DE or HL changed`);
    if (a >= 0x4000 && readMapped(m, a)[0] !== 0x5A) bad.push(`VIEW_IN $${a.toString(16)}: the byte read is $${readMapped(m, a)[0].toString(16)}, not the stock $5A`);
    const o = K.call('VIEW_OUT', { ...regs, h: a >> 8, l: a & 255 });
    if (!kept(o, a)) bad.push(`VIEW_OUT $${a.toString(16)}: BC, DE or HL changed`);
    const w = windowsBack(m, S); if (w) bad.push(`after VIEW_OUT $${a.toString(16)}: ${w}`);
    if (inside && readMapped(m, a)[0] !== 0xA5) bad.push(`after VIEW_OUT $${a.toString(16)}: the window byte is gone`);
  }
  const r = K.call('MAP_STOCK3', { ...regs, h: 0x9A, l: 0xBC });
  if (slotState(m).slots.slice(2, 5).join() !== '255,255,255') bad.push(`MAP_STOCK3: slots ${slotState(m).slots.slice(2, 5).join(',')}`);
  if (!kept(r, 0x9ABC) || (r.f & 1)) bad.push('MAP_STOCK3: BC, DE, HL changed or carry set');
  K.call('WIN_RESHOW'); const w = windowsBack(m, S); if (w) bad.push(`after WIN_RESHOW: ${w}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : `${addrs.length} boundary addresses: the one slot shows stock, registers kept, window and shadows back; MAP_STOCK3 and WIN_RESHOW` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p45-view');
