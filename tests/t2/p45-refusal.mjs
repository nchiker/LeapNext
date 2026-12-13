// P4.5 t2:p45-refusal (PLAN 1.9; OD19): a 128K machine gets the text on the stock display (mode 0, black on white, white border) with "128K", halts with interrupts off and never maps slot 2 after the shim; the routine called with A = 63 says 504K.
// A stock 48K machine halts in the shim and draws nothing (owner question Q2: PLAN's 48K half is open).
import { pathToFileURL } from 'node:url';
import { textKit, slotWriters, slotState, stockPeek, poke, watchOuts, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), home = ctx.images('build').home;
  const full = ctx.machine('full', { images: 'build' }), K = textKit(full, S); K.boot();
  const glyphs = new Map();   // 8 bytes -> character, from the slot-0 look-up the screen uses
  for (let c = 32; c < 127; c++) { const r = K.call('GFX_CHAR_TO_FONT_OFFSET', { a: c }); const at = (r.h << 8) | r.l; if (!(r.f & 1)) glyphs.set(home.slice(at, at + 8).join(), String.fromCharCode(c)); }
  const screen = (m) => { const rows = []; for (let r = 0; r < 8; r++) { let t = ''; for (let c = 0; c < 32; c++) { const b = []; for (let y = 0; y < 8; y++) b.push(stockPeek(m, 0x4000 + y * 256 + r * 32 + c)[0]); t += glyphs.get(b.join()) ?? '?'; } rows.push(t.trimEnd()); } return rows; };
  const want = (k) => ['', '', 'LeapNext needs 512K of RAM.', '', `This machine has ${k}K of`, 'added RAM.', '', 'Stopped.'];
  const attrs = (m) => stockPeek(m, 0x5800, 768).every((v) => v === 0x38);
  // 128K, from reset
  const s = ctx.machine('full', { images: 'build', memory: 'plus-128k', invariant: { off: 'a machine below the 512K floor halts in WIN_BOOT, before WIN_FIT is set' } });
  const W = slotWriters(s), fe = []; watchOuts(s, (port, v) => { if ((port & 0xFF) === 0xFE) fe.push(v); });
  const r = runUntil(s, [S('IO_READ_KEY')], { maxInstr: 5_000_000 }), st = s.cpu.state;
  W.stop();
  if (r.status === 'HIT' || !st.halted || st.iff1) bad.push(`128K: not halted with interrupts off (pc $${st.pc.toString(16)})`);
  if (screen(s).join('\n') !== want(128).join('\n')) bad.push(`128K screen: ${screen(s).filter(Boolean).join(' / ')}`);
  if (!attrs(s)) bad.push('128K: the attributes are not all black on white');
  if ((fe.at(-1) & 7) !== 7) bad.push(`128K: the border is ${fe.at(-1) & 7}`);
  const late = W.out.filter((e) => !(e.pc >= S('SHIM_START') && e.pc <= S('SHIM_END') + 1));
  if (late.length || slotState(s).slots[2] !== 0xFF) bad.push(`128K: slot 2-4 writes after the shim: ${late.length}`);
  // the largest refused machine: 63 banks
  K.call('MAP_STOCK3');
  const far = S('FARCALL'), e = 0x3FF6;
  poke(full, 0xF900, [0xCD, far & 255, far >> 8, 4, e & 255, e >> 8, 0xC9]);
  K.call(0xF900, { a: 63 }, { maxInstr: 2_000_000 });
  if (screen(full).join('\n') !== want(504).join('\n')) bad.push(`A = 63: ${screen(full).filter(Boolean).join(' / ')}`);
  // stock 48K: the shim halts, nothing drawn
  const t = ctx.machine('full', { images: 'build', memory: 'stock-48k', invariant: { off: 'no added RAM: the shim halts' } });
  runUntil(t, [S('V2_COLD_START')], { maxInstr: 2000 });
  if (!t.cpu.state.halted || !stockPeek(t, 0x4000, 0x1B00).every((v) => v === 0)) bad.push('48K: not halted in the shim, or the screen was written');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : 'a 128K machine: the 4-line refusal with 128K, black on white, white border, halted, no slot write after the shim; A = 63 says 504K; a stock 48K machine halts in the shim with nothing drawn (Q2 open)' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p45-refusal');
