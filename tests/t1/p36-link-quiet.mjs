// t1:p36-link-quiet (P4.1 renamed it from t1:p31-hold, which P3.1 made and P3.6 repurposed; the hold is retired with the display watch): the link register $45 is 0 before, inside and after every driver call (never 1 and never 9), and the driver makes no CPU access to the stock screen $4000-$5AFF.
// The file and unit were renamed in P4.1 (owner ruling 2026-12-11 f); the hold itself no longer exists.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks, LINK_NORMAL, stockAccess, stockAccessBad } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); K.progScreen(); return { S, m, K }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { S, m, K } = SETUP(ctx);
  const seen = new Set(), sa = stockAccess(m);
  const each = () => { seen.add(chipState(m).link); };
  const end = () => { if (chipState(m).link !== LINK_NORMAL) bad.push(`link ${chipState(m).link} at a driver exit`); };
  for (const [name, regs] of [['GFX_CLS', {}], ['GFX_SCROLL_OUTPUT_UP', {}], ['GFX_INVERT_ATTR', { b: 4, c: 4 }], ['GFX_CLEAR_ROW', { b: 5 }], ['GFX_CELL_DEFAULT', { b: 6, c: 6 }]]) { K.call(name, regs, { each }); end(); }
  K.put('A', 3, 3, 0x38, 0, { each }); end(); K.put('HELLO WORLD', 7, 20, 0x38, 0, { each }); end();   // P13.D 2a: GFX_PUTCHAR and _BOLD removed
  poke(m, K.STR, [...Buffer.from('STATUS'), 0]); K.call('GFX_STATUS_BAR', { h: K.STR >> 8, l: K.STR & 255 }, { each }); end();
  sa.stop();
  if ([...seen].some((l) => l !== LINK_NORMAL)) bad.push(`$45 was ${[...seen].join(',')} during a driver call (it must stay 0: no hold, no watch)`);
  const sb = stockAccessBad(sa); if (sb) bad.push(sb);
  notes.push(`$45 = 0 at every instruction of CLS, one letter, scroll, INVERT, CLEAR_ROW, CELL_DEFAULT, string and status bar; ${sa.link.length} write(s) to $45, all 0; 0 stock-screen accesses by the driver`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p36-link-quiet');
