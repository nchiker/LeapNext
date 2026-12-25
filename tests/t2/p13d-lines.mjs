// P13.D stage 2b t2:p13d-lines (docs/parts/P13.D_drawing.md 4.2): PLOT, LINE and CIRCLE write parameter 15 before every command 7, 8 and (stage 4, CIRCLE) 14: 2 (the colour rule) in modes 1-2 with INK and PAPER 0-7, also on the second
// picture and with a window open; 0 with an 8-bit colour, in modes 3-6 and after LOAD ... PICTURE. The cells of picture 1 show it. Mutant: the rule helper answers 0.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker, patchBank, diskHost } from '../lib/p127.mjs';
import { portTrace } from '../../tools/machine.mjs';

const DRAW = ['PLOT 5, 5', 'LINE 10, 10 TO 40, 30', 'CIRCLE 100, 100, 3'];
// -> [the parameter 15 values seen at commands 7, 8 and 14 (distinct), how many commands, commands without a fresh write of 15]
function trace(ev) {
  let idx = 0, fresh = false, value = null, count = 0, stale = 0; const seen = new Set();
  for (const e of ev) {
    if (!e.w) continue;
    if (e.sel === 0x50) idx = e.v;
    else if (e.sel === 0x51) { if (idx === 15) { fresh = true; value = e.v; } idx = (idx + 1) & 255; }
    else if (e.sel === 0x52) { if (e.v === 7 || e.v === 8 || e.v === 14) { count++; if (!fresh) stale++; else seen.add(value); } fresh = false; }
  }
  return [[...seen].join(), count, stale];
}

export default async function run(ctx) {
  const { bad, is, result } = checker();
  const ports = (setup) => {
    const k = kit(ctx, { disk: diskHost() }); const t = portTrace(k.m);
    const r = k.run([...setup, ...DRAW]); t.stop(); const out = [r.ce, r.ve, ...trace(t.ev)]; k.done(); return out;
  };
  const cases = [['mode 1', ['MODE 1'], '2'], ['mode 2', ['MODE 2'], '2'], ['mode 2 INK 200', ['INK 200'], '0'], ['mode 2 PAPER 9', ['PAPER 9'], '0'],
    ['mode 3', ['MODE 3'], '0'], ['mode 4', ['MODE 4'], '0'], ['mode 5', ['MODE 5'], '0'], ['mode 6', ['MODE 6'], '0'],
    ['the second picture', ['PICTURE 1, 0'], '2'], ['after FLIP', ['FLIP'], '2'], ['a window open', ['WINDOW 1, 20, 18, 8, 4'], '2'],
    ['after LOAD PICTURE', ['SAVE "L" PICTURE', 'LOAD "L" PICTURE'], '0'], ['after LOAD PICTURE, picture 1', ['SAVE "L" PICTURE', 'LOAD "L" PICTURE', 'PICTURE 1, 1'], '0'],
    ['after LOAD PICTURE and MODE', ['SAVE "L" PICTURE', 'LOAD "L" PICTURE', 'MODE 2'], '2']];
  let commands = 0;
  for (const [tag, setup, want] of cases) {
    const [ce, ve, seen, n, stale] = ports(setup); commands += n;
    is(tag, [ce, ve, seen, n >= 4, stale], [0, 0, want, true, 0]);
  }
  // the records: a PLOT and a LINE in PAPER 5 on picture 1 (rule on) and after LOAD PICTURE (rule off)
  const papers = (setup, patch) => {
    const k = kit(ctx, { patch, disk: diskHost() }); k.run([...setup, 'PICTURE 1, 1', 'INK 2 : PAPER 5', 'PLOT 4, 4', 'LINE 80, 80 TO 87, 80']);
    const v = k.m.added.video, out = [v.record(0, 1).paper, v.record(10 * 32 + 10, 1).paper]; k.done(); return out.join();
  };
  is('the records of picture 1', papers([]), '5,5');
  is('the records of picture 1 after LOAD PICTURE', papers(['SAVE "L" PICTURE', 'LOAD "L" PICTURE']), '7,7');
  if (papers([], patchBank(4, 'PX_RULE', 8, [0xE6, 2], [null, 0])) === '5,5') bad.push('the mutant without the colour rule passes');
  return result(`${cases.length} set-ups: parameter 15 is written before every command 7, 8 and 14 (${commands} commands): 2 with the colour rule, 0 without; the second picture's records follow it, a loaded picture's do not; mutant seen`);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p13d-lines');
