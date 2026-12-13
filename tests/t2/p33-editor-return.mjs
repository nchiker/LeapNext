// P3.3 t2:p33-editor-return (plan review findings 1, 6, 9, 11): after a program that left a wide mode, changed the palette (entries 5, 16, 200, 255) and set INK 200 / PAPER 150 the editor comes back in mode 4 (P4.7a, 64 x 24; no attribute copy there, so no I1 check):
//  - $41 = 4, the cells TXT_MODE/COLS/ROWS 4/64/24, TXT_INK8 0, TXT_PAPER8 7, TXT_X 0, the print vector the narrow path, TXT_PALDIRTY 0;
//  - the whole palette is the reset palette (0-15 stock, 16-255 RRRGGGBB, computed here), also after NEW (PLAN 1.9, "the reset palette");
//  - the screen shows the editor, not the stale stock view (a PLOT in mode 5 leaves no pixel behind: the return clears when it switched);
//  - the next RUN prints through the narrow path in ink 0 (no INK 200 left over) and `$45` is 0 (P3.6: the hold is gone, the watch stays off);
//  - a program that ends in mode 2 with INK 9 and no wide mode also starts the next run narrow (the editor reset, not only the switch, resets the cells).
import { pathToFileURL } from 'node:url';
import { LINK_NORMAL, textKit, chipWide, chipState, chipReg, chipColour, chipPicture, peek, typeKeys, runUntil, watchFetches, homeShown } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const reset = (n) => { if (n < 16) { const v = n & 8 ? 255 : 205; return [n & 2 ? v : 0, n & 4 ? v : 0, n & 1 ? v : 0]; }
  return [Math.round((n >> 5) * 255 / 7), Math.round(((n >> 2) & 7) * 255 / 7), (n & 3) * 85]; };

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), go = () => { if (runUntil(m, [iok], { maxInstr: 600_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
  const type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 300_000_000 }); go(); };
  const fin = () => { for (let i = 0; i < 2; i++) { typeKeys(m, SY, [13], { maxInstr: 300_000_000 }); go(); } };
  const cell = (n) => peek(m, S(n), 1)[0], vec = () => { const v = peek(m, S('TXT_PVEC'), 3); return [v[0], v[1] | (v[2] << 8)]; };
  const palOk = () => { for (let n = 0; n < 256; n++) if (chipColour(m, n).join() !== reset(n).join()) return n; return -1; };
  let wideFetches = 0; watchFetches(m, [S('VM_PRINT_WIDE')], () => { if (homeShown(m)) wideFetches++; });   // P4.4-2: VM_PRINT_WIDE is in HOME chunk 1; the editor in bank 4 has code at the same addresses
  const state = (what) => {
    const s = chipState(m);
    if (s.mode !== 4 || chipReg(m, 0x41) !== 4 || s.link !== LINK_NORMAL || s.regset !== 1) bad.push(`${what}: $41 ${s.mode}, $45 ${s.link}, $4A ${s.regset}`);
    if (cell('TXT_MODE') !== 4 || cell('TXT_COLS') !== 64 || cell('TXT_ROWS') !== 24 || cell('TXT_INK8') !== 0 || cell('TXT_PAPER8') !== 7 || cell('TXT_X') !== 0 || cell('TXT_PALDIRTY') !== 0) bad.push(`${what}: cells mode ${cell('TXT_MODE')} cols ${cell('TXT_COLS')} rows ${cell('TXT_ROWS')} ink8 ${cell('TXT_INK8')} paper8 ${cell('TXT_PAPER8')} X ${cell('TXT_X')} dirty ${cell('TXT_PALDIRTY')}`);
    if (vec()[0] !== 0xC3 || vec()[1] !== S('GFX_PRINT_STRING_ATTR')) bad.push(`${what}: the print vector is not the narrow path (${vec()})`);
    const p = palOk(); if (p >= 0) bad.push(`${what}: palette entry ${p} is ${chipColour(m, p)}, want the reset ${reset(p)}`);
  };
  // 1. a wide program with every kind of leftover
  type(':MODE 5: PALETTE 5,1,2,3: PALETTE 16,9,9,9: PALETTE 200,4,5,6: PALETTE 255,7,7,7: INK 200: PAPER 150: PLOT 20,20: PRINT "left": INPUT a$');
  if (chipState(m).mode !== 5) bad.push('the program is not in mode 5 before the return (the test cannot see the return)');
  fin(); state('after MODE 5 with palette, INK 200, PLOT');
  const lit = (img, r0, r1) => { let n = 0; for (let y = r0 * 8; y < r1 * 8; y++) for (let c = 0; c < 32; c++) { let v = img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | c]; while (v) { n += v & 1; v >>= 1; } } return n; };
  const pic = chipPicture(m), litBelow = lit(pic, 3, 22);
  if (litBelow) bad.push(`the editor screen has ${litBelow} lit pixels below its text after a wide program (the stale stock view must be cleared by the return)`);
  // 2. the next RUN prints narrow, ink 0
  for (const l of ['PRINT "Z"']) type(l);
  wideFetches = 0; typeKeys(m, SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 300_000_000 }); go();
  if (K.i1()) bad.push(`the next RUN: I1 fails for ${K.i1()} cells`);
  { const c = chipWide(m).cell(0, 0); if (wideFetches !== 0 || c.ink !== 0) bad.push(`the next RUN: wide fetches ${wideFetches}, ink ${c.ink} (INK 200 left over?)`); }
  fin();
  // 3. INK 9 in mode 2 (no wide mode), then the next program
  type(':INK 9: PRINT "q": INPUT a$'); if (wideFetches < 1) bad.push('INK 9 in mode 2 did not take the wide path'); fin(); state('after INK 9 in mode 2');
  wideFetches = 0; type(':PRINT "r": INPUT a$'); { const c = chipWide(m).cell(0, 0); if (wideFetches !== 0 || c.ink !== 0) bad.push(`after INK 9 the next program prints wide (${wideFetches}) in ink ${c.ink}`); } fin();
  // 4. NEW restores the palette as well
  type(':PALETTE 7,1,1,1');
  type('NEW'); state('after PALETTE and NEW');
  notes.push('after MODE 5 + PALETTE x4 + INK 200 + PLOT the editor is mode 4 / 64x24 with the cells at their defaults, the narrow vector, all 256 palette entries reset, no stock pixel left; the next RUN prints narrow in ink 0; INK 9 in mode 2 does not leak into the next program; NEW leaves the same state');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p33-editor-return');
