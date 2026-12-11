// P3.1 t1:p31-hold: the link register: $45 = 1 after every driver call, 9 only while stock memory is written, no far call inside a hold.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); return { S, m, K }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { S, m, K } = SETUP(ctx);
  const seen = new Set(), holdAt = [];
  const each = () => { const l = chipState(m).link; seen.add(l); };
  const end = () => { if (chipState(m).link !== 1) bad.push(`link ${chipState(m).link} at a driver exit`); };
  for (const [name, regs] of [['GFX_CLS', {}], ['GFX_PUTCHAR', { a: 65, b: 3, c: 3 }], ['GFX_PUTCHAR_BOLD', { a: 66, b: 3, c: 4 }], ['GFX_SCROLL_OUTPUT_UP', {}], ['GFX_INVERT_ATTR', { b: 4, c: 4 }], ['GFX_CLEAR_ROW', { b: 5 }], ['GFX_CELL_DEFAULT', { b: 6, c: 6 }]]) { K.call(name, regs, { each }); end(); }
  K.put('HELLO WORLD', 7, 20, 0x38, 0, { each }); end();
  poke(m, K.STR, [...Buffer.from('STATUS'), 0]); K.call('GFX_STATUS_BAR', { h: K.STR >> 8, l: K.STR & 255 }, { each }); end();
  if (!seen.has(9)) bad.push('the hold ($45 = 9) was never seen: the driver does not hold while it writes stock memory');
  // no FARCALL entry between a hold on and off: the sites seen at link 9
  const farInHold = []; K.call('GFX_SCROLL_OUTPUT_UP', {}, { each: (n, pc) => { if (pc === S('FARCALL') && chipState(m).link === 9) farInHold.push(pc); } });
  if (farInHold.length) bad.push('a far call was made while $45 = 9');
  notes.push(`$45 = 1 at the exit of every driver entry (CLS, PUTCHAR, BOLD, scroll, INVERT, CLEAR_ROW, CELL_DEFAULT, string, status bar), 9 seen inside; no FARCALL inside a hold`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-hold');
