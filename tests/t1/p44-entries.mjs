// P4.4 T1 t1:p44-entries: (1) every entry slot of bank 3 ($2010+3k) is `C3 lo hi` to its routine; (2) NUM_PARSE_GUARD (bank H, the compiler's way to the shared number parser) gives, on 20 literals,
// the same value and the same HL as NUM_PARSE_CALC, with carry clear, and returns carry set on literals beyond the float range;
// (3) through the gate from the compiler's own call site (bank 3 shown, LEX_NUMBER_TOO_BIG), every register, flag and SP comes back as from a direct call with the same input (P2.2's contract table).
import { pathToFileURL } from 'node:url';
import { runUntil, poke, peek, callRoutine, typeKeys, doorCounts } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const ENTRIES = ['LEX_NEXT_TOKEN', 'EMIT_BYTE', 'COMPILE_1ARG_STMT', 'COMPILER_INIT', 'COMPILER_INIT_SESSION_X', 'COMPILE_PROGRAM_X', 'CHUNK_REFILL', 'SYM_RESET_RELEASE', 'NAME_CMP_FOLD', 'B3_ERRLINE'];
const OK = ['0.5', '100000', '65536', '3.14159265', '1000.25', '0.0001', '.5', '-3.5', '12345.678', '9999.5', '3276.7', '2.0', '40000', '99999', '-0.25', '123456789.125', '0.000001', '4294967295', '1.25abc', '000.75'];
const OVF = ['1' + '0'.repeat(40), '9'.repeat(45), '1' + '0'.repeat(60) + '.5'];

