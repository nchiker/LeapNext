// P0.2: Leap's release ROM on the plain (oracle) machine reaches IO_READ_KEY with its banner on screen, twice, identically.
// Pass: HIT within 80M instructions; screenText(m)[23] contains LEAP V2; at least one row is non-blank; two runs equal.
import { pathToFileURL } from 'node:url';
import { runUntil, screenText, trace, instructions, ticks as ticksOf } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const iok = ctx.sym('home', 'IO_READ_KEY');
  const once = () => {
    const m = ctx.machine('plain', { images: 'leap' });   // the machine loads Leap's images itself: only the footprint is recorded
    const r = runUntil(m, [iok], { maxInstr: 80_000_000 });
    const ticks = ticksOf(m);   // read before screenText(m): reading the screen goes through the bus and advances the ticks
    return { r, instr: instructions(m), trace: trace(m, 64), rows: r.status === 'HIT' ? screenText(m) : [], ticks };
  };
  const t0 = Date.now();
  const a = once(), b = once();
  const ms = Date.now() - t0;
  const same = a.instr === b.instr && a.ticks === b.ticks && JSON.stringify(a.trace) === JSON.stringify(b.trace);
  const pass = a.r.status === 'HIT' && b.r.status === 'HIT' && a.rows[23]?.includes('LEAP V2') && a.rows.some((r) => r.trim() !== '') && same;
  return { pass, detail: `${a.r.status} at pc=$${a.r.pc.toString(16)} (IO_READ_KEY=$${iok.toString(16)}) after ${a.instr} instructions, ticks ${a.ticks}; two runs ${same ? 'identical' : 'DIFFER'}; row0=${JSON.stringify(a.rows[0])} row23=${JSON.stringify(a.rows[23])}; ${ms} ms for both` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p0-boot-leap');
