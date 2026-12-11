// P2.3 t1:p23-names-lookup: the two bank-2 routines through the real gate (CALL FARCALL / DB BANK_NAMES / DW entry from a stub in stock RAM), interrupts off, on a machine booted to
// IO_READ_KEY. All 125 rows of tools/names.json in three casings through the entry of their own class (the token, or the fn_index with argc and argtype; $FF for a reserved row), the
// other class's entry (carry only for a word that is in both: SPEED), negatives (a variable name, a 16-letter word, a non-letter first character, the empty word), SP restored, the stub's
// return, the gate cells and bank state as before; and the cost in T-states of a keyword hit, a function hit and a miss (reported, bounded).
import { pathToFileURL } from 'node:url';
import { runUntil, poke, peek, ticks } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n);
  const d = JSON.parse(Buffer.from(ctx.file('tools/names.json')).toString('utf8')), rows = d.rows;
  const BANK = S('BANK_NAMES'), KW = S('NAME_KW_ADDR'), FN = S('NAME_FN_ADDR'), FARCALL = S('FARCALL'), SHOWN = S('GATE_SHOWN'), GJ = S('GATE_JP');
  const m = ctx.machine('full', { images: 'build' }), st = m.cpu.state;
  if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('the machine did not reach IO_READ_KEY');
  const STUB = 0xF600, END = STUB + 6, TXT = 0xB000, SP0 = 0xFF00;
  const problems = [], seen = { kw: [], fn: [], miss: [] };
  const call = (entry, text, len = text.length) => {
    poke(m, TXT, [...text].map((c) => c.charCodeAt(0)).concat([0x22]));
    poke(m, STUB, [0xCD, FARCALL & 255, FARCALL >> 8, BANK, entry & 255, entry >> 8, 0x18, 0xFE]);
    Object.assign(st, { iff1: 0, iff2: 0, ei: 0, halted: 0, prefix: 0, sp: SP0, pc: STUB, a: 0x99, f: 0, b: len, c: 0x55, d: 0x66, e: 0x77, h: TXT >> 8, l: TXT & 255 });
    const t0 = ticks(m); let n = 0;
    while (st.pc !== END) { m.stepInstruction(); if (++n > 100000) throw new Error('no return for ' + text); }
    return { carry: !!(st.f & 1), a: st.a, b: st.b, e: st.e, T: (ticks(m) - t0) / 8, sp: st.sp };
  };
  const first = (cls, name) => rows.find((r) => r.cls === cls && r.name === name);
  const chk = (ok, msg) => { if (!ok && problems.length < 12) problems.push(msg); };
  let calls = 0;
  for (const r of rows) {
    for (const t of [r.name, r.name.toLowerCase(), r.name[0] + r.name.slice(1).toLowerCase()]) {
      for (const cls of ['KW', 'FN']) {
        const x = call(cls === 'KW' ? KW : FN, t); calls++;
        chk(x.sp === SP0, `${t} ${cls}: SP ${x.sp.toString(16)}`);
        const row = first(cls, r.name);
        if (!row) { chk(!x.carry, `${t} ${cls}: carry set for a word that is not of this class`); continue; }
        chk(x.carry, `${t} ${cls}: no match`);
        if (cls === r.cls && row === r) {   // the first row of the class is the one the lookup returns
          chk(x.a === (r.ny ? 0xFF : cls === 'KW' ? r.tok : r.idx), `${t} ${cls}: A is ${x.a}`);
          if (cls === 'FN') chk(x.b === r.argc && x.e === r.argtype, `${t} FN: argc ${x.b} argtype ${x.e}`);
          (cls === 'KW' ? seen.kw : seen.fn).push(x.T);
        }
      }
    }
  }
  for (const t of ['X', 'XYZ', 'FOO', 'GOTOO', 'GOT', 'IFF', 'A', 'B1', 'PRINTS', 'RANDOMISED', 'ABSOLUTELYLONGWORDHERE1234', 'ABCDEFGHIJKLMNOP', 'Q9', 'COUNT', 'TOTAL2', 'SHOWS', 'MOD1', '_', '1', 'FRAMEX', 'SPEEDS']) {
    for (const [cls, e] of [['KW', KW], ['FN', FN]]) { const x = call(e, t); calls++; chk(!x.carry && x.sp === SP0, `negative ${t} ${cls}: carry ${x.carry}`); seen.miss.push([t, x.T]); }
  }
  { const x = call(KW, 'PRINT', 0); calls++; chk(!x.carry, 'length 0 matched'); }
  chk(peek(m, SHOWN, 1)[0] === 0xFF && peek(m, GJ, 1)[0] === 0xC3, 'gate cells changed');
  const avg = (a) => (a.reduce((s, v) => s + v, 0) / a.length) | 0, worst = Math.max(...seen.miss.map((x) => x[1]));
  chk(avg(seen.kw) < 1700 && avg(seen.fn) < 1700 && worst < 3200, `cost: keyword hit ${avg(seen.kw)} T, function hit ${avg(seen.fn)} T, worst miss ${worst} T`);
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') + (problems.length > 3 ? ` (+${problems.length - 3} more)` : '') : `${rows.length} rows x 3 casings x 2 classes + negatives = ${calls} calls; whole far call incl. gate: keyword hit avg ${avg(seen.kw)} T, function hit avg ${avg(seen.fn)} T, worst miss ${worst} T (${seen.miss.find((x) => x[1] === worst)[0]})` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p23-names-lookup');