export default async function run(ctx) {
  const bad = [];
  const bin = ctx.file('out/build/banks/3/bank.bin');
  ENTRIES.forEach((n, k) => {
    const o = 0x10 + 3 * k, to = bin[o + 1] | (bin[o + 2] << 8), want = ctx.sym('build-bank3', n);
    if (bin[o] !== 0xC3 || to !== want) bad.push(`slot $${(0x2010 + 3 * k).toString(16)} is not JP ${n}: ${bin[o].toString(16)} ${to.toString(16)} want ${want.toString(16)}`);
  });
  const S = (n) => { try { return ctx.sym('build-exrom', n); } catch { return ctx.sym('build-home', n); } };
  const m = ctx.machine('full', { images: 'build' }), st = m.cpu.state, RET = 0xFE00, BUF = 0xF600;
  if (runUntil(m, [ctx.sym('build-home', 'IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('no IO_READ_KEY');
  const CSP = S('CALC_SP'), CST = S('CALC_STACK');
  const call = (name, text) => {
    poke(m, BUF, [...Buffer.from(text, 'latin1'), 0]);
    callRoutine(m, S(name), { retTo: RET });
    Object.assign(st, { h: BUF >> 8, l: BUF & 255, b: 255 });
    if (runUntil(m, [RET], { maxInstr: 5_000_000 }).status !== 'HIT') throw new Error(`${name}(${text}) did not return`);
    return { hl: (st.h << 8) | st.l, value: Array.from(peek(m, CST, 5)), sp: peek(m, CSP, 1)[0], c: st.f & 1 };
  };
  for (const t of OK) {
    const a = call('NUM_PARSE_CALC', t), b = call('NUM_PARSE_GUARD', t);
    if (b.c !== 0) bad.push(`${t}: guard returned carry`);
    if (a.hl !== b.hl || a.sp !== b.sp || String(a.value) !== String(b.value)) bad.push(`${t}: calc HL=${a.hl.toString(16)} [${a.value}] guard HL=${b.hl.toString(16)} [${b.value}]`);
  }
  const sp0 = st.sp;
  for (const t of OVF) {
    const b = call('NUM_PARSE_GUARD', t);
    if (b.c !== 1) bad.push(`${t.slice(0, 12)}...: guard did not return carry`);
    if (st.sp !== 0xFF02) bad.push(`${t.slice(0, 12)}...: SP after the unwind is $${st.sp.toString(16)}, not $FF02 (was $${sp0.toString(16)})`);
  }
  // (3) the contract. Direct calls first (bank H shown), then the same inputs through the gate from the real site.
  const SENT = { a: 0x5A, f: 0x28, c: 0x3C, d: 0x12, e: 0x34, ix: 0x5678, iy: 0x9ABC, af_: 0x1357, bc_: 0x2468, de_: 0x369C, hl_: 0x48AE };
  const KEYS = ['a', 'f', 'b', 'c', 'd', 'e', 'h', 'l', 'ix', 'iy', 'af_', 'bc_', 'de_', 'hl_'];
  const load = (text) => { poke(m, BUF, [...Buffer.from(text, 'latin1'), 0]); Object.assign(st, SENT, { b: 255, h: BUF >> 8, l: BUF & 255 }); };
  const out = () => ({ ...Object.fromEntries(KEYS.map((k) => [k, st[k]])), value: String(Array.from(peek(m, CST, 5))) });
  const texts = [...OK, ...OVF], direct = texts.map((t) => {
    callRoutine(m, S('NUM_PARSE_GUARD'), { retTo: RET }); load(t);
    if (runUntil(m, [RET], { maxInstr: 5_000_000 }).status !== 'HIT') throw new Error(`direct ${t} did not return`);
    return out();
  });
  const Y = ctx.syms('build-exrom', 'build-home', 'build-bank3'), B3 = (n) => ctx.sym('build-bank3', n);
  const site = B3('LEX_NUMBER_TOO_BIG') + 5, far = Y.get('FARCALL'), want = Y.get('NUM_PARSE_GUARD');
  const rec = [0xCD, far & 255, far >> 8, 0xFF, want & 255, want >> 8];
  if (String(Array.from(bin.subarray(site - 0x2000, site - 0x2000 + 6))) !== String(rec)) throw new Error('LEX_NUMBER_TOO_BIG + 5 is not the gate call to NUM_PARSE_GUARD');
  const g = ctx.machine('full', { images: 'build' }), gs = g.cpu.state, KEY = Y.get('IO_READ_KEY');
  if (runUntil(g, [KEY], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('no IO_READ_KEY');
  typeKeys(g, Y, [...Buffer.from(':PRINT 0.5', 'latin1')], { maxInstr: 300_000_000 });
  if (runUntil(g, [KEY], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error('no key wait');
  typeKeys(g, Y, [13], { maxInstr: 300_000_000 });
  let n = 0;
  while (!(gs.pc === site && doorCounts(g).command === 3)) { g.stepInstruction(); if (++n > 20_000_000) throw new Error('the compiler did not reach its gate call'); }
  const RAM = 0x4000, ram = peek(g, RAM, 0x10000 - RAM), sp = gs.sp;   // $4000-$FFFF as the CPU sees it (the windows included)
  texts.forEach((t, i) => {
    poke(g, RAM, ram);
    poke(g, BUF, [...Buffer.from(t, 'latin1'), 0]);
    Object.assign(gs, SENT, { b: 255, h: BUF >> 8, l: BUF & 255, pc: site, sp });
    if (runUntil(g, [site + 6], { maxInstr: 5_000_000 }).status !== 'HIT') throw new Error(`gate ${t} did not return`);
    const got = { ...Object.fromEntries(KEYS.map((k) => [k, gs[k]])), value: String(Array.from(peek(g, CST, 5))) };
    const diff = [...KEYS, 'value'].filter((k) => got[k] !== direct[i][k]);
    if (diff.length) bad.push(`${t.slice(0, 12)} through the gate: ${diff.map((k) => `${k}=${got[k]} want ${direct[i][k]}`).join(', ')}`);
    if (gs.sp !== sp || doorCounts(g).command !== 3 || peek(g, Y.get('GATE_SHOWN'), 1)[0] !== 3) bad.push(`${t.slice(0, 12)} through the gate: SP ${gs.sp.toString(16)} (was ${sp.toString(16)}), bank ${doorCounts(g).command}`);
    if ((got.f & 1) !== (i >= OK.length ? 1 : 0)) bad.push(`${t.slice(0, 12)} through the gate: carry ${got.f & 1}`);
  });
  poke(g, RAM, ram);
  Object.assign(gs, { pc: site, sp, b: 255, h: BUF >> 8, l: BUF & 255 }); poke(g, BUF, [...Buffer.from('0.5', 'latin1'), 0]);
  if (runUntil(g, [KEY], { maxInstr: 300_000_000 }).status !== 'HIT') bad.push('the compile did not finish after the gate calls');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `${ENTRIES.length} entry slots; NUM_PARSE_GUARD equals NUM_PARSE_CALC on ${OK.length} literals; carry and SP right on ${OVF.length} out-of-range literals; registers, flags and SP through the gate from the compiler's site equal a direct call on all ${texts.length}` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p44-entries');
