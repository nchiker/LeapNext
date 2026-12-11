// P3.3 t1:p33-return-clear (code review M3.4): B4_SETMODE (the editor return, GFX_SET_MODE) called DIRECTLY, with no editor redraw after it, from a wide mode: it switches the chip back to mode 2 and CLEARS
// (B4_CLS with $38): the picture must be blank; the stale stock bitmap bytes (the user's RAM since P3.6: the ROM neither draws nor clears them) must be exactly as they were, the cells 2/32/24, $41 = 2. In the full machine
// the editor's own redraw (V2_RD_CLEAR_ROWS) also blanks rows 0-22, so t2:p33-editor-return cannot tell the clear from the redraw; this unit can. Also: from mode 2 the return writes no chip mode/clear.
import { pathToFileURL } from 'node:url';
import { LINK_NORMAL, textKit, chipState, chipReg, chipPicture, peek, poke, portTrace } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const STUB = 0xF940; poke(m, STUB, [0xCD, S('FARCALL') & 255, S('FARCALL') >> 8, 4, S('B4_E_MODE') & 255, S('B4_E_MODE') >> 8, 0xC9]);
  const lit = (img, r0, r1) => { let n = 0; for (let y = r0 * 8; y < r1 * 8; y++) for (let c = 0; c < 32; c++) { let v = img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | c]; while (v) { n += v & 1; v >>= 1; } } return n; };
  const ramBits = () => { const b = peek(m, 0x4000, 6144); let n = 0; for (let y = 24; y < 176; y++) for (let c = 0; c < 32; c++) n += b[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | c] ? 1 : 0; return n; };
  for (const mode of [3, 5, 6, 1]) {
    // stale stock bitmap bytes in rows 3-21 (what a PLOT of an earlier program leaves)
    const bm = new Uint8Array(6144); for (let y = 24; y < 176; y += 5) for (let c = 2; c < 30; c += 3) bm[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | c] = 0xFF;
    poke(m, 0x4000, [...bm]); const r0 = ramBits();   // P3.6: the CLS clears the chip only; these RAM bytes stay
    K.call(STUB, { a: mode });
    if (chipState(m).mode !== mode) { bad.push(`mode ${mode}: the switch did not happen`); continue; }
    K.call('GFX_SET_MODE', { a: 0 });
    const s = chipState(m), c = (n) => peek(m, S(n), 1)[0];
    if (s.mode !== 2 || chipReg(m, 0x41) !== 2 || s.link !== LINK_NORMAL) bad.push(`mode ${mode}: after the return $41 ${s.mode}, $45 ${s.link}`);
    if (c('TXT_MODE') !== 2 || c('TXT_COLS') !== 32 || c('TXT_ROWS') !== 24) bad.push(`mode ${mode}: after the return the cells are ${c('TXT_MODE')}/${c('TXT_COLS')}/${c('TXT_ROWS')}`);
    const l = lit(chipPicture(m), 3, 22), r = ramBits();
    if (l) bad.push(`mode ${mode}: ${l} lit pixels left in the picture after the return (the return must clear)`);
    if (r !== r0) bad.push(`mode ${mode}: the stock bitmap bytes in RAM changed (${r0} -> ${r}) in the return: the ROM must not write or clear stock RAM`);
  }
  // code review L7: the cells are set by the return even when the chip is already in mode 2 (it does not trust the RAM cells)
  poke(m, S('TXT_COLS'), [64]); poke(m, S('TXT_ROWS'), [48]); poke(m, S('TXT_MODE'), [5]);
  K.call('GFX_SET_MODE', { a: 0 });
  { const c = (n) => peek(m, S(n), 1)[0]; if (c('TXT_MODE') !== 2 || c('TXT_COLS') !== 32 || c('TXT_ROWS') !== 24) bad.push(`at $41 = 2 the return left the cells ${c('TXT_MODE')}/${c('TXT_COLS')}/${c('TXT_ROWS')} (it must set 2/32/24)`); }
  notes.push('GFX_SET_MODE called directly from modes 3, 5, 6, 1 with stale stock bitmap bytes: $41 = 2, cells 2/32/24, picture blank (the return clears, not the editor redraw) and the stock RAM bytes untouched; at $41 = 2 the cells are set to 2/32/24 whatever they held');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p33-return-clear');
