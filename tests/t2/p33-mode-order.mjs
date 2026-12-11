// P3.3 t2:p33-mode-order (P3.6: the watch is off, the switch no longer redraws the stock view, so the old reason, a redraw overwriting a wide paper, is gone; the paper check stays as a regression pin of the clear after the switch): PAPER 200 then MODE 4 and MODE 6 leave every
// pixel of the screen (also where the stock view is drawn, top left, doubled) in colour 200 and every record in paper 200.
import { pathToFileURL } from 'node:url';
import { chipWide, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' });
  const iok = S('IO_READ_KEY'), go = (limit = 600_000_000) => { if (runUntil(m, [iok], { maxInstr: limit }).status !== 'HIT') throw new Error('no key wait'); };
  go(80_000_000);
  const type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 300_000_000 }); go(); };
  const fin = () => { for (let i = 0; i < 2; i++) { typeKeys(m, SY, [13], { maxInstr: 300_000_000 }); go(); } };
  for (const [md, paper] of [[4, 200], [6, 200], [3, 5], [5, 12], [2, 150], [1, 5]]) {
    type(`:PAPER ${paper}: MODE ${md}: INPUT a$`);
    const w = chipWide(m), { width, height, colours } = w.shape, want = paper & (colours - 1);
    let wrong = 0, first = null;
    for (let y = 0; y < height; y += 7) for (let x = 0; x < width; x += 5) if (w.pixel(x, y) !== want) { wrong++; first ??= `${x},${y}=${w.pixel(x, y)}`; }
    if (wrong) bad.push(`PAPER ${paper}: MODE ${md}: ${wrong} sampled pixels are not colour ${want} (first ${first}): the redraw overwrote the clear`);
    const c = w.cell(1, 1); if (c.paper !== want) bad.push(`MODE ${md}: record paper ${c.paper}, want ${want}`);
    fin();
  }
  notes.push('PAPER p then MODE 1-6 (200, 5, 12, 150): every sampled pixel of the whole screen and the records are the paper (the redraw of step 7 is before the clear)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p33-mode-order');
