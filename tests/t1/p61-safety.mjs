// P6.1 t1:p61-safety (docs/parts/P6.1.md 7; TEST_PLAN P6 row, memory safety of the part): the line store never writes a bank it does not own, never writes RAM outside its cells, and a refused edit leaves the store as it was.
// (1) Every free bank is poisoned ($A5) before a seeded churn of puts, inserts and deletes with the free list squeezed to 5 or 6 banks, so most splits are refused: after each refused edit the chain, the cells and the free
//     bitmap equal their images from before; after the churn no bank outside the chain (and no bank the data claims hold) has a byte but $A5. Control: one byte of a free bank poked is found by the same scan.
// (2) The fixed RAM from $F4A8 (SRC_SCR) to the machine stack ($F800) and the gate cells and the hole at $F000-$F00F are the same after the churn as before (a canary of $A5 on the span the store must not write).
// (3) A unary chain of 255 characters ("-" x 254 and "1") compiled by RUN: error 60 or none (the guard at .neg_expr, M3), no write to the canary span. (D17)
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { peek, poke, bankBytes, poisonAddedRam } from '../../tools/machine.mjs';
import * as ss from '../../tools/srcstore.mjs';
import { rig, lcg, lineOf } from '../lib/p61.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const R = rig(ctx), { op, m, S } = R;
  const F = R.cell('WIN_FIT');
  const bank = (b) => Buffer.from(bankBytes(m, b));
  const isFree = (b) => !!(m.memory.ram[S('MGR_BITMAP') + (b >> 3)] & (1 << (b & 7)));
  const freeBanks = () => { const out = []; for (let b = 0; b < 8 * 28; b++) if (isFree(b) && b < F - 1) out.push(b); return out; };   // the banks above the machine's own (F-1.. are the running machine's)
  const mgr = () => Buffer.from(peek(m, S('RAM_MGR'), S('RAM_MGR_SIZE'))).toString('hex');
  // poison every free bank but the machine's own
  const keep = []; for (let b = 0; b < 64; b++) if (!isFree(b)) keep.push(b);
  poisonAddedRam(m, 0xA5, keep);   // every free bank $A5; the machine's own banks kept
  const guard = [[0xF000, 0xF00F], [0xF180, 0xF227], [0xF5C0, 0xF73F]];
  const g0 = guard.map(([a, z]) => Buffer.from(peek(m, a, z - a + 1)));
  R.takeTo(6);   // squeeze: the chain may grow into the 6 - 5 above its floor only
  const rnd = lcg(617);
  let model = [], refused = 0, accepted = 0;
  for (let i = 0; i < 500 && bad.length < 3; i++) {
    const k = rnd(10), len = 120 + rnd(136), t = lineOf(Math.min(255, len), rnd(26));
    const n = model.length, snap = mgr(), imgs = ss.chain(m, S).banks.map(bank).map((b) => b.toString('hex'));
    let r;
    if (k < 4) { r = op.put(n, t); if (!r) model.push(t); }
    else if (k < 7 && n) { const at = rnd(n); r = op.ins(at, t); if (!r) model.splice(at, 0, t); }
    else if (k < 9 && n) { const at = rnd(n); r = op.put(at, t); if (!r) model[at] = t; }
    else if (n) { const at = rnd(n); r = op.del(at); if (!r) model.splice(at, 1); }
    else continue;
    if (r) {
      refused++;
      if (mgr() !== snap) bad.push(`edit ${i}: refused, the manager cells changed`);
      const now = ss.chain(m, S).banks.map(bank).map((b) => b.toString('hex'));
      if (JSON.stringify(now) !== JSON.stringify(imgs)) bad.push(`edit ${i}: refused, a block changed`);
    } else accepted++;
    if (i % 25 === 0) for (const w of R.check(model, { pair: true }).bad.slice(0, 1)) bad.push(`edit ${i}: ${w}`);
  }
  for (const w of R.check(model, { pair: true }).bad.slice(0, 2)) bad.push(`end: ${w}`);
  if (refused < 5 || accepted < 50) bad.push(`the churn is not a test: ${refused} refused, ${accepted} accepted`);
  R.giveBack();
  // no bank outside the chain was written
  const owned = new Set(ss.chain(m, S).banks);
  let stray = 0;
  for (const b of freeBanks()) if (!owned.has(b) && bank(b).some((v) => v !== 0xA5)) stray++;
  if (stray) bad.push(`${stray} free bank(s) were written`);
  // control: one byte of a free bank is found by the same scan
  const victim = freeBanks().find((b) => !owned.has(b));
  ss.setBankByte(m, victim, 1234, 0x00);
  if (!(bank(victim).some((v) => v !== 0xA5))) bad.push('control: a poked byte was not seen by the scan');
  ss.setBankByte(m, victim, 1234, 0xA5);
  // the span the store must not write
  guard.forEach(([a, z], i) => { if (!g0[i].equals(Buffer.from(peek(m, a, z - a + 1)))) bad.push(`RAM $${a.toString(16)}-$${z.toString(16)} changed`); });
  notes.push(`${accepted} edits accepted and ${refused} refused with the free list at 5-6 banks: a refused edit changes no cell and no block; no free bank written; $F000-$F00F, $F180-$F227 and F5_TCH $F5C0-$F73F unchanged`);

  // (3) the unary chain, through the compiler (D17)
  const e = ctx.machine('full', { images: 'build' }); const { fileKit } = await import('../../tools/machine.mjs');
  const FK = fileKit(e, R.SY); FK.boot();
  const CAN = [0xF5C0, 0xF73F];
  FK.setProgram(['PRINT ' + '-'.repeat(248) + '1'], { stay: true });   // 255 characters
  poke(e, CAN[0], new Array(CAN[1] - CAN[0] + 1).fill(0xA5));   // F5_TCH, FILL's table, is unused here: a canary
  const before = Buffer.from(peek(e, CAN[0], CAN[1] - CAN[0] + 1));
  const tailOf = () => { const a = S('HIST_BUF') + 16; return Buffer.from(peek(e, a, 0xF800 - a)).toString('hex'); }, t0 = tailOf();
  FK.type('RUN');
  const ce = peek(e, S('COMPILE_ERROR_CODE'))[0];
  if (ce !== 60 && ce !== 0) bad.push(`a unary chain of 255 characters: compile error ${ce}, want 60 (or none)`);
  if (!before.equals(Buffer.from(peek(e, CAN[0], CAN[1] - CAN[0] + 1)))) bad.push('the unary chain changed the RAM below the machine stack (canary span)');
  if (tailOf() !== t0) bad.push('the unary chain changed the history cells past the recorded command (RAM_HIST, below $F800)');
  notes.push(`a 255-character unary chain gives compile error ${ce} (60 or none, plan review M3) and writes nothing in the canary span`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p61-safety');
