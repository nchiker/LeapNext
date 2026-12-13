// P3.1 t1:p31-init: GFX_SET_MODE when $41 = 4 does not rewrite the mode (picture and records kept); when $41 = 0 it initialises.
import { pathToFileURL } from 'node:url';
import { LINK_NORMAL, textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); return { S, m, K }; };   // P4.7a: after boot the chip is in the editor's mode 4: GFX_SET_MODE keeps the picture there
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m, K } = SETUP(ctx);
  K.put('KEEP', 6, 6, 0x16);
  K.call('GFX_SET_MODE', { a: 0 });
  if (!chipText(m)[6].includes('KEEP') || (chipRecord(m, 6, 6).paper & 7) !== 2) bad.push('GFX_SET_MODE with $41 = 4 rewrote the picture or the records');
  chipPort(m, 0x41, 0);
  if (chipState(m).mode === 4) bad.push('the plant ($41 = 0) did not take');
  K.call('GFX_SET_MODE', { a: 0 });
  const s = chipState(m); if (s.mode !== 4 || s.regset !== 1 || s.link !== LINK_NORMAL) bad.push(`after init from mode 0: mode ${s.mode}, regset ${s.regset}, link ${s.link}`);
  K.call('GFX_CLS'); K.put('AFTER', 2, 2); if (!chipText(m)[2].includes('AFTER')) bad.push('no text after the re-init');
  notes.push('GFX_SET_MODE with $41 = 4 (the editor) keeps picture and records; with $41 = 0 it initialises (mode 4, set 1, link 0) and text works');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-init');
