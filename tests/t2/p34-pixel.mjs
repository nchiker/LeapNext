// P3.4 t2:p34-pixel: PIXEL(x,y), the new function (fn_index 32, argc 2; PLAN_DRAFT.md:286: the colour number of a pixel, question $80 byte 1). It has no oracle (Leap has no PIXEL), so the expectations are computed here:
// it compiles in an expression with other terms, runs (the colour numbers of a paper pixel, a plotted pixel, a colour above 7, a value outside the screen), is a separate function from POINT (a pixel in colour 7 on paper 7
// reads POINT 0 and PIXEL 7; a plotted pixel reads POINT 1 and PIXEL = its colour), and LIST prints it back as `PIXEL(` (the decompiler row of the EXROM). The word is reserved NOT YET no more: no compile error 72.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, screenRows, peek, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 300_000_000 }); if (runUntil(m, [iok], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  const POKE0 = 63472;
  const lines = ['CLS', 'INK 2', 'PLOT 10,10', 'INK 200', 'PLOT 12,10', 'INK 0', `POKE ${POKE0},PIXEL(10,10)`, `POKE ${POKE0 + 1},PIXEL(12,10)`, `POKE ${POKE0 + 2},PIXEL(11,10)+1`, `POKE ${POKE0 + 3},POINT(11,10)`,
    `POKE ${POKE0 + 4},PIXEL(10,10)+PIXEL(12,10)-200`, `POKE ${POKE0 + 5},PIXEL(-3,-3)`, `POKE ${POKE0 + 6},PIXEL(9999,9999)`, `POKE ${POKE0 + 7},POINT(10,10)`];
  type('NEW'); for (const l of lines) type(l);
  type('RUN');
  const r = Array.from(peek(m, POKE0, 8));
  // PIXEL(10,10) is 2; PIXEL(12,10) is 200 (an 8-bit ink); PIXEL(11,10) + 1 is the paper 7 + 1 = 8; POINT(11,10) = 0; 2 + 200 - 200 = 2; PIXEL outside clamps to (0,0) = the paper 7, and (255,191) = 7; POINT(10,10) = 1
  const want = [2, 200, 8, 0, 2, 7, 7, 1];
  r.forEach((v, i) => { if (v !== want[i]) bad.push(`result ${i} is ${v}, want ${want[i]} (all ${r.join(',')})`); });
  const mm = chipText(m).join('\n');
  if (/NOT YET|UNEXPECTED|SYNTAX/.test(mm)) bad.push(`the program stopped with a message: ${mm.split('\n').filter((l) => /NOT YET|UNEXPECTED|SYNTAX/.test(l))[0]}`);
  // LIST after the run (LIST leaves the editor in its listing mode, so it comes last)
  type('LIST');
  const text = screenRows(m).join('\n');   // P4.7a: LIST is 64 columns
  if (!/PIXEL\(10,\s*10\)/.test(text)) bad.push(`LIST does not print PIXEL( back: ${JSON.stringify(text.split('\n').filter((l) => /PIXEL|POKE/.test(l)).slice(0, 3))}`);

  notes.push('PIXEL compiles in expressions, runs (colour numbers 2, 200, the paper 7, clamped values), differs from POINT (a pixel in the paper colour reads POINT 0), LIST prints PIXEL( back');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p34-pixel');
