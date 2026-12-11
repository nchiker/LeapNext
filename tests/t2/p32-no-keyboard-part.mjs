// P3.2 t2:p32-no-keyboard-part: without the keyboard part ($04 bit 3 reads 0; tools/machine.mjs hideKeysPart makes the machine read it so before boot) NK_INIT sets NK_PRESENT = 0 and does NOT write $24;
// the interrupt then does no chip port access at all (NK_SAMPLE returns at once); a native key held is ignored; the stock matrix keys still work. Control: the same machine with the part gives the key.
import { pathToFileURL } from 'node:url';
import { fileKit, hideKeysPart, isrTrace, runFrames, poke, peek, pressKeys, nativeKey, spinLoop } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [];
  const LASTK = SY.get('KBD_LASTK'), HIT = SY.get('KBD_KEYHIT');
  const make = (hide) => { const m = ctx.machine('full', { images: 'build' }); if (hide) hideKeysPart(m); fileKit(m, SY).boot(); spinLoop(m); return m; };
  const press = (m, f) => { poke(m, HIT, [0]); poke(m, LASTK, [0]); f(true); runFrames(m, 4); const r = [peek(m, LASTK)[0], peek(m, HIT)[0] !== 0]; f(false); runFrames(m, 3); return r; };
  const m = make(true);
  if (peek(m, SY.get('NK_PRESENT'))[0] !== 0) bad.push('NK_PRESENT is not 0 on a machine without the part');
  if (m.keyboard.quiet) bad.push('$24 bit 0 was written on a machine without the part');
  const tr = isrTrace(m); runFrames(m, 3); tr.stop();
  if (tr.ev.length) bad.push(`${tr.ev.length} chip port access(es) in the interrupt with the part absent, e.g. ${JSON.stringify(tr.ev[0])}`);
  const [c, hit] = press(m, (d) => nativeKey(m, 3, d));
  if (hit) bad.push(`a native DOWN was taken without the part (code ${c})`);
  const [a, ahit] = press(m, (d) => pressKeys(m, [[1, 0]], d));
  if (!ahit || a !== 97) bad.push(`the stock key A gave ${a} (latched ${ahit}) without the part, wanted 97`);
  const w = make(false), [c2, hit2] = press(w, (d) => nativeKey(w, 3, d));
  if (!hit2 || c2 !== 2) bad.push(`control: with the part a native DOWN gave ${c2} (latched ${hit2}), wanted 2`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : 'part absent: NK_PRESENT 0, $24 untouched, no port access in the interrupt, native DOWN ignored, stock A still 97; control with the part: DOWN = 2' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p32-no-keyboard-part');
