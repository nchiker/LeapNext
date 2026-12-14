// P4.5 t2:p45-peek-poke (PLAN 1.7): typed programs with the stock and window bytes made different by plant: PEEK reads stock, POKE writes stock only, at both edges of each slot of $4000-$9FFF; the windows and shadows are back after each run; every
// slot-register write follows a chip poll (R8; a PRINT before each access). B1: a POKE of the screen range changes nothing seen (the chip picture is the same before and after; recorded here, not as an expected_diffs line).
import { pathToFileURL } from 'node:url';
import { fileKit, chipPicture, portTrace, stockPoke, stockPeek, poke, peek, typeKeys, windowsBack, slotPolls } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY), S = F.sym;
  stockPoke(m, 0x4000, new Uint8Array(0xA000 - 0x4000).fill(0xA5)); F.boot();   // Q3: the cold start zeroes $4000-$9FFF (owner 2026-12-13: the stock screen too)
  if (!stockPeek(m, 0x4000, 0xA000 - 0x4000).every((v) => v === 0)) bad.push('the cold start did not zero stock $4000-$9FFF');
  const back = (tag) => { const w = windowsBack(m, S); if (w) bad.push(`${tag}: ${w}`); };
  // addresses whose window bytes this program does not use: segment 2 / pool edges and the top of the bytecode bank
  const addrs = [0x4000, 0x5FFF, 0x6000, 0x7FFF, 0x9F00, 0x9FFF];
  addrs.forEach((a, i) => { stockPoke(m, a, [10 + i]); poke(m, a, [200 + i]); });
  F.type('NEW');
  addrs.forEach((a, i) => F.type(`PRINT PEEK(${a})`));
  addrs.forEach((a, i) => { F.type('PRINT 1'); F.type(`POKE ${a},${100 + i}`); });
  F.type(`PRINT PEEK(${addrs[0]})+PEEK(${addrs[5]})`);
  F.type('PAUSE 0');
  const tr = portTrace(m);
  F.type('RUN');
  tr.stop();
  const shown = F.rows().join('|');
  for (const [i] of addrs.entries()) if (!F.rows().some((r) => r === String(10 + i))) bad.push(`PEEK(${addrs[i]}) did not print the stock byte ${10 + i}: ${shown.slice(0, 120)}`);
  if (!F.rows().some((r) => r === String(100 + 105))) bad.push(`PEEK after POKE did not print ${100 + 105}: ${shown.slice(0, 160)}`);
  addrs.forEach((a, i) => { if (stockPeek(m, a)[0] !== 100 + i) bad.push(`POKE ${a}: stock holds ${stockPeek(m, a)[0]}`); if (a === 0x9FFF ? peek(m, a)[0] === 100 + i : peek(m, a)[0] !== 200 + i) bad.push(`POKE ${a} reached the window: ${peek(m, a)[0]}`); /* P4.8: $9FFF is the line map's first byte, so the compile overwrites the plant */ });
  back('after the RUN');
  const p = slotPolls(tr.ev); if (p.writes < 2 * addrs.length * 2) bad.push(`only ${p.writes} slot-register writes seen`); if (p.bad.length) bad.push(`R8: ${p.bad[0]}`);
  F.dismiss(); F.dismiss();   // the PAUSE, then the key that leaves the run
  // B1: the screen range
  F.type('NEW'); for (const l of ['PRINT "B1"', 'PAUSE 0', 'FOR i=16384 TO 23295 STEP 31', 'POKE i,255', 'NEXT i', 'PAUSE 0']) F.type(l);
  F.type('RUN'); const before = Buffer.from(chipPicture(m)); F.dismiss(); const after = Buffer.from(chipPicture(m));
  if (!before.equals(after)) bad.push('a POKE of the screen range changed the picture');
  if (stockPeek(m, 16384)[0] !== 255) bad.push('B1: the POKE loop did not run');
  back('after the screen POKEs');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : `PEEK reads and POKE writes stock at ${addrs.length} slot edges, the window bytes untouched, windows back; ${p.writes} slot writes, each after a chip poll; a screen-range POKE loop changes no picture (B1)` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p45-peek-poke');
