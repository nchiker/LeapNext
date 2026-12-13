// P3.1 t2:p31-over: PRINT with OVER 1 over text XORs into the chip's picture and keeps the text under it (code review finding 3: skipping the hold in TXT_RUN let the stock writes redraw the cell, erasing it).
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, peek, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  return { S, SY, m, K, iok, type }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const ref = SETUP(ctx);   // a machine of its own for the two reference glyphs (its driver calls leave the CPU in a spin loop)
  ref.K.progScreen(); ref.K.call('GFX_CLS'); ref.K.put('A', 20, 0, 0x38); ref.K.put('_', 21, 0, 0x38);
  const A = cellOf(chipPicture(ref.m), 20, 0), U = cellOf(chipPicture(ref.m), 21, 0), want = A.map((b, i) => b ^ U[i]);
  const { m, type } = SETUP(ctx);
  for (const l of ['CLS', 'AT 0,0', 'PRINT "A";', 'AT 0,0', 'OVER 1', 'PRINT "_";']) type(l);
  type('RUN');
  const got = cellOf(chipPicture(m), 0, 0);
  if (got.join() !== want.join()) bad.push(`A then OVER 1 "_" reads ${got.map((b) => b.toString(16)).join(' ')}, want ${want.map((b) => b.toString(16)).join(' ')}`);
  if (got.join() === U.join()) bad.push('the text under the OVER print was erased');
  notes.push(`A, then OVER 1 "_" over it: the cell is A xor _ (${got.map((b) => b.toString(16).padStart(2, '0')).join(' ')}); the stock writes stay under the hold`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p31-over');
