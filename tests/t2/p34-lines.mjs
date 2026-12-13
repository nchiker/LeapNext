// P3.4 t2:p34-lines (plan review M5, replacing the proposed `p34-line-model`): LeapNext's own line, B4_E_LINE reached through a far-call stub (P3.6: the slot-0 stub GFX_LINE is deleted) and the far-call gate (bank 4 B4_E_LINE: command 8 at the start point, command 7 to the
// end), drawn on a cleared screen for 3,212 lines, against the hash of the stock bitmap that Leap's REAL GFX_LINE made for the same ends (tools/oracle-p34.mjs, out/baseline/p34.json: every dx, dy from -24 to 24 around (128,96),
// 800 fixed-seed random lines, 11 corner and tie lines). No model and no simulator-only script: the pixels are the "set = not the cell's paper" bits of the chip's picture in the stock layout, which is the bitmap Leap writes.
// A line is also drawn with the print attribute's recolour path (attribute 7 over the cleared $38 cells). Cases come from tests/lib/p34-cases.mjs; the unit never runs Leap.
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { LINK_NORMAL, textKit, chipPicture, chipState, poke, portTrace, pollCheck } from '../../tools/machine.mjs';
import { lineCases } from '../lib/p34-cases.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], S = (n) => ctx.sym('build-home', n), sha = (b) => createHash('sha256').update(b).digest('hex');
  const rec = JSON.parse(Buffer.from(ctx.file('out/baseline/p34.json')).toString('utf8')), lock = JSON.parse(Buffer.from(ctx.file('p34.lock.json')).toString('utf8'));
  if (sha(Buffer.from(ctx.file('out/baseline/p34.json'))) !== lock.sha256) bad.push('out/baseline/p34.json does not match p34.lock.json');
  if (sha(Buffer.from(ctx.file('tests/lib/p34-cases.mjs'))) !== rec.cases_sha256) bad.push('tests/lib/p34-cases.mjs changed since the oracle was recorded');
  const m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); K.progScreen();   /* P4.7a: the narrow driver runs on the program's screen (mode 2) */
  const STUB = 0xF940; poke(m, STUB, [0xCD, S('FARCALL') & 255, S('FARCALL') >> 8, 4, S('B4_E_LINE') & 255, S('B4_E_LINE') >> 8, 0xC9]);
  const cases = lineCases(), X0 = S('GFX_LINE_X0'), AT = S('GFX_LINE_ATTR'), OV = S('GFX_LINE_OVER');
  if (cases.length !== rec.lines.length) bad.push(`${cases.length} cases, ${rec.lines.length} recorded`);
  let diff = 0, first = null; const tr = portTrace(m);
  cases.forEach(([x0, y0, x1, y1], i) => {
    K.call('GFX_CLS');
    poke(m, X0, [x0, y0, x1, y1]); poke(m, AT, [7]); poke(m, OV, [0]);
    K.call(STUB);
    const h = sha(chipPicture(m).subarray(0, 6144)).slice(0, 16);   // the bitmap of "set" pixels in the stock layout
    if (h !== rec.lines[i]) { diff++; first ??= `${x0},${y0} to ${x1},${y1}`; }
  });
  tr.stop();
  const pc = pollCheck(tr.ev);
  if (pc.bad.length) bad.push(`R8: ${pc.bad[0]}`);
  if (diff) bad.push(`${diff} of ${cases.length} lines differ from Leap's real GFX_LINE; first ${first}`);
  if (chipState(m).link !== LINK_NORMAL) bad.push(`$45 is ${chipState(m).link} after the lines, want 0`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `${cases.length} lines (dx, dy -24..24 around (128,96), 800 fixed-seed random, 11 corners and ties) through B4_E_LINE (a far-call stub of the same contract; GFX_LINE is deleted) and the gate equal Leap's real GFX_LINE pixel for pixel; R8 held over ${pc.commands} commands; $45 = 0` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p34-lines');
