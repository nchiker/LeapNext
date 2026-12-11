// P3.1 t2:p31-ghost: PLOT 0,0: CLS: PLOT 7,7 shows exactly one pixel; the ROM never writes the stock bitmap $4000-$57FF (P3.6: TXT_GFX and the first-CLS clear are gone, so "stays as it was" replaces "is zero"). P3.4 closes the ghost path pinned here: PLOT is the chip's, so PRINT over a plotted cell then PLOT in it gives Leap's cell.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks, typeKeys, runUntil, runFrames, pressKeys, selDisturb } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  return { S, SY, m, K, iok, type }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m, S, K, type } = SETUP(ctx);
  const lit = (from = 0) => { const img = chipPicture(m); let n = 0; for (let r = from; r < 23; r++) for (let c = 0; c < 32; c++) for (const b of cellOf(img, r, c)) { let v = b; while (v) { n += v & 1; v >>= 1; } } return n; };
  const stock0 = peek(m, 0x4000, 0x1800), stockMoved = () => peek(m, 0x4000, 0x1800).some((b, i) => b !== stock0[i]);   // P3.6: the stock bitmap is the user's; the ROM neither draws in it nor clears it
  type(':PLOT 0,0'); type(':CLS'); type(':PLOT 7,7');
  const n = lit(); if (n !== 1) bad.push(`PLOT 0,0: CLS: PLOT 7,7 shows ${n} pixels, want 1`);
  type(':CLS'); if (stockMoved()) bad.push('after CLS stock $4000-$57FF changed (P3.6: the ROM does not clear it)');
  type(':PLOT 20,20'); if (stockMoved()) bad.push('after PLOT stock $4000-$57FF changed (P3.4/P3.6: PLOT draws through the chip only)');
  // The ghost path (P3.1 code review finding 5, class W, pinned until now): PRINT over a plotted cell used to leave the old pixel in the graphics layer and the next PLOT in that cell redrew it from there (the cell read
  // `22 00 ...`). P3.4 closes it: the cell must equal Leap's, H plus the new pixel (`8a 88 88 f8 88 88 88 00`; Leap's value read from the oracle's own run of the same program, t2:p34-programs e12).
  const g = SETUP(ctx);   // a fresh machine
  for (const l of ['CLS', 'PLOT 2,0', 'AT 0,0', 'PRINT "H";', 'PLOT 6,0']) g.type(l);
  g.type('RUN');
  const c0 = cellOf(chipPicture(g.m), 0, 0).map((b) => b.toString(16).padStart(2, '0')).join(' ');
  if (c0 !== '8a 88 88 f8 88 88 88 00') bad.push(`PRINT over a plotted cell then PLOT: the cell reads ${c0}, Leap's is 8a 88 88 f8 88 88 88 00 (the ghost path is open)`);
  notes.push('the ghost path is closed: PRINT over a plotted cell then PLOT in it gives Leap\'s cell 8a 88 88 f8 88 88 88 00 (it was 22 00 ... with the old pixel and no H)');
  notes.push('PLOT 0,0: CLS: PLOT 7,7 shows exactly one pixel; CLS and PLOT leave stock $4000-$57FF exactly as it was (the ROM neither clears nor writes it)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p31-ghost');
