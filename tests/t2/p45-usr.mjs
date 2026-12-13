// P4.5 t2:p45-usr (PLAN 1.7): USR code in stock RAM runs with slots 2-4 stock: it reads the stock bytes at $4000 and $8000 (not the window banks), whether it sits in the windows' range or above it; code that changes slot 3 is repaired, the program goes on;
// every slot-register write of the ROM follows a chip poll. (The 30720 oracle examples are t2:p43-user-area.)
import { pathToFileURL } from 'node:url';
import { fileKit, portTrace, stockPoke, poke, windowsBack, slotPolls } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY), S = F.sym; F.boot();
  const sumAt = (a) => [0x3A, a & 255, a >> 8, 0x6F, 0x26, 0, 0xC9];                             // ld a,(a); ld l,a; ld h,0; ret
  stockPoke(m, 0x4000, [123]); stockPoke(m, 0x8000, [77]); poke(m, 0x4000, [45]);
  stockPoke(m, 30720, sumAt(0x4000));
  stockPoke(m, 30730, sumAt(0x8000));
  stockPoke(m, 0xF180, sumAt(0x4000));
  stockPoke(m, 61840, [0x3E, 0x13, 0xD3, 0x27, 0x3E, 0x05, 0xD3, 0x2F, 0x21, 0x09, 0x00, 0xC9]);   // slot 3 := bank 5, HL = 9, ret (above the windows: in slot 3 it would unmap itself)
  F.type('NEW');
  for (const l of ['PRINT USR(30720)', 'PRINT USR(30730)', 'PRINT USR(61824)', 'PRINT USR(61840)', 'a=5', 'PRINT a+1', 'PAUSE 0']) F.type(l);
  const tr = portTrace(m);
  F.type('RUN');
  tr.stop();
  const rows = F.rows().filter((r) => r !== '');
  for (const [i, want] of ['123', '77', '123', '9', '6'].entries()) if (rows[i] !== want) bad.push(`line ${i}: "${rows[i]}", wanted ${want}`);
  const w = windowsBack(m, S); if (w) bad.push(w);
  // the user's own OUT writes come from stock RAM and are not the ROM's: leave them out of R8
  const p = slotPolls(tr.ev.filter((e) => !(e.w && e.sel === 0x13 && e.v === 5))); if (p.writes < 8) bad.push(`only ${p.writes} slot writes seen`); if (p.bad.length) bad.push(`R8: ${p.bad[0]}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : `USR at 30720, 30730 and $F180 read the stock bytes; code that changed slot 3 is repaired and the program goes on; ${p.writes} ROM slot writes, each after a chip poll` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p45-usr');
