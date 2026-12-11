// P3.1 t1:p31-census: the write watch of note 1.6: a session that types, lists, runs, errors and clears causes no watch redraw (every stock-screen writer is in the driver or under hold). P3.4: PLOT and LINE are in the session and write no stock memory.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks, typeKeys, runUntil, stockTrace } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); return { S, m, K }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { S, m, K } = SETUP(ctx);
  const iok = S('IO_READ_KEY'), SY = ctx.syms('build-exrom', 'build-home');
  const type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  const w = () => { const s = chipState(m).seen; return s.attribute + s.bitmap; };
  const tr = stockTrace(m), r0 = chipState(m).seen.redraws, c0 = w();
  type('10 PRINT "HI"'); type('20 PRINT 1/0'); type('LIST'); type('RUN'); type('CLS'); type('PRINT 5 +'); type('OVER 1'); type('PRINT "X"'); type('OVER 0');
  // P3.4: the PLOT family draws through the chip and writes no stock memory at all, so it is part of the session now (before P3.4 it was the one unheld writer, by design)
  for (const l of ['NEW', 'CLS', 'PLOT 3,3', 'PLOT 100,100', 'LINE 0,0 TO 100,50', 'PRINT "HI"', 'INK 3', 'PLOT 4,4', 'LINE 3,3 TO 90,90', 'INK 0']) type(l);
  type('RUN');
  const r1 = chipState(m).seen.redraws, c1 = w();
  tr.stop();
  // the static census by PC (note 1.6): every stock-screen write the chip's watch sees is under the hold; P3.4: there is no unheld writer left
  const SYM = ctx.syms('build-exrom', 'build-home'), names = [...SYM].filter(([n, v]) => v < 0x2000 && !n.startsWith('.')).sort((a, b) => a[1] - b[1]);
  const near = (pc) => { let best = ''; for (const [n, v] of names) { if (v > pc) break; best = n; } return best.split('.')[0]; };
  const unheld = tr.ev.filter((e) => !e.held), bySym = new Map(); for (const e of unheld) bySym.set(near(e.pc), (bySym.get(near(e.pc)) ?? 0) + 1);
  if (unheld.length) bad.push(`stock-screen writes outside a hold from ${[...bySym].map(([n, k]) => n + ' x' + k).join(', ')}: the pixel family must write no stock memory (P3.4)`);
  if (tr.ev.length < 200) bad.push(`only ${tr.ev.length} stock-screen writes seen: the session did not run`);
  const cpl = tr.ev.length, held = cpl - unheld.length;
  const n = K.i1();
  // the per-cell watch writes (code review: whole-view redraws never move; M3a, a driver that skips its hold, makes the counter move)
  if (c1 !== c0) bad.push(`${c1 - c0} stock-screen writes reached the watch (seen.attribute + seen.bitmap): a writer ran outside a hold`);
  if (r1 !== r0) bad.push(`${r1 - r0} watch redraws while the editor, LIST, RUN, an error, CLS and a syntax error ran: a stock-screen writer outside the driver wrote outside a hold`);
  if (n) bad.push(`I1: ${n} cells`);
  notes.push(`static census by PC: ${cpl} stock-screen writes, all ${held} under the hold, 0 unheld (P3.4: PLOT and LINE, narrow and 8-bit colour, are in the session and write no stock memory)`);
  notes.push('editor, LIST, RUN, a run-time error, CLS and a syntax error: 0 watch redraws and 0 per-cell watch writes (seen.attribute + seen.bitmap: no stock write outside a hold), OVER 1 print included, I1 holds');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-census');
