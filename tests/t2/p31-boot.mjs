// P3.1 t2:p31-boot: after boot: $41 = 4 (P4.7a: the editor), $4A = 1, $45 = 0; rows 0-22 read back ink 0, paper 7 and blank.
import { pathToFileURL } from 'node:url';
import { LINK_NORMAL, textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks, typeKeys, runUntil, runFrames, pressKeys, selDisturb } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  return { S, SY, m, K, iok, type }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m } = SETUP(ctx);
  const s = chipState(m); if (s.mode !== 4 || s.regset !== 1 || s.link !== LINK_NORMAL) bad.push(`at the first key wait: mode ${s.mode}, regset ${s.regset}, link ${s.link}`);
  const img = chipPicture(m); let wrong = 0;
  for (let r = 0; r < 23; r++) for (let c = 0; c < 64; c++) { if (r === 0 && c === 0) continue; const x = chipRecord(m, r, c); if ((x.ink & 7) !== 0 || (x.paper & 7) !== 7 || (c < 32 && cellOf(img, r, c).some((b) => b))) wrong++; }
  if (wrong) bad.push(`${wrong} cells of rows 0-22 are not ink 0, paper 7, blank`);
  notes.push('first IO_READ_KEY: mode 4, register set 1, link 0; rows 0-22 read back ink 0, paper 7 and a blank pattern (the editor cursor cell 0,0 is excluded; the first CLS initialised the chip from mode 0)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p31-boot');
