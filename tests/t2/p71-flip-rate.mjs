// P7.1 t2:p71-flip-rate (faster FLIP wait, docs/parts/P7.1_code_review.md): over a sweep that lands $46 writes in every band (0-38, 39, 40-255, 256-261), FLIP never returns before the latch;
// a write below line 38 returns in the same frame (line 38 depends on whether the line read back is still 38); the pictures are whole and in order; one frame a flip in the fast band; at 1x and 8x.
// PICTURE changes in the fast band take one frame each. BREAK is taken inside both loops of the wait and $47 is still written. The mutants fastAlways, noHighCheck and fastAt40 fail.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, blocks, flipLog, bands, band, sweep, untilFlips, fastAlways, noHighCheck, fastAt40 } from '../lib/p71.mjs';
import { poke, runFrames } from '../../tools/machine.mjs';

function play(ctx, speed, patch = null) {
  const k = kit(ctx, { patch });
  k.program(sweep());
  if (speed !== 1) k.m.setSpeed(speed);
  const log = flipLog(k);
  k.go();
  const seen = untilFlips(k, log, 300, () => (k.v.mode === 2 ? blocks(k, k.v.shown).join(',') : 'x')).filter((s) => s !== '' && s !== 'x' && !s.includes(','));
  return { log, order: seen.filter((s, i) => s !== seen[i - 1]) };
}

export default async function run(ctx) {
  const bad = [], notes = [];
  for (const speed of [1, 8]) {
    const { log, order } = play(ctx, speed), h = bands(log);
    const wrongOrder = order.filter((s, i) => s !== String((i % 12) + 1));
    if (wrongOrder.length || order.length < 290) bad.push(`${speed}x: ${order.length} pictures seen, first out of order ${wrongOrder[0]}`);
    if (log.some((x) => x.early)) bad.push(`${speed}x: ${log.filter((x) => x.early).length} returns before the latch`);
    const slow = log.filter((x) => x.line < 38 && x.frames !== 0);
    if (slow.length) bad.push(`${speed}x: ${slow.length} writes below line 38 waited a frame (line ${slow[0].line})`);
    if (speed === 1) {
      for (const b of ['0-38', '39', '40-255', '256-261']) if (!h[b]) bad.push(`no write in band ${b}`);
      // one frame a flip: a fast-band flip returns in the frame it wrote in, so it cost no frame beyond the pass
      notes.push(`${log.length} flips, bands ${JSON.stringify(h)}, fast-band returns in the write's frame at line ${Math.max(...log.filter((x) => x.line < 38).map((x) => x.back))} or before`);
    }
  }
  // frames a flip for passes of 222-260 lines (two before the fast test)
  for (const n of [55, 60, 63]) {
    const k = kit(ctx);
    k.program(['FLIP', 'a = FRAMES()', 'FOR i = 1 TO 40', `FOR j = 1 TO ${n} : NEXT j`, 'FLIP', 'NEXT i', 'PRINT FRAMES() - a', 'INPUT a$']); k.run();
    const took = Number(k.text().map((r) => r.trim()).find((r) => /^\d+$/.test(r)));
    if (!(took >= 39 && took <= 42)) bad.push(`FOR j = 1 TO ${n}: 40 flips in ${took} frames`);
    notes.push(`N=${n}: 40 flips in ${took} frames`);
  }
  { // PICTURE d,s changing s, with the write in the fast band: one frame a change
    const k = kit(ctx);
    k.program(['a = FRAMES()', 'FOR i = 1 TO 20', 'FOR j = 1 TO 55 : NEXT j', 'PICTURE 1, 1', 'FOR j = 1 TO 55 : NEXT j', 'PICTURE 0, 0', 'NEXT i', 'PRINT FRAMES() - a', 'INPUT a$']); k.run();
    const took = Number(k.text().map((r) => r.trim()).find((r) => /^\d+$/.test(r)));
    if (!(took >= 39 && took <= 43)) bad.push(`40 PICTURE changes in ${took} frames`);
    notes.push(`40 PICTURE changes in ${took} frames`);
  }
  // BREAK inside the wait: VM_ERROR_CODE and VM_HALTED set (as the ISR does) at a $46 write, in the frame-counter loop (write in 40-200) and in the line loop (write below 30)
  for (const [where, lo, hi] of [['counter loop', 40, 200], ['line loop', 0, 29]]) {
    const k = kit(ctx); k.program(sweep());
    let hit = null;
    const log = flipLog(k, ({ line, value }) => { if (!hit && line >= lo && line <= hi) { poke(k.m, k.S('VM_ERROR_CODE'), [66]); poke(k.m, k.S('VM_HALTED'), [1]); hit = { line, value }; } });
    k.go(); k.wait(); runFrames(k.m, 2);
    const flip = log[log.length - 1];
    if (!hit || !flip) { bad.push(`BREAK, ${where}: no write in lines ${lo}-${hi}`); continue; }
    if (flip.drawn !== (flip.value ^ 1) || !flip.early) bad.push(`BREAK, ${where}: $47 = ${flip.drawn} after $46 = ${flip.value}, before the latch ${flip.early}`);
    if (k.cell('VM_ERROR_CODE')[0] !== 66 || k.v.drawn !== k.v.shown) bad.push(`BREAK, ${where}: error ${k.cell('VM_ERROR_CODE')[0]}, drawn ${k.v.drawn}, shown ${k.v.shown}`);
  }
  for (const [name, patch] of [['fastAlways', fastAlways], ['noHighCheck', noHighCheck], ['fastAt40', fastAt40]]) {
    const early = play(ctx, 1, patch).log.filter((x) => x.early);
    if (!early.length) bad.push(`the mutant ${name} passes`);
    else notes.push(`${name}: ${early.length} early (lines ${[...new Set(early.map((x) => band(x.line)))].join()})`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p71-flip-rate');
