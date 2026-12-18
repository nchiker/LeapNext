// P10.3 t2:p103-reg (docs/parts/P10.1.md, As built P10.3): REG r,v writes hardware register r with v through $27/$2F. r and v 0-255, else error 14. Refused with error 15 and nothing written: $10-$1F, $30-$3F, $4A, $F0-$FF
// (PLAN 1.7). The boundaries: $0F writes, $10 and $1F refuse, $20 writes, $2F writes, $30 and $3F refuse, $40 writes, $49 and $4B write, $4A refuses, $80 writes, $EF writes, $F0 and $FF refuse. Every write the
// program makes through the pair is logged (select, data) and read back; the VM exit's own writes ($F1, $87-$8A) are the only others. A typed REG line works; the line LISTs back.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit } from '../lib/p101.mjs';
import { watchOuts } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const k = kit(ctx);
  const m = k.m, log = []; let sel = 0;
  watchOuts(m, (port, value) => { if ((port & 255) === 0x27) sel = value; else if ((port & 255) === 0x2F) log.push([sel, value]); });
  const mine = (r) => log.filter(([s]) => s === r).map(([, v]) => v).join();
  // 1. the allowed registers, each written with a value that does no harm (its own reading, or a free AY 2 register)
  const ok = [0x0F, 0x20, 0x2F, 0x40, 0x49, 0x4B, 0xEF];
  const v0 = Object.fromEntries(ok.map((r) => [r, k.hw(r)]));
  k.program([...ok.map((r) => `REG ${r}, ${v0[r]}`), 'REG 128, 51', 'REG 14 + 1, ' + v0[0x0F] + ' + 0', 'INPUT a$']);
  log.length = 0; k.run();
  if (k.err() !== 0) bad.push(`allowed registers: error ${k.err()}`);
  for (const r of ok) if (mine(r) !== String(v0[r]) && !(r === 0x0F && mine(r) === `${v0[r]},${v0[r]}`)) bad.push(`REG ${r}: wrote [${mine(r)}], wanted ${v0[r]}`);
  if (mine(0x80) !== '51') bad.push(`REG 128, 51: wrote [${mine(0x80)}]`);
  k.enter(); k.enter();
  notes.push('$0F, $20, $2F, $40, $49, $4B, $80 and $EF write the value, once, to the register named');
  // 2. refused: error 15, nothing written to that register (a value no exit write uses), the statement after does not run
  const refused = [0x10, 0x11, 0x1F, 0x30, 0x31, 0x3F, 0x4A, 0xF0, 0xF1, 0xF2, 0xF3, 0xF8, 0xFF];
  for (const r of refused) {
    k.program([`REG ${r}, 90`, 'REG 128, 77']);
    log.length = 0; k.run();
    if (k.err() !== 15 || log.some(([s, v]) => s === r && v === 90) || log.some(([s]) => s === 0x80)) bad.push(`REG ${r}, 90: error ${k.err()} (want 15), writes [${log.filter(([s]) => s === r || s === 0x80).map((x) => x.join(':')).join(' ')}]`);
    k.dismiss();
  }
  notes.push(`${refused.length} refused registers ($10-$1F, $30-$3F, $4A, $F0-$FF edges) give error 15 and write nothing; the next statement does not run`);
  // 3. out of range: error 14, and the low byte of the number is not written (the screen's own register writes are in the log too, so only the pair that a wrongly accepted statement would make is looked for)
  for (const [a, forbid] of [['256, 91', [0, 91]], ['-1, 91', [255, 91]], ['1000, 91', [232, 91]], ['128, 347', [128, 91]], ['128, -165', [128, 91]], ['128, 1000', [128, 232]], ['1.5 * 200, 91', [44, 91]]]) {
    k.program([`REG ${a}`, 'REG 128, 77']);
    log.length = 0; k.run();
    if (k.err() !== 14) bad.push(`REG ${a}: error ${k.err()} (want 14)`);
    if (log.some(([s, v]) => s === forbid[0] && v === forbid[1]) || log.some(([s, v]) => s === 0x80 && v === 77)) bad.push(`REG ${a}: a register was written`);
    k.dismiss();
  }
  notes.push('r or v over 255 or negative: error 14, nothing written, the next statement does not run');
  // 4. a float is truncated, an expression and variables work; the refused guard looks at the truncated value
  k.program(['r = 127', 'REG r + 1.9, 50 + 0.9', 'INPUT a$']);
  log.length = 0; k.run();
  if (k.err() !== 0 || mine(0x80) !== '50') bad.push(`REG r + 1.9, 50.9: error ${k.err()}, wrote [${mine(0x80)}]`);
  k.enter(); k.enter();
  k.program(['r = 15.9', 'REG r + 1, 90']);   // $10 after truncation of 16.9: refused
  log.length = 0; k.run();
  if (k.err() !== 15 || log.some(([s, v]) => s === 0x10 && v === 90)) bad.push(`REG 16.9: error ${k.err()}`);
  k.dismiss();
  notes.push('a float or an expression is truncated before the guard looks at it');
  // 5. a typed line, the line LISTs back
  log.length = 0; k.type(':REG 128, 21');
  if (mine(0x80) !== '21') bad.push(`typed :REG 128, 21: wrote [${mine(0x80)}]`);
  k.key([32]); k.wait();
  k.program(['REG 128, 5']); k.type('LIST');
  if (!k.text().some((r) => /REG 128, ?5/.test(r))) bad.push(`LIST: ${k.text().filter((r) => r.trim()).join(' / ')}`);
  k.key([32]); k.wait();
  notes.push('a typed REG and the stored line');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p103-reg');
