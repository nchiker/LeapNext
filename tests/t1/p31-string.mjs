// P3.1 t1:p31-string: GFX_PRINT_STRING_ATTR against Leap's own routine on the oracle machine: out B/C and the screen text after wrap, scroll and off-screen cases.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks, plainMachine } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); K.progScreen(); return { S, m, K }; };   // P4.7a: the narrow driver runs on the program's screen (mode 2), not the editor's
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m, K } = SETUP(ctx);
  const o = ctx.machine('plain', { images: 'leap' }), SO = (n) => ctx.sym('home', n), KO = textKit(o, SO); KO.boot();
  // each case on both machines after a clear: the out B/C and the screen text must be equal (wrap at 32, scroll past row 23, off-screen)
  const cases = [['A', 4, 0], ['HELLO', 4, 28], ['X'.repeat(31), 6, 0], ['X'.repeat(40), 6, 0], ['ABCDEFGH', 22, 28], ['LINE 123', 22, 0], ['AB', 23, 30], ['OFF', 24, 3], ['OFF', 4, 40], ['', 7, 7], ['Z', 0, 31]];
  for (const [txt, row, col] of cases) {
    for (const k of [K, KO]) { k.call(k === K ? 'GFX_CLS' : 'GFX_CLS'); }
    const a = K.put(txt, row, col, 0x38), b = KO.put(txt, row, col, 0x38);
    const ta = K.rows().slice(0, 23).map((r) => r.trimEnd()), tb = KO.rows().slice(0, 23).map((r) => r.trimEnd());
    if (a.b !== b.b || a.c !== b.c) bad.push(`"${txt.slice(0, 8)}" at ${row},${col}: out ${a.b},${a.c}, Leap ${b.b},${b.c}`);
    if (JSON.stringify(ta) !== JSON.stringify(tb)) bad.push(`"${txt.slice(0, 8)}" at ${row},${col}: the screen differs from Leap's`);
    const off = K.attrsOff(0x38); if (off) bad.push(`"${txt.slice(0, 8)}" at ${row},${col}: records ${off}`);
  }
  notes.push(`${cases.length} cases (1, 5, 8, 31, 40 characters, wrap, scroll past row 23, off-screen, empty) equal Leap's B/C and screen text, all records $38`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-string');
