// P3.1 t1:p31-poll: R8: no register write meets a busy engine (the simulator counts every processor wait); the poll is in front of every command and parameter write.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks, portTrace, pollCheck } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); K.progScreen(); return { S, m, K }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m, K } = SETUP(ctx);
  // R8 from the register traffic (code review finding 3): every write to a chip register (but the link) follows a status read of $52 since the last command, in TXT_RUN, TXT_CELL,
  // every bank-4 IDLE and CHIP_ERR_RESET. The simulator's wait counter alone cannot see a missing poll (the engine is always done by the time the processor gets back).
  const s0 = chipState(m).seen, tr = portTrace(m);
  K.put('A LONG STRING OF TEXT HERE', 4, 3, 0x16); K.put('1234567890ABCDEFGHIJKLMNOPQRSTUV', 21, 0); K.put('x', 3, 3, 0x38, 1);
  K.call('GFX_SCROLL_OUTPUT_UP'); K.call('GFX_CLS'); K.call('GFX_CLEAR_ROW', { b: 9 }); K.call('GFX_CLS_ATTR', { a: 0x2D });
  K.put('A', 1, 1); K.put('B', 1, 2); const g = K.call('TXT_GLYPH', { a: 53 }); K.call('TXT_CELL_B', { h: g.h, l: g.l, b: 2, c: 2, f: 0 }); K.call('TXT_CELL_B', { h: g.h, l: g.l, b: 2, c: 3, f: 0x40 });   // P13.D 2a: GFX_PUTCHAR removed; TXT_CELL_B bold and plain
  K.call('GFX_INVERT_ATTR', { b: 1, c: 1 }); K.call('GFX_CELL_DEFAULT', { b: 1, c: 1 });
  poke(m, K.STR, [...Buffer.from('STATUS'), 0]); K.call('GFX_STATUS_BAR', { h: K.STR >> 8, l: K.STR & 255 });
  K.call('GFX_SCROLL_OUTPUT_UP'); K.call('CHIP_ERR_RESET');
  tr.stop();
  const pc = pollCheck(tr.ev);
  for (const b of pc.bad.slice(0, 3)) bad.push(b); if (process.env.DBG) console.log([...new Set(pc.bad.map((x) => x.split(' ')[3]))].join(' '));
  if (pc.bad.length > 3) bad.push(`+${pc.bad.length - 3} more writes without a poll`);
  if (pc.commands < 60 || pc.polls < pc.commands) bad.push(`the traffic is too thin to prove the rule: ${pc.commands} commands, ${pc.polls} polls`);
  const s1 = chipState(m).seen;
  if (s1.waits !== s0.waits) bad.push(`the processor waited ${s1.waits - s0.waits} times (${s1.waitTicks - s0.waitTicks} ticks) for the engine: a write went out without a not-busy poll`);
  if (s1.letters - s0.letters < 40) bad.push(`only ${s1.letters - s0.letters} letters drawn`);
  notes.push(`${pc.commands} commands and ${pc.writes} register writes (strings, scroll, CLS, row clear, single letters, the cell drawer plain and bold, INVERT, cell default, status bar, CHIP_ERR_RESET): each write after a command was preceded by a status poll of $52 (${pc.polls} polls), and the simulator counted 0 processor waits. Planted: deleting the TXT_RUN poll, the bank-4 IDLE polls or every poll fails this unit (cr31mut M1a-M1c, rerun in the fix pass)`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-poll');
