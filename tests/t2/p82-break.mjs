// P8.2 t2:p82-break: BREAK in the middle of SAVE ... PICTURE and LOAD ... PICTURE (mode 6, 28 blocks): error 66, handle 3 closed, the video window base ($48) back at its value (0: L8), slot 2 shows its own bank again
// (WIN_SH = WIN_POOL_LO), no half file after a SAVE, and a following SAVE and LOAD work.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost } from '../lib/p81.mjs';
import { runFrames, poke, peek } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const d = diskHost({ slow: 2 }); const k = kit(ctx, { disk: d });
  const base = () => k.m.added.video.windowBase;
  const slot2 = () => [peek(k.m, k.S('WIN_SH'), 1)[0], peek(k.m, k.S('WIN_POOL_LO'), 1)[0]];
  if (base() !== 0) bad.push(`the base before: ${base()}`);
  const mid = [];
  const broken = (lines, frames) => {
    k.program(lines); k.go(); runFrames(k.m, frames); mid.push(k.own()); poke(k.m, k.S('VM_HALTED'), [1]); k.wait(); k.ran = true;
    return { err: k.err(), own: k.own(), base: base(), slot: slot2() };
  };
  let r = broken(['MODE 6', 'CIRCLE 60,60,40', 'SAVE "BRK" PICTURE'], 60);
  if (d.get('BRK.TAP')) bad.push('a half file after BREAK in SAVE');
  if (r.err !== 66 || r.own !== 0 || r.base !== 0 || r.slot[0] !== r.slot[1]) bad.push(`BREAK in SAVE: ${JSON.stringify(r)}`);
  notes.push(`BREAK in SAVE: error ${r.err}, handle 3 closed, base ${r.base}, no file`);
  k.program(['MODE 6', 'CIRCLE 60,60,40', 'SAVE "OK6" PICTURE']); k.run();
  if (k.err() !== 0 || !d.get('OK6.TAP') || d.get('OK6.TAP').length !== 206722) bad.push(`a later SAVE: error ${k.err()}, ${d.get('OK6.TAP')?.length}`);
  r = broken(['MODE 1', 'LOAD "OK6" PICTURE'], 70);
  if (r.err !== 66 || r.own !== 0 || r.base !== 0 || r.slot[0] !== r.slot[1]) bad.push(`BREAK in LOAD: ${JSON.stringify(r)}`);
  notes.push(`BREAK in LOAD: error ${r.err}, handle 3 closed, base ${r.base}`);
  k.program(['LOAD "OK6" PICTURE']); k.run();
  if (k.err() !== 0 || k.own() !== 0 || base() !== 0) bad.push(`a later LOAD: error ${k.err()}`);
  if (mid.join() !== '8,8') bad.push(`handle 3 was not open when BREAK came: ${mid.join()}`);
  notes.push('a later SAVE (206,722 B in mode 6) and LOAD work; handle 3 was open at both BREAKs');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p82-break');
