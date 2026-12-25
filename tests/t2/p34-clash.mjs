// P3.4 t2:p34-clash (plan review M1): class I's graphics half. A pixel plotted with INK equal to its cell's paper is stored by the chip as the paper (HW's accepted rule, SCLD2_REGISTERS.md:112), so the next recolour of
// that cell loses it; Leap keeps the bit and shows it. This unit (a) pins the divergence on two recorded programs (c0, c1 of out/baseline/p34.json: Leap shows both pixels, LeapNext the later one only), (b) tests the
// witness (tests/lib/t3.mjs watchClash) that makes class I's detector unable to miss it: set for a program that plots with INK = PAPER on the narrow path, clear for a program that does not (also with INK above 7, which
// takes the chip's own rule), and (c) that classify() excuses the loss only with the witness (the generator refuses it otherwise).
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase, compare, watchClash, classify } from '../lib/t3.mjs';
import { CLASH_PROGRAMS } from '../lib/p34-cases.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [], env = ctxEnv(ctx), rec = JSON.parse(Buffer.from(ctx.file('out/baseline/p34.json')).toString('utf8'));
  ctx.file('tests/lib/p34-cases.mjs');   // an input of this unit (its programs)
  env.bank4 = ctx.syms('file:out/build/banks/4/bank.sym'); env.bank5 = ctx.syms('file:out/build/banks/5/bank.sym');   // P3.5 (code review L3): the witness also watches bank 5
  const go = (lines, id = 'x') => { let w; const k = { set: 'p34', id, lines, keys: [], maxi: 60_000_000, packages: [], post_lost: false, tags: [] }; const r = runCase(env, k, 'run', { onMachine: (m) => { w = watchClash(m, env.bank4, env.bank5); } }); return { k, rec: r.t3r, w }; };
  CLASH_PROGRAMS.forEach((lines, i) => {
    const want = rec.programs[`c${i}`], g = go(lines, `c${i}`);
    if (!want || g.rec.ce !== 0 || want.ce !== 0) { bad.push(`c${i}: not a clean run`); return; }
    const res = compare('t3r', g.k, want, g.rec, `t3r:p34:c${i}`, []), fields = res.diffs.map((d) => d.field);
    if (!fields.includes('pixels')) bad.push(`c${i}: LeapNext equals Leap: the clash divergence of HW's rule is not there (the unit pins it)`);
    if (!g.w.clash) bad.push(`c${i}: the witness was not set`);
    const d = res.diffs.find((x) => x.field === 'pixels');
    if (d && classify(g.k, want, d, 't3r', { clash: g.w.clash }) !== 'I') bad.push(`c${i}: classify with the witness is not class I`);
    // c0 ends with INK 0 on PAPER 7 in every cell, so the oracle's final screen shows no ink = paper cell and the old text-only detector missed it; c1 is also seen by that detector (its cells keep INK 7 on PAPER 7)
    if (i === 0 && d && classify(g.k, want, d, 't3r', { clash: false }) !== null) bad.push('c0: classify without the witness explained the difference (the old detector missed this one: the witness is what catches it)');
  });
  notes.push('the loss: INK 7 plot on PAPER 7 then a recolour (INK 0 plot in the cell, or after a LINE) loses the first pixel on LeapNext while Leap keeps it (recorded programs c0, c1); class I with the witness only');
  for (const [lines, want, why] of [
    [['CLS', 'INK 7', 'PLOT 10,10'], true, 'INK 7 on PAPER 7, PLOT'],
    [['CLS', 'INK 7', 'LINE 0,0 TO 20,5'], true, 'INK 7 on PAPER 7, LINE'],
    [['CLS', 'INK 0', 'PLOT 10,10', 'LINE 0,0 TO 20,5'], false, 'INK 0 on PAPER 7'],
    [['CLS', 'PAPER 0', 'INK 0', 'PLOT 1,1'], true, 'INK 0 on PAPER 0'],
    [['CLS', 'INK 200', 'PLOT 10,10', 'LINE 0,0 TO 20,5'], false, 'INK 200 (the chip\'s own rule, TXT_X): no clash emulation, so no witness'],
    [['CLS', 'PAPER 5', 'INK 5', 'CLS', 'PRINT "A";'], false, 'no pixel entry called'],
    [['CLS', 'PAPER 0', 'INK 200', 'PLOT 10,10'], false, 'PAPER 0, INK 200 (TXT_X set, ink bits 0 = paper): the wide path has no clash emulation (review L1, mutant m22)'],
    [['CLS', 'PAPER 0', 'INK 0', 'BRIGHT 1', 'PLOT 1,1'], true, 'INK 0 on PAPER 0 with BRIGHT 1: the paper is compared as 3 bits (review L1, mutant m36)'],
    [['CLS', 'PAPER 0', 'INK 0', 'FLASH 1', 'LINE 0,0 TO 20,5'], true, 'INK 0 on PAPER 0 with FLASH 1, LINE (review L1, mutant m36)'],
    [['CLS', 'INK 7', 'CIRCLE 100,100,20'], true, 'INK 7 on PAPER 7, CIRCLE (bank 5 PX_INK, P3.5 review L3)'],
    [['CLS', 'INK 7', 'BLOCK 10,10,20,20'], true, 'INK 7 on PAPER 7, BLOCK (bank 5 PX_INK)'],
    [['CLS', 'INK 7', 'CPLOT 5,5'], true, 'INK 7 on PAPER 7, CPLOT (bank 5 PX_INK)'],
    [['CLS', 'INK 0', 'CIRCLE 100,100,20', 'BLOCK 10,10,20,20'], false, 'INK 0 on PAPER 7, CIRCLE and BLOCK'],
    [['CLS', 'PAPER 0', 'INK 200', 'BLOCK 10,10,20,20'], false, 'INK 200, BLOCK: the wide path'],
    [['CLS', 'INK 0', 'CIRCLE 100,100,20', 'INK 7', 'FILL 100,100'], true, 'INK 7 on PAPER 7, FILL (bank 5 PX_INK)'],
    [['CLS', 'INK 0', 'CIRCLE 100,100,20', 'INK 0', 'FILL 100,100'], false, 'INK 0 on PAPER 7, CIRCLE and FILL'],
  ]) { const g = go(lines); if (g.w.clash !== want) bad.push(`witness for ${why}: ${g.w.clash}, want ${want}`); }
  notes.push('witness (watchClash on the PX_PLOT and B4_LINES of bank 4 and the PX_INK of bank 5, which the boxes, CIRCLE and FILL call, narrow path, INK = PAPER): set for INK 7 / PAPER 7 PLOT and LINE and INK 0 / PAPER 0, clear for INK 0 / PAPER 7, INK 200 and a program with no pixel call');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p34-clash');
