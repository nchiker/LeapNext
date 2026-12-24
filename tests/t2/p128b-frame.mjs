// P12.8b t2:p128b-frame: "go" is off while the records are written, so all 64 change in one frame; the layer, visibility, "with flip" and CAMERA are left alone; PLAY plays through it. Two arrays a frame run at full rate. Mutants: no join; "go" left on; \$61 selected before MAP_DATA.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, patchBank, runFrames, bankSym } from '../lib/p128.mjs';
import { watchOuts, typeKeys, poke } from '../../tools/machine.mjs';

// 64 sprites in a column, then moved right by 1 again and again
const LOOP = ['DIM s(64, 4)', 'FOR i = 0 TO 63 : s(i, 0) = 10 : s(i, 1) = i : s(i, 2) = 1 : s(i, 3) = 0 : NEXT i', 'MOVE s(,)', 'FOR t = 1 TO 60', 'MOVE s(,)', 'NEXT t'];

export default async function run(ctx) {
  const bad = [];
  const is = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
  // the writes of one run: every $61 byte must be written while the last $64 write had "go" (bit 1) off
  const writes = (lines, patch) => {
    const k = kit(ctx, { patch }); let sel = 0, ctl = 0, data = 0, on = 0, last = 0;
    watchOuts(k.m, (port, value) => { if ((port & 255) === 0x27) sel = value; else if ((port & 255) === 0x2F) { if (sel === 0x64) ctl = last = value; else if (sel === 0x61) { data++; if (ctl & 2) on++; } } });
    const r = k.run(lines);
    return { k, r, data, on, last };
  };
  const one = ['DIM s(64, 2)', 'FOR i = 0 TO 63 : s(i, 0) = i : s(i, 1) = 2 * i : NEXT i', 'MOVE s(,)'];
  {
    const w = writes(one);
    is('64 rows, 4 bytes each, none with go on; go set at the end', [w.r.ve, w.data, w.on, w.last & 2], [0, 256, 0, 2]);
    is('row 63', w.k.rec(63).slice(0, 2), [63, 126]);
    w.k.done();
  }
  if (!writes(one, patchBank(1, 'B1_SPRS', 360, [0xE6, 0x05], [0xF6, 0x02])).on) bad.push('the mutant that leaves "go" on passes');
  {
    // a map between selecting $61 and writing: the chip's selected register is another one by then
    const mut = (banks, home, c) => {
      const b1 = 8192, map = bankSym(c, 1, 'SPR_ROWMAP'), out = 0xF56C;   // SPR_OUT = S5_BUF
      let free = b1 + 0x1FFF - 16; const at = free - b1 + 0x2000;
      banks.set([0xCD, map & 255, map >> 8, 0x21, out & 255, out >> 8, 0x06, 0x04, 0xC9], free);
      patchBank(1, 'B1_SPRS', 360, [0x21, out & 255, out >> 8, 0x06, 0x04], [0xCD, at & 255, at >> 8, 0, 0])(banks, home, c);
    };
    const w = writes(one, mut);
    if (w.data === 256 && w.k.rec(63).slice(0, 2).join() === '63,126') bad.push('the mutant that maps after selecting $61 passes');
  }
  {
    // every frame of a running loop shows all 64 at the same x
    const k = kit(ctx); k.prog([...LOOP, 'INPUT q$']);
    typeKeys(k.m, k.SY, [82, 85, 78]); poke(k.m, k.S('KBD_LASTK'), [13]); poke(k.m, k.S('KBD_KEYHIT'), [1]);   // RUN, and not waited for
    let frames = 0, mixed = 0; const seen = new Set();
    for (let f = 0; f < 600; f++) { runFrames(k.m, 1); const xs = new Set(Array.from({ length: 64 }, (_, n) => k.rec(n)[0])); frames++; if (xs.size > 1) mixed++; else seen.add([...xs][0]); }
    is('frames with mixed records', mixed, 0);
    if (seen.size < 10) bad.push(`the loop was seen at only ${seen.size} positions in ${frames} frames: the test proves nothing`);
  }
  {
    const k = kit(ctx), r = k.run(['SPRITE 0, 1, 1, 3 : SPRITE 1, 2, 2, 4, 2 : HIDE 1', 'CAMERA 8, 8', 'DIM s(2, 2)', 's(0, 0) = 30 : s(0, 1) = 31 : s(1, 0) = 40 : s(1, 1) = 41', 'MOVE s(,)']);
    is('visible and hidden kept, screen coordinates under CAMERA', [r.ve, k.rec(0), k.rec(1), k.v.sprites.on], [0, [30, 31, 3, 1], [40, 41, 4, 4], true]);
    k.done();
  }
  {
    const k = kit(ctx), r = k.run(['PLAY "cdefgabcdefgab"', ...one, 'PRINT "p"; PLAY()']);
    is('PLAY runs on through 64 rows', [r.ce, r.ve, r.rows.includes('p1')], [0, 0, true]);
    k.done();
  }
  {
    // a loop paced to the frames: PAUSE 1 returns before the records are copied (line 39), and a short MOVE s(,) that did not wait would cancel its own update every time
    const paced = ['MODE 5', 'DIM s(2, 4)', 's(0, 2) = 4 : s(0, 3) = 4 : s(1, 0) = 400 : s(1, 2) = -4 : s(1, 3) = 3', 'MOVE s(,)', 'FOR t = 1 TO 600 : MOVE s(,) : PAUSE 1 : NEXT t', 'INPUT q$'];
    const seen = (patch) => {
      const k = kit(ctx, { patch }); k.prog(paced);
      typeKeys(k.m, k.SY, [82, 85, 78]); poke(k.m, k.S('KBD_LASTK'), [13]); poke(k.m, k.S('KBD_KEYHIT'), [1]);
      const at = new Set(); for (let f = 0; f < 200; f++) { runFrames(k.m, 1); at.add(k.rec(0).slice(0, 2).join()); }
      k.F.wait();   // to the INPUT: a unit ends at HOME
      return at.size;
    };
    const n = seen(null);
    if (n < 50) bad.push(`PAUSE 1 loop: only ${n} places shown in 200 frames`);
    const m = seen(patchBank(1, 'B1_SPRS', 360, [0xE6, 0x06, 0xFE, 0x02], [0xE6, 0x06, 0xFE, 0xFF]));
    if (m >= 50) bad.push(`the mutant that does not wait passes (${m} places)`);
  }
  {
    // a loop with no PAUSE: a short MOVE s(,) runs once a frame, not once in two
    const rate = (patch) => { const k = kit(ctx, { patch }), r = k.run(['DIM s(8, 4)', 'MOVE s(,)', 't = FRAMES()', 'FOR j = 1 TO 100 : MOVE s(,) : NEXT j', 'PRINT FRAMES() - t']); k.done(); return Number(r.rows[0]); };
    const n = rate(null);
    if (!(n <= 130)) bad.push(`100 MOVE s(,) of 8 rows took ${n} frames`);
    if (rate(patchBank(1, 'B1_SPRS', 360, [0x79, 0xD3, 0x2F], [0, 0, 0])) <= 130) bad.push('the mutant without the $62 write passes');
  }
  {
    // FLIP's "with flip" (bit 2) set: no wait (the update is for the next FLIP), so the program ends
    const k = kit(ctx), r = k.run(['FLIP', 'DIM s(1, 2)', 's(0, 0) = 7 : s(0, 1) = 8', 'MOVE s(,)', 'MOVE s(,)', 'MOVE s(,)', 'PRINT "end"', 'FLIP']);
    is('three MOVE s(,) before one FLIP', [r.ce, r.ve, k.rec(0).slice(0, 2)], [0, 0, [7, 8]]);
    k.done();
  }
  {
    // two arrays in one frame: the second MOVE s(,) joins the first's waiting update, so the loop still runs once a frame
    const two = ['DIM a(4, 4) : DIM b(4, 4)', 'FOR i = 0 TO 3 : a(i, 1) = 20 * i : a(i, 2) = 1 : b(i, 1) = 20 * i + 80 : b(i, 2) = 1 : NEXT i', 'MOVE a(,) : MOVE b(,), 8', 't = FRAMES()', 'FOR j = 1 TO 100 : MOVE a(,) : MOVE b(,), 8 : PAUSE 1 : NEXT j', 'PRINT FRAMES() - t'];
    const go = (patch) => { const k = kit(ctx, { patch }), r = k.run(two), x = [k.rec(0)[0], k.rec(8)[0]]; k.done(); return { frames: Number(r.rows[0]), x }; };
    const n = go(null);
    if (!(n.frames <= 130)) bad.push(`100 passes over two arrays took ${n.frames} frames`);
    is('both arrays moved', n.x, [101, 101]);
    const m = go(patchBank(1, 'B1_SPRS', 360, [0xBE, 0x30, null], [0xBE, 0x00, 0x00]));
    if (m.frames <= 130) bad.push(`the mutant that never joins passes (${m.frames} frames)`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : '"go" off during the writes, all 64 change in one frame, hidden, shown, CAMERA and PLAY unaffected, a PAUSE 1 loop shows every update; a tight loop runs once a frame, also with two arrays; five mutants seen' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p128b-frame');
