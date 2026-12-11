// P3.1 t2:p31-ghost: PLOT 0,0: CLS: PLOT 7,7 shows exactly one pixel; a CLS leaves TXT_GFX = 0 and stock $4000-$57FF zero.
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
  const stockLit = () => peek(m, 0x4000, 0x1800).some((b) => b);
  type(':PLOT 0,0'); type(':CLS'); type(':PLOT 7,7');
  const n = lit(); if (n !== 1) bad.push(`PLOT 0,0: CLS: PLOT 7,7 shows ${n} pixels, want 1`);
  type(':CLS'); if (stockLit()) bad.push('after CLS stock $4000-$57FF is not all zero');
  if (peek(m, S('TXT_GFX'), 1)[0] !== 0) bad.push('TXT_GFX is not 0 after CLS');
  type(':PLOT 20,20'); if (peek(m, S('TXT_GFX'), 1)[0] !== 1) bad.push('TXT_GFX is not 1 after PLOT');
  // the known path (code review finding 5, class W, ends at P3.4): PRINT over a plotted cell leaves the old pixel in the graphics layer; the next PLOT in that cell redraws it from there
  // (Leap shows H plus the new pixel, `8a 88 88 f8 ...`). Pinned so the divergence cannot change unseen: when P3.4 fixes it this check must be changed with it.
  const g = SETUP(ctx);   // a fresh machine, as the probe that found the path
  for (const l of ['CLS', 'PLOT 2,0', 'AT 0,0', 'PRINT "H";', 'PLOT 6,0']) g.type(l);
  g.type('RUN');
  const c0 = cellOf(chipPicture(g.m), 0, 0).map((b) => b.toString(16).padStart(2, '0')).join(' ');
  if (c0 !== '22 00 00 00 00 00 00 00') bad.push(`PRINT over a plotted cell then PLOT: the cell reads ${c0}, the pinned class-W path is 22 00 00 00 00 00 00 00 (old pixel plus new, no H)`);
  notes.push('pinned class-W path: PRINT over a plotted cell then PLOT in it gives the old pixel plus the new one and no H (22 00 ...; Leap 8a 88 88 f8 ...), ends at P3.4');
  notes.push('PLOT 0,0: CLS: PLOT 7,7 shows exactly one pixel; after CLS stock $4000-$57FF is zero and TXT_GFX 0; PLOT sets TXT_GFX');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p31-ghost');
