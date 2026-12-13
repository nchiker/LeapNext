// P3.1 t1:p31-gate: the stubs into bank 4 return with the gate closed and interrupts as found; a cold operation costs one far call; the hot entries cost none.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); K.progScreen(); return { S, m, K }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { S, m, K } = SETUP(ctx);
  const far = (name, regs) => { let n = 0; const r = K.call(name, regs, { iff: 1, each: (i, pc) => { if (pc === S('FARCALL')) n++; } }); return { n, r }; };
  const hot = [['GFX_PUTCHAR', { a: 65, b: 3, c: 3 }], ['GFX_PUTCHAR_BOLD', { a: 65, b: 3, c: 4 }]];
  for (const [nm, regs] of hot) { const x = far(nm, regs); if (x.n) bad.push(`${nm}: ${x.n} far calls on the hot path`); }
  poke(m, K.STR, [...Buffer.from('HOT PATH'), 0]); let n = 0; K.call('GFX_PRINT_STRING_ATTR', { h: K.STR >> 8, l: K.STR & 255, b: 8, c: 0, a: 0x38, d: 0 }, { iff: 1, each: (i, pc) => { if (pc === S('FARCALL')) n++; } });
  if (n) bad.push(`GFX_PRINT_STRING_ATTR: ${n} far calls`);
  for (const [nm, regs] of [['GFX_SCROLL_OUTPUT_UP', {}], ['GFX_CLS', {}], ['GFX_CLEAR_ROW', { b: 3 }], ['GFX_INVERT_ATTR', { b: 3, c: 3 }], ['GFX_CELL_DEFAULT', { b: 3, c: 3 }]]) {
    const x = far(nm, regs); if (x.n !== 1) bad.push(`${nm}: ${x.n} far calls, want 1`);
    if (peek(m, S('GATE_SHOWN'), 1)[0] !== 0xFF) bad.push(`${nm}: GATE_SHOWN is not $FF on return`);
    if (m.cpu.state.iff1 !== 1) bad.push(`${nm}: interrupts not as found`);
  }
  notes.push('PUTCHAR, BOLD and the string entry make no far call; scroll, CLS, row clear, invert and cell default make one; GATE_SHOWN is $FF and interrupts are as found on return');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-gate');
