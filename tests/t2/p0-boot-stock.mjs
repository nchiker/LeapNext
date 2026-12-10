// P0.2: the stock ROM + commands.bin boots on the full machine like the app's (HW bootsStockRom), twice, identically.
// It proves the full machine shows the same start-up screen as the 48K machine that bootsStockRom compares with (which
// has commands.bin fitted too). It builds its own machines, so it declares its image files with ctx.noMachine (P0.3).
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { fullMachine, runFrames, bootsStock, invariant, ticks as ticksOf } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const stock = ctx.images('stock'), commands = ctx.images('commands');
  ctx.noMachine([stock, commands]);
  const once = () => {
    const r = bootsStock();
    const m = fullMachine({ home: stock.home, ex: stock.ex, banks: commands.banks });
    runFrames(m, 250);
    const ram = createHash('sha256').update(m.memory.ram).digest('hex').slice(0, 16);
    const pc = m.cpu.state.pc, ticks = ticksOf(m);   // read before invariant(m): its port accesses advance bus.ticks
    const inv = invariant(m);
    return { boots: r.boots, why: r.why, ram, pc, ticks, inv };
  };
  const t0 = Date.now();
  const a = once(), b = once();
  const ms = Date.now() - t0;
  const same = JSON.stringify(a) === JSON.stringify(b);
  const pass = a.boots === true && b.boots === true && same;
  return { pass, detail: `boots=${a.boots}${a.why ? ' (' + a.why + ')' : ''}; two runs ${same ? 'identical' : 'DIFFER'} (ram ${a.ram} pc=$${a.pc.toString(16)} ticks=${a.ticks} slot0=${a.inv?.slot0} protect=${a.inv?.protect}); ${ms} ms for both` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p0-boot-stock');
