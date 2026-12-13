// P3.3 t2:p33-new: NEW after a wide program with a palette change leaves the machine as at power-on: chip mode 4 (the editor, P4.7a), $45 = 0 (P3.6: the watch is off for the life of the ROM), $4A = 1, the cells at
// their defaults, the whole palette the reset palette (all 256 entries compared). NEW and the editor return are the same path: both end in the editor loop's V2_RESET_DISPLAY -> GFX_SET_MODE (exrom_v2_shell.asm .loop), so t2:p33-editor-return and this unit exercise one routine from two entries.
import { pathToFileURL } from 'node:url';
import { LINK_NORMAL, chipState, chipColour, peek, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const reset = (n) => { if (n < 16) { const v = n & 8 ? 255 : 205; return [n & 2 ? v : 0, n & 4 ? v : 0, n & 1 ? v : 0]; }
  return [Math.round((n >> 5) * 255 / 7), Math.round(((n >> 2) & 7) * 255 / 7), (n & 3) * 85]; };

export default async function run(ctx) {
  const bad = [], notes = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' });
  const iok = S('IO_READ_KEY'), go = () => { if (runUntil(m, [iok], { maxInstr: 600_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
  go();
  const type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 300_000_000 }); go(); };
  type(':MODE 4: PALETTE 1,200,100,50: PALETTE 250,1,2,3: INK 99'); type('NEW');
  const s = chipState(m), c = (n) => peek(m, S(n), 1)[0];
  if (s.mode !== 4 || s.link !== LINK_NORMAL || s.regset !== 1) bad.push(`after NEW: $41 ${s.mode}, $45 ${s.link}, $4A ${s.regset}`);
  if (c('TXT_MODE') !== 4 || c('TXT_COLS') !== 64 || c('TXT_ROWS') !== 24 || c('TXT_X') !== 0 || c('TXT_PALDIRTY') !== 0 || c('TXT_INK8') !== 0) bad.push('after NEW: the cells are not at their defaults');
  // code review L5: ALL 256 entries equal the reset palette (0-15 stock, 16-255 RRRGGGBB), not two spot values
  for (let n = 0; n < 256; n++) if (chipColour(m, n).join() !== reset(n).join()) { bad.push(`after NEW: palette entry ${n} is ${chipColour(m, n)}, want the reset ${reset(n)}`); break; }
  notes.push('after MODE 4 + PALETTE x2 + INK 99 and NEW: $41 = 4 (the editor), $45 = 0, $4A = 1, default cells, all 256 palette entries reset');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p33-new');
