// P13.D stage 1 t2:p13d-fill-break (docs/parts/P13.D_drawing.md 3): BREAK during a FILL. VM_HALTED set at 20 status polls spread over the fill (and at the first): the cells painted are a run of the full fill's cells from the top,
// each either as before or as the full fill leaves it; at the first poll nothing changes; the loop is left within one frame and one cell. Once with the real keys (CAPS SHIFT + SPACE, seen by the interrupt): error 66.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { pressKeys } from '../../tools/machine.mjs';
import { runFill, watch5, bankSym, cellOf, ticks } from '../lib/p13d.mjs';

const BREAK = [[0, 0], [7, 0]];                               // CAPS SHIFT + SPACE
const FRAME = 58_800, CELL = 6_000;                           // T states (ticks / 8)

export default async function run(ctx) {
  const bad = [], notes = [];
  for (const [mode, lines, seed] of [[2, ['FOR x = 4 TO 250 STEP 4', 'LINE x,0 TO x,170', 'NEXT x'], [2, 100]], [5, ['CIRCLE 300,200,150', 'CIRCLE 300,200,40'], [300, 80]]]) {
    const prog = [`MODE ${mode}`, 'INK 0', 'PAPER 7', 'CLS', ...lines, 'INK 5', `FILL ${seed[0]},${seed[1]}`];
    const run1 = (atPoll, keys, program = prog) => {
      let polls = 0, setAt = null, start = null;
      const r = runFill(ctx, program, { onStart: (k) => watch5(k.m, [bankSym(ctx, 5, 'B5_FILL.busy')], () => {
        if (++polls === 1) start = ticks(k.m);
        if (polls !== atPoll) return;
        setAt = ticks(k.m);
        if (keys) pressKeys(k.m, BREAK, true); else k.m.memory.ram[k.S('VM_HALTED')] = 1;
      }) });
      const g = r.post, changed = [], partial = [];
      for (let c = 0; c < g.cols * g.rows; c++) changed.push(false);
      for (let i = 0; i < g.px.length; i++) if (g.px[i] !== r.pre.px[i]) changed[cellOf(g, i)] = true;
      for (let c = 0; c < g.recs.length; c++) if (g.recs[c].ink !== r.pre.recs[c].ink) changed[c] = true;
      return { r, start, polls, setAt, changed, wait: setAt === null ? null : (r.doneAt - setAt) / 8 };
    };
    const full = run1(0);
    const N = full.polls, order = full.changed.flatMap((v, i) => (v ? [i] : []));
    if (N < 40 || order.length < 20) bad.push(`mode ${mode}: the fill is too short for the test (${N} polls, ${order.length} cells)`);
    let partialRuns = 0, worst = 0;
    for (const at of [1, ...Array.from({ length: 20 }, (_, i) => 2 + Math.floor(i * (N - 3) / 20))]) {
      const b = run1(at), done = b.changed.flatMap((v, i) => (v ? [i] : []));
      if (done.join() !== order.slice(0, done.length).join()) bad.push(`mode ${mode} poll ${at}: the painted cells are not the first ${done.length} of the fill`);
      let torn = 0; for (let i = 0; i < b.r.post.px.length; i++) { const c = cellOf(b.r.post, i), want = b.changed[c] ? full.r.post.px[i] : b.r.pre.px[i]; if (b.r.post.px[i] !== want) torn++; }
      if (torn) bad.push(`mode ${mode} poll ${at}: ${torn} pixels of partly painted cells`);
      if (at === 1 && done.length) bad.push(`mode ${mode} poll 1: ${done.length} cells changed before painting began`);
      if (done.length && done.length < order.length) partialRuns++;
      if (b.wait === null) bad.push(`mode ${mode} poll ${at}: not reached`); else worst = Math.max(worst, b.wait);
    }
    if (worst > FRAME + CELL) bad.push(`mode ${mode}: ${Math.round(worst)} T from BREAK to the end of the FILL`);
    if (!partialRuns) bad.push(`mode ${mode}: no stop left a partial picture`);
    notes.push(`mode ${mode}: ${N} polls, ${order.length} cells; 21 stops give whole cells from the top (${partialRuns} partial), worst ${Math.round(worst)} T [M, simulator]`);
  }
  // the real keys: the lab's time for the pictures above is under a frame, so a snake of walls (many sweeps) takes the fill past several interrupts
  {
    const prog = ['MODE 6', 'INK 0', 'PAPER 7', 'CLS', 'FOR x = 8 TO 488 STEP 16', 'LINE x,0 TO x,370', 'LINE x+8,13 TO x+8,383', 'NEXT x', 'INK 5', 'FILL 2,100'];
    let polls = 0, setAt = null;
    const r = runFill(ctx, prog, { onStart: (k) => watch5(k.m, [bankSym(ctx, 5, 'B5_FILL.busy')], () => { if (++polls === 1) { setAt = ticks(k.m); pressKeys(k.m, BREAK, true); } }) });
    pressKeys(r.k.m, BREAK, false);
    let painted = 0, left = 0; for (let i = 0; i < r.post.px.length; i++) { if (r.post.px[i] !== r.pre.px[i]) painted++; }
    const wait = (r.doneAt - setAt) / 8;
    left = r.post.px.length - painted;
    if (r.ve !== 66 || wait > 2 * FRAME + CELL || painted > r.post.px.length / 2) bad.push(`real keys: error ${r.ve}, ${Math.round(wait)} T to the end of the FILL, ${painted} pixels painted`);
    notes.push(`real keys at the first poll of a snake fill in mode 6: the FILL ends after ${Math.round(wait)} T with ${painted} pixels painted, error 66`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 5).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p13d-fill-break');
