// P3.1 t1:p31-regset: register set 1, link 0 and mode 2 after init, a text call, an error just after a scroll and after $4A was poked to 0 (CHIP_ERR_RESET); the call at the head of VM_ERR_COMMON.
import { pathToFileURL } from 'node:url';
import { LINK_NORMAL, textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); K.progScreen(); return { S, m, K }; };   // P4.7a: the narrow driver runs on the program's screen (mode 2), not the editor's
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { S, m, K } = SETUP(ctx);
  const ok = (what) => { const s = chipState(m); if (s.regset !== 1 || s.link !== LINK_NORMAL || s.mode !== 2) bad.push(`${what}: regset ${s.regset}, link ${s.link}, mode ${s.mode}`); };
  ok('boot'); K.put('TEXT', 4, 4); ok('after a print'); K.call('GFX_SCROLL_OUTPUT_UP'); ok('after a scroll');
  // an error just after a scroll (the engine busy), and one after $4A was set to 0: CHIP_ERR_RESET waits for the engine and puts the register set back
  K.call('GFX_SCROLL_OUTPUT_UP'); const e = K.call('CHIP_ERR_RESET'); ok('after CHIP_ERR_RESET following a scroll');
  chipPort(m, 0x4A, 0); if (chipState(m).regset !== 0) bad.push('the plant ($4A = 0) did not take');
  K.call('CHIP_ERR_RESET'); ok('after CHIP_ERR_RESET with $4A poked to 0');
  // the run-time error path: VM_ERR_COMMON calls it (a CALL in HOME chunk 1 right after the first store)
  const home = ctx.file('out/build/leapnext-0.rom'), at = S('VM_ERR_COMMON') - 0, off = at;
  const win = Array.from(home.slice(off, off + 8)); if (!(win[0] === 0x32 && win[3] === 0xCD && (win[4] | win[5] << 8) === S('CHIP_ERR_RESET'))) bad.push(`VM_ERR_COMMON does not call CHIP_ERR_RESET right after its first store (${win.map((x) => x.toString(16)).join(' ')})`);
  notes.push(`$4A = 1, $45 = 0, mode 2 after boot, a print, a scroll, CHIP_ERR_RESET (${Math.round(e.ticks / 8)} T) and with $4A poked to 0; VM_ERR_COMMON calls it`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-regset');
