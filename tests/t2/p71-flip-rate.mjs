// P7.1 t2:p71-flip-rate (faster FLIP wait, docs/parts/P7.1_code_review.md): over a sweep that lands $46 writes in every band (0-38, 39, 40-255, 256-261), FLIP never returns before the latch;
// a write below line 38 returns in the same frame (line 38 depends on whether the line read back is still 38); the pictures are whole and in order; one frame a flip in the fast band; at 1x and 8x.
// PICTURE changes in the fast band take one frame each. BREAK is taken inside both loops of the wait and $47 is still written. The mutants fastAlways, noHighCheck and fastAt40 fail.
// Start phase (stop ruling, docs/parts/P9.1_stop_ruling.md): the fast-test boundary checks (fastAt40, the band-39 write) need one $46 write of the sweep (one in about 300) to land in line 39 early enough that the line read back is still 39,
// so they depend on the raster phase at which RUN starts, which any change in NEW, the editor or the compiler moves. Measured (build 51dd19c597fa, start delayed 0-508 T in 4-T steps): only 24 of 128 phases catch fastAt40 (clusters about 70 T apart).
// (P12.1 re-measurement: see BASES below, the second lever.) The unit therefore scans 36 start phases (0-140 T, 4-T steps, two periods; play() delays the RUN key by d T while the CPU waits in the key loop: only the raster phase moves, no ROM code changes). A mutant must be caught at some phase; where it
// is caught at a phase other than 0 the real ROM is run at that phase and must show no early return. The band check scans the same phases. No assertion about the real ROM is weakened.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, later, blocks, flipLog, bands, band, sweep, untilFlips, fastAlways, noHighCheck, fastAt40 } from '../lib/p71.mjs';
import { poke, runFrames } from '../../tools/machine.mjs';

const PHASES = Array.from({ length: 36 }, (_, i) => i * 4);   // T of delay before the RUN key: 0-140 T
// P12.1 measurement (full run, build 09691959ed7c, scratch probe): fastAt40 is caught at none of the start phases 0-508 T in 4-T steps (128 runs) nor 1-140 T in 1-T steps (140 runs): the writes in line 39 all land too late in the line,
// because the writes' lines follow from the code's speed. Varying the pass length (sweep base 20-60, delay 0, 41 runs) catches it at 21 of 41 bases (21 22 24 25 26 27 28 31 35 36 39 40 41 43 49 50 52 54 57 58 60); the real ROM returned early at none of them.
const BASES = Array.from({ length: 40 }, (_, i) => 21 + i);   // sweep(verb, 300, base): the busy-loop base of FOR j = 1 TO base + i/2

function play(ctx, speed, patch = null, delay = 0, base = 30) {
  const k = kit(ctx, { patch });
  k.program(sweep('', 300, base));
  if (speed !== 1) k.m.setSpeed(speed);
  const log = flipLog(k);
  later(k, delay);   // the CPU is parked in the key wait (IO_READ_KEY) after the program was typed: this takes the RUN key delay T later (only the sweep's raster phase moves)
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
      for (const b of ['0-38', '39', '40-255', '256-261']) {
        if (h[b]) continue;
        let found = null;                                        // a band this run misses: scan the other pass lengths, then the other phases (real ROM, first hit wins); every such run must show no early return
        for (const [d, base] of [...BASES.filter((x) => x !== 30).map((x) => [0, x]), ...PHASES.slice(1).map((x) => [x, 30])]) {
          const r = play(ctx, 1, null, d, base);
          if (r.log.some((x) => x.early)) { bad.push(`band ${b}: ${r.log.filter((x) => x.early).length} returns before the latch at phase ${d} T, base ${base}`); found = -1; break; }
          if (bands(r.log)[b]) { found = `phase ${d} T, base ${base}`; break; }
        }
        if (found === null) bad.push(`no write in band ${b} at any of the ${BASES.length} pass lengths or ${PHASES.length} start phases`);
        else if (found !== -1) notes.push(`band ${b} reached at ${found}`);
      }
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
    let early = [], at = -1, base = 30;
    for (const d of PHASES) {
      early = play(ctx, 1, patch, d).log.filter((x) => x.early);
      if (early.length) { at = d; break; }
    }
    // Second lever (P12.1 full run: at base 30 no start phase of 0-508 T in 4-T steps, nor of 0-140 T in 1-T steps, catches fastAt40; the sweep's write lines depend on the code's speed). The pass length is varied instead: BASES.
    if (at < 0) for (const b of BASES) {
      early = play(ctx, 1, patch, 0, b).log.filter((x) => x.early);
      if (early.length) { at = 0; base = b; break; }
    }
    if (at < 0) { bad.push(`the mutant ${name} passes at all ${PHASES.length} start phases (0-140 T) and all ${BASES.length} pass lengths (base ${BASES[0]}-${BASES[BASES.length - 1]})`); continue; }
    if ((at > 0 || base !== 30) && play(ctx, 1, null, at, base).log.some((x) => x.early)) bad.push(`the real ROM returns early at phase ${at} T, base ${base} (the mutant ${name} was caught there)`);
    notes.push(`${name}: ${early.length} early at phase ${at} T${base !== 30 ? `, base ${base}` : ''} (lines ${[...new Set(early.map((x) => band(x.line)))].join()})`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p71-flip-rate');
