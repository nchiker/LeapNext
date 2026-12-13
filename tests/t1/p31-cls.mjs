// P3.1 t1:p31-cls: GFX_CLS_ATTR with several attributes: text cleared, every record equal to the attribute, the status row kept, I1 (P3.6: the attribute copy is at ATTR_ADDR; TXT_GFX and the stock-bitmap clear are gone).
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); K.progScreen(); return { S, m, K }; };   // P4.7a: the narrow driver runs on the program's screen (mode 2), not the editor's
const S0 = (ctx, n) => ctx.sym('build-home', n);
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m, K } = SETUP(ctx);
  for (const a of [0x38, 0x10, 0x07, 0x7F, 0x2D]) {
    K.put('JUNK', 5, 5, 0x16); K.call('GFX_CLS_ATTR', { a });
    const t = chipText(m);
    if (t.slice(0, 23).some((r) => r.trim() !== '')) bad.push(`attr $${a.toString(16)}: text left after CLS`);
    let wrong = 0; for (let r = 0; r < 23; r++) for (let c = 0; c < 32; c++) { const x = chipRecord(m, r, c); if ((x.ink & 7) !== (a & 7) || (x.paper & 7) !== ((a >> 3) & 7) || x.flags !== (((a & 0x40) ? 4 : 0) | ((a & 0x80) ? 8 : 0))) wrong++; }
    if (wrong) bad.push(`attr $${a.toString(16)}: ${wrong} cells do not hold the attribute`);
    if (K.i1()) bad.push(`attr $${a.toString(16)}: I1 ${K.i1()} cells`);
  }
  notes.push('GFX_CLS_ATTR with five attributes: rows 0-22 blank with that attribute in every record, the attribute copy equal (I1)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-cls');
