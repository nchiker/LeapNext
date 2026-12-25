// P3.1 t1:p31-time (P3.2 code review H1: every timed call starts at frame phase 0, in the uncontended top border, so the cost cannot depend on how long the boot ran): bus-tick checks: the 1-, 5-, 8- and 31-character PRINT_STRING_ATTR cost at most Leap's measured figures (8 bus ticks to the T-state). The one-character block (CHR$ 129, 1565 T) and UDG (CHR$ 150, 1239 T) limits are this build's own measured figures, not Leap's.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); K.progScreen(); return { S, m, K }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m, K: K0 } = SETUP(ctx);
  // Frame phase discipline: spin (interrupts off) until the next frame begins, so the timed call starts within 12 T of the frame start (the contended area begins near T 14,335).
  const FRAME = 58688 * 8, st = m.cpu.state, phases = [];   // bus ticks per frame (clock.js: 58,688 T-states of 8 ticks; frames begin at multiples of it)
  const sync = () => { poke(m, K0.SPIN, [0x18, 0xFE]); Object.assign(st, { sp: 0xFEFE, pc: K0.SPIN, halted: 0, iff1: 0, iff2: 0 }); const f = Math.floor(ticks(m) / FRAME); while (Math.floor(ticks(m) / FRAME) === f) m.stepInstruction(); phases.push(ticks(m) % FRAME); };
  const K = { call: (...a) => { sync(); return K0.call(...a); }, put: (...a) => { sync(); return K0.put(...a); } };
  K.call('GFX_CLS');
  const T = (r) => Math.round(r.ticks / 8);   // bus ticks are 8 per T-state (28 MHz base)
  const LEAP = { 1: 1076, 5: 3096, 8: 4602, 31: 16198 };
  const got = {};
  for (const n of [1, 5, 8, 31]) { got[n] = T(K.put('A'.repeat(n), 5, 0, 0x38)); if (got[n] > LEAP[n]) bad.push(`${n}-character PRINT_STRING_ATTR ${got[n]} T, Leap ${LEAP[n]}`); K.call('GFX_CLS'); }
  // H1 (code review): digits, space and punctuation through the inline LOW_FONT path; Leap's figures are measured on HEAD's own routines (scratch build 40f8d0332652)
  const LEAPS = { '5': 1064, '.': 1062, ' ': 1062, '10': 1554, '123': 2046, '-1.5': 2538 }, gs = {};
  for (const [s, lim] of Object.entries(LEAPS)) { gs[s] = T(K.put(s, 5, 0, 0x38)); if (gs[s] > lim) bad.push(`PRINT "${s}" ${gs[s]} T, Leap ${lim}`); K.call('GFX_CLS'); }
  // P13.D 2a: GFX_PUTCHAR and _BOLD are removed with their figures. The block graphic and the UDG (the old table routine) as one-character strings:
  const pg = T(K.put('\x81', 5, 0, 0x38)), pu = T(K.put('\x96', 5, 0, 0x38));
  if (pg > 1565) bad.push(`PRINT CHR$ 129 ${pg} T, at most 1565`); if (pu > 1239) bad.push(`PRINT CHR$ 150 ${pu} T, at most 1239`);   // pinned at the figures measured on build 447fa5bcdd77
  if (Math.max(...phases) > 8 * 16) bad.push(`a timed call started ${Math.max(...phases) / 8} T into the frame (the sync did not hold)`);
  notes.push(`T-states (interrupts off, every call at frame phase 0-${Math.round(Math.max(...phases) / 8)} T): 1 char ${got[1]} (Leap 1076), 5 ${got[5]} (3096), 8 ${got[8]} (4602), 31 ${got[31]} (16198); "5" ${gs['5']} (1064), "." ${gs['.']} (1062), " " ${gs[' ']} (1062), "10" ${gs['10']} (1554), "123" ${gs['123']} (2046), "-1.5" ${gs['-1.5']} (2538); one-character strings of block 129 ${pg} and UDG 150 ${pu}, bounded`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-time');
