// P10.3 t2:p103-memcopy (docs/parts/P10.1.md, As built P10.3): MEMCOPY sb,sa,tb,ta,n, the form of HW's *dma with the places the PLAN 1.7 allows: bank 255 = own RAM ($4000-$9FFF only), 256-319 = video memory (8 K banks, the
// address counts on: place address = (bank - 256) x 8192 + address, at most 524,287), 254 = fill (source only, the address is the value 0-255). Added memory (banks 0-223) and a fill target are error 15; a number out
// of range or a range past the end of its place is error 14; every number is checked before the first go, so a refused statement moves nothing. n = 0 does nothing; n = 4,096, 4,097 and 65,535 are one go, two
// goes and sixteen; an overlapping copy comes out as if the source had been read first; BREAK between goes ends the statement (the exit does DMA STOP).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit } from '../lib/p101.mjs';
import { watchOuts, stockPeek, stockPoke } from '../../tools/machine.mjs';

const VB = 312, VBASE = 56 * 8192;   // bank 312 = video memory address 458,752: the end of picture 2's area, nothing of the screen
export default async function run(ctx) {
  const bad = [], notes = [];
  const k = kit(ctx);
  const m = k.m, vram = k.v.ram;
  const own = (a, n) => Array.from(stockPeek(m, a, n)), setOwn = (a, b) => stockPoke(m, a, b);
  const vid = (a, n) => Array.from(vram.slice(a, a + n)), setVid = (a, b) => vram.set(b, a);
  const pat = (n, seed) => Array.from({ length: n }, (_, i) => (i * 7 + seed) & 255);
  const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const go = (lines, expectErr = 0) => { k.program([...lines, 'INPUT a$']); k.run(); const e = k.err(); if (expectErr !== null && e !== expectErr) bad.push(`${lines.join(' : ')}: error ${e} (want ${expectErr})`); if (e) k.dismiss(); else { k.enter(); k.enter(); } return e; };
  const gos = []; let sel = 0;
  watchOuts(m, (port, value) => { if ((port & 255) === 0x27) sel = value; else if ((port & 255) === 0x2F && sel === 0xF1 && value === 1) gos.push(1); });
  // 1. own RAM to video and back
  const A = pat(200, 3);
  setOwn(0x5000, A); setVid(VBASE + 100, new Array(200).fill(0)); setOwn(0x6000, new Array(200).fill(0));
  go([`MEMCOPY 255, 20480, ${VB}, 100, 200`]);
  if (!eq(vid(VBASE + 100, 200), A) || vram[VBASE + 99] !== 0 || vram[VBASE + 300] !== 0) bad.push('own to video: the 200 bytes are not there, or a neighbour changed');
  setOwn(0x5FFF, [0x5A]);
  go([`MEMCOPY ${VB}, 100, 255, 24576, 200`]);
  if (!eq(own(0x6000, 200), A) || own(0x5FFF, 1)[0] !== 0x5A) bad.push('video to own: the 200 bytes are not back');
  if (own(0x6000 + 200, 1)[0] !== 0) bad.push('video to own: the byte after the range changed');
  notes.push('own RAM to video memory and back: the bytes arrive, the neighbours do not change');
  // 2. the address counts on past the bank's 8 K: bank 312 address 8192 + 5 is bank 313 address 5
  go([`MEMCOPY 255, 20480, ${VB}, 8197, 10`]);
  if (!eq(vid(VBASE + 8197, 10), A.slice(0, 10))) bad.push('bank 312, address 8197 is not video address ' + (VBASE + 8197));
  go([`MEMCOPY 255, 24576, ${VB + 1}, 5, 10`]);
  if (!eq(vid(VBASE + 8197, 10), A.slice(0, 10))) bad.push('bank 313, address 5');
  notes.push('video address = (bank - 256) x 8192 + address, counting on');
  // 3. fill: own RAM and video memory, the value is the address's low byte
  go(['MEMCOPY 254, 171, 255, 28672, 300', `MEMCOPY 254, 0, ${VB}, 1000, 5`, `MEMCOPY 254, 255, ${VB}, 2000, 3`]);
  if (!eq(own(0x7000, 300), new Array(300).fill(171)) || own(0x7000 + 300, 1)[0] === 171) bad.push('fill 171 in own RAM');
  if (!eq(vid(VBASE + 1000, 5), [0, 0, 0, 0, 0]) || !eq(vid(VBASE + 2000, 3), [255, 255, 255])) bad.push('fill in video memory');
  notes.push('fill (bank 254) with 171, 0 and 255');
  // 4. overlap: as if the source had been read first (a copy up and a copy down)
  const B = pat(100, 11);
  setOwn(0x5000, B); go(['MEMCOPY 255, 20480, 255, 20490, 100']);
  if (!eq(own(0x5000 + 10, 100), B) || !eq(own(0x5000, 10), B.slice(0, 10))) bad.push('overlap up');
  setOwn(0x5000, B); go(['MEMCOPY 255, 20490, 255, 20480, 90']);
  if (!eq(own(0x5000, 90), B.slice(10)) || !eq(own(0x5000 + 90, 10), B.slice(90))) bad.push('overlap down');
  notes.push('an overlapping copy up and down is the memmove result');
  // 5. the go boundary: n = 4096 (one go), 4097 (two), 65535 (sixteen, video to video); the byte after the range is untouched
  for (const n of [4096, 4097]) {
    const S = pat(n + 1, n & 255);
    setOwn(0x4000, S.slice(0, 1)); setVid(VBASE, S);                        // the source: n + 1 bytes of video
    setOwn(0x4100, new Array(5000).fill(0xEE));
    gos.length = 0; go([`MEMCOPY ${VB}, 0, 255, 16640, ${n}`]);
    if (gos.length !== (n === 4096 ? 1 : 2)) bad.push(`n = ${n}: ${gos.length} go(es)`);
    if (!eq(own(0x4100, n), S.slice(0, n)) || own(0x4100 + n, 1)[0] !== 0xEE) bad.push(`n = ${n}`);
  }
  const big = pat(65535, 5); setVid(VBASE, big); setVid(48 * 8192, new Array(65535).fill(0)); setVid(48 * 8192 + 65535, [0x99]);
  gos.length = 0; go([`MEMCOPY ${VB}, 0, 304, 0, 65535`]);
  if (gos.length !== 16) bad.push(`n = 65535: ${gos.length} go(es)`);
  if (!eq(vid(48 * 8192, 65535), big) || vram[48 * 8192 + 65535] !== 0x99) bad.push('n = 65535');
  notes.push('n = 4,096, 4,097 and 65,535 are 1, 2 and 16 goes and copy every byte and not the one after');
  // 6. n = 0 does nothing (and no go), also with a valid pair
  setOwn(0x6000, new Array(10).fill(0x55)); gos.length = 0;
  go(['MEMCOPY 254, 9, 255, 24576, 0']);
  if (gos.length || !eq(own(0x6000, 10), new Array(10).fill(0x55))) bad.push(`n = 0: ${gos.length} go(es)`);
  gos.length = 0; go(['MEMCOPY 254, 9, 255, 24576, 1']);
  if (gos.length !== 1 || own(0x6000, 1)[0] !== 9 || own(0x6001, 1)[0] !== 0x55) bad.push(`n = 1: ${gos.length} go(es)`);
  notes.push('n = 0 makes no go');
  // 7. refusals: error code, and nothing moved (a sentinel in the target, and a valid statement first)
  const sentinel = () => { setOwn(0x6000, new Array(64).fill(0xEE)); setVid(VBASE + 4000, new Array(64).fill(0xEE)); };
  const intact = () => eq(own(0x6000, 64), new Array(64).fill(0xEE)) && eq(vid(VBASE + 4000, 64), new Array(64).fill(0xEE));
  const cases = [
    // [arguments, error]
    [`0, 0, 255, 24576, 10`, 15], [`223, 100, 255, 24576, 10`, 15], [`255, 20480, 0, 0, 10`, 15], [`255, 20480, 223, 0, 10`, 15],   // added memory, source and target
    [`224, 0, 255, 24576, 10`, 14], [`253, 0, 255, 24576, 10`, 14], [`255, 20480, 224, 0, 10`, 14], [`320, 0, 255, 24576, 10`, 14], [`511, 0, 255, 24576, 10`, 14], [`512, 0, 255, 24576, 10`, 14],
    [`255, 20480, 254, 5, 10`, 15], [`${VB}, 0, 254, 5, 10`, 15],                                                 // a fill is not a target
    [`254, 256, 255, 24576, 10`, 14], [`254, 1000, ${VB}, 4000, 10`, 14],                                           // a fill value over 255
    [`255, 16383, 255, 24576, 10`, 15], [`255, 0, 255, 24576, 10`, 15], [`255, 40960, 255, 24576, 10`, 15], [`255, 65535, 255, 24576, 1`, 15],   // own RAM: below $4000, at $A000 and above
    [`255, 20480, 255, 16383, 10`, 15], [`255, 20480, 255, 40960, 1`, 15],
    [`255, 40959, 255, 24576, 2`, 15], [`255, 20480, 255, 40959, 2`, 15], [`255, 16384, 255, 24576, 24577`, 15], [`254, 7, 255, 40000, 1000`, 15], // a range that runs past $9FFF
    [`255, 40960, 255, 24576, 0`, 15], [`255, 20480, 255, 16383, 0`, 15],                                          // n = 0 does not excuse a start outside
    [`319, 8192, 255, 24576, 1`, 14], [`319, 8191, 255, 24576, 2`, 14], [`${VB + 7}, 8191, 255, 24576, 2`, 14],   // the start or end past 524,287
    [`255, 24576, 319, 8191, 2`, 14], [`255, 24576, 319, 8192, 0`, 14], [`254, 1, ${VB}, 65535, 2`, 14],
    [`${VB}, 0, 255, 24576, 65536`, null], [`255, 24576, 255, 24576, -1`, null], [`-1, 0, 255, 24576, 10`, null], [`255, -1, 255, 24576, 10`, null], [`255, 24576, 255, 70000, 10`, null],
  ];
  for (const [args, want] of cases) {
    sentinel(); setOwn(0x6040, [1]);
    k.program(['MEMCOPY 254, 9, 255, 24640, 1', `MEMCOPY ${args}`, 'MEMCOPY 254, 8, 255, 24641, 1']);
    k.run();
    const e = k.err();
    if (want === null ? (e !== 14 && e !== 15) : e !== want) bad.push(`MEMCOPY ${args}: error ${e} (want ${want ?? '14 or 15'})`);
    if (!intact()) bad.push(`MEMCOPY ${args}: the target changed`);
    if (own(0x6040, 1)[0] !== 9) bad.push(`MEMCOPY ${args}: the statement before it did not run`);
    if (own(0x6041, 1)[0] === 8) bad.push(`MEMCOPY ${args}: the statement after it ran`);
    k.dismiss();
  }
  notes.push(`${cases.length} refused statements give 14 or 15 as designed and move nothing (the statement before ran, the one after did not)`);
  // 8. accepted edges
  setVid(VBASE + 65534, [1, 2]); setOwn(0x9FFE, [0, 0]);
  go([`MEMCOPY ${VB}, 65534, 255, 40958, 2`, `MEMCOPY 254, 6, ${VB}, 65534, 2`, 'MEMCOPY 254, 4, 255, 16384, 1']);
  if (own(0x9FFE, 2).join() !== '1,2' || vid(VBASE + 65534, 2).join() !== '6,6' || own(0x4000, 1)[0] !== 4) bad.push('edges: $9FFF, 524,287, $4000');
  setVid(55 * 8192 + 8191, [0x77]); setVid(56 * 8192, [0x88]); setOwn(0x6000, [0, 0, 0xEE]);
  go(['MEMCOPY 311, 8191, 255, 24576, 1', `MEMCOPY ${VB - 1}, 8192, 255, 24577, 1`]);
  if (own(0x6000, 3).join() !== '119,136,238') bad.push(`edges: bank 311 address 8191 and 8192 gave ${own(0x6000, 3)} (want 119,136,238)`);
  notes.push('the last byte of video memory, $9FFF and $4000 are accepted');
  // 9. BREAK between goes: the third go is the last (the flag is set as it starts), the statement ends, the next one does not run, and the exit's DMA STOP follows
  let n = 0, armed = false, stops = 0;
  watchOuts(m, (port, value) => {
    if ((port & 255) === 0x27) sel = value;
    else if ((port & 255) === 0x2F && sel === 0xF1) { if (value === 1 && armed && ++n === 3) k.brk(); else if (value === 0 && armed && n >= 3) stops++; }
  });
  setVid(VBASE, new Array(65535).fill(0xEE)); setOwn(0x6000, [0xEE]);
  k.program(['MEMCOPY 254, 77, ' + VB + ', 0, 65535', 'MEMCOPY 254, 1, 255, 24576, 1', 'INPUT a$']);
  armed = true; k.run(); armed = false;
  const filled = vid(VBASE, 65535).findIndex((x) => x !== 77);
  if (n !== 3 || filled !== 3 * 4096 || own(0x6000, 1)[0] !== 0xEE || stops < 1 || (k.hw(0xF1) & 1) !== 0) bad.push(`BREAK after the third go: ${n} go(es), ${filled} bytes filled (want ${3 * 4096}), next statement ${own(0x6000, 1)[0] === 0xEE ? 'did not run' : 'ran'}, ${stops} DMA STOP(s), MORE = ${k.hw(0xF1) & 1}`);
  k.dismiss();
  // the machine copies on afterwards: the same statement without BREAK moves it all
  go(['MEMCOPY 254, 78, ' + VB + ', 0, 65535']);
  if (vid(VBASE, 65535).some((x) => x !== 78)) bad.push('after a BREAK the same copy did not finish');
  notes.push('BREAK after the third go: exactly three goes, 12,288 bytes, the next statement does not run, DMA STOP follows; the next copy is whole');
  // 10. a typed line and LIST
  k.type(':MEMCOPY 254, 33, 255, 24576, 4');
  if (!eq(own(0x6000, 5).slice(0, 4), [33, 33, 33, 33])) bad.push('typed MEMCOPY: ' + own(0x6000, 5));
  k.key([32]); k.wait();
  k.program(['MEMCOPY 255, 20480, 312, 0, 100']); k.type('LIST');
  if (!k.text().some((r) => /MEMCOPY 255, ?20480, ?312, ?0, ?100/.test(r))) bad.push(`LIST: ${k.text().filter((r) => r.trim()).join(' / ')}`);
  k.key([32]); k.wait();
  notes.push('a typed MEMCOPY works and the stored line LISTs back');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 6).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p103-memcopy');
