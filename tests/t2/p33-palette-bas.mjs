// P3.3 t2:p33-palette-bas: PALETTE c,r,g,b in BASIC: the four values reach the chip's palette (entry, red, green, blue; expressions allowed), TXT_PALDIRTY is set; a value outside 0-255 (256, -1, 1000) is
// run-time error 14 with NO palette write (port trace); the two-argument ULAplus form `PALETTE 64, 0` is compile error 22 (plan review finding 10); the same program works in every mode.
import { pathToFileURL } from 'node:url';
import { chipColour, peek, typeKeys, runUntil, portTrace } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' });
  const iok = S('IO_READ_KEY'), go = () => { if (runUntil(m, [iok], { maxInstr: 600_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
  go();
  const type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 300_000_000 }); go(); };
  const fin = () => { for (let i = 0; i < 2; i++) { typeKeys(m, SY, [13], { maxInstr: 300_000_000 }); go(); } };
  const ce = () => peek(m, S('COMPILE_ERROR_CODE'), 1)[0], ve = () => peek(m, S('VM_ERROR_CODE'), 1)[0];
  const before = [5, 255, 40, 0].map((n) => chipColour(m, n).join());
  type(':PALETTE 5, 10, 20, 30: PALETTE 255, 255, 0, 128: PALETTE 40+1, 2*3, 4, 5: INPUT a$');
  for (const [n, rgb] of [[5, [10, 20, 30]], [255, [255, 0, 128]], [41, [6, 4, 5]]]) if (chipColour(m, n).join() !== rgb.join()) bad.push(`entry ${n} is ${chipColour(m, n)}, want ${rgb}`);
  if (chipColour(m, 40).join() !== before[2]) bad.push('entry 40 changed (a write of 41 touched its neighbour)');
  if (peek(m, S('TXT_PALDIRTY'), 1)[0] !== 1) bad.push('TXT_PALDIRTY is not 1 after PALETTE');
  fin();
  for (const bads of ['256, 1, 2, 3', '5, 1000, 2, 3', '5, 1, 2, -1', '5, -1, 0, 0', '300, 0, 0, 0']) {
    const snap = [5, 6, 255, 0, 44].map((n) => chipColour(m, n).join()).join('|'), tr = portTrace(m);
    try { type(`:PALETTE ${bads}`); } finally { tr.stop(); }
    const w = tr.ev.filter((e) => e.w && (e.sel === 0x42 || e.sel === 0x43));
    if (ve() !== 14) bad.push(`PALETTE ${bads}: run-time error ${ve()}, want 14`);
    if (w.length) bad.push(`PALETTE ${bads}: ${w.length} palette register writes before the error`);
    if (snap !== [5, 6, 255, 0, 44].map((n) => chipColour(m, n).join()).join('|')) bad.push(`PALETTE ${bads}: an entry changed`);
    fin();
  }
  type(':PALETTE 64, 0'); if (ce() !== 22) bad.push(`PALETTE 64, 0: compile error ${ce()}, want 22`); fin();
  type(':PALETTE 64'); if (ce() === 0) bad.push('PALETTE 64 compiled'); fin();
  notes.push('PALETTE 5,10,20,30 / 255,255,0,128 / 40+1,2*3,4,5 land in the chip (neighbour untouched, TXT_PALDIRTY 1); 256, 1000, -1 in any argument and 300 as the entry: run-time error 14 with no palette register written; PALETTE 64, 0 is compile error 22');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p33-palette-bas');
