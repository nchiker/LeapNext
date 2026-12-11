// P3.3 t1:p33-palette: B5_E_PALETTE writes red, green, blue of the entry (read back from the chip's palette), the next entry is untouched, TXT_PALDIRTY is set; the editor-return restore
// (bank 4, through GFX_SET_MODE) puts all 256 entries to the chip's reset colours (0-15 the stock colours, 16-255 RRRGGGBB, computed here from the HW rule) only when TXT_PALDIRTY is set.
import { pathToFileURL } from 'node:url';
import { textKit, chipColour, peek, poke, portTrace, pollCheck } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const reset = (n) => { if (n < 16) { const v = n & 8 ? 255 : 205; return [n & 2 ? v : 0, n & 4 ? v : 0, n & 1 ? v : 0]; }
  return [Math.round((n >> 5) * 255 / 7), Math.round(((n >> 2) & 7) * 255 / 7), (n & 3) * 85]; };

export default async function run(ctx) {
  const bad = [], notes = [];
  const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const STUB = 0xF940, far = (entry) => poke(m, STUB, [0xCD, S('FARCALL') & 255, S('FARCALL') >> 8, 5, entry & 255, entry >> 8, 0xC9]);
  far(S('B5_E_PALETTE'));
  const dirty = () => peek(m, S('TXT_PALDIRTY'), 1)[0];
  for (let n = 0; n < 256; n++) { const d = chipColour(m, n), w = reset(n); if (d.join() !== w.join()) { bad.push(`the chip's reset palette entry ${n} is ${d}, the rule gives ${w}`); break; } }
  if (dirty() !== 0) bad.push('TXT_PALDIRTY is not 0 after boot');
  const tr = portTrace(m);
  for (const [n, r, g, b] of [[0, 1, 2, 3], [7, 255, 0, 128], [16, 9, 8, 7], [255, 250, 251, 252], [200, 0, 0, 0]]) {
    const next = chipColour(m, (n + 1) & 255).join();
    K.call(STUB, { b: n, c: r, d: g, e: b });
    if (chipColour(m, n).join() !== [r, g, b].join()) bad.push(`entry ${n}: ${chipColour(m, n)} want ${[r, g, b]}`);
    if (n < 255 && chipColour(m, n + 1).join() !== next) bad.push(`entry ${n + 1} changed by the write of ${n}`);
  }
  tr.stop();
  const pc = pollCheck(tr.ev); if (pc.bad.length) bad.push(pc.bad[0]);
  if (dirty() !== 1) bad.push('TXT_PALDIRTY is not 1 after a palette write');
  // the restore: GFX_SET_MODE (the editor return) with the flag set puts every entry back; with it clear nothing is written
  K.call('GFX_SET_MODE', { a: 0 });
  for (let n = 0; n < 256; n++) if (chipColour(m, n).join() !== reset(n).join()) { bad.push(`after the restore entry ${n} is ${chipColour(m, n)}, want ${reset(n)}`); break; }
  if (dirty() !== 0) bad.push('TXT_PALDIRTY is not 0 after the restore');
  const hw = ctx, t2 = portTrace(m);
  K.call('GFX_SET_MODE', { a: 0 });
  const pw = t2.ev.filter((e) => e.w && (e.sel === 0x42 || e.sel === 0x43)); t2.stop();
  if (pw.length) bad.push(`GFX_SET_MODE with TXT_PALDIRTY = 0 wrote ${pw.length} palette registers (the free path must write none)`);
  void hw;
  notes.push('B5_E_PALETTE: entries 0, 7, 16, 255, 200 written and read back, the neighbour untouched, polled, TXT_PALDIRTY 1; the restore sets all 256 entries to the reset palette (stock 0-15, RRRGGGBB) and clears the flag; no palette write when it is clear');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p33-palette');
