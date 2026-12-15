// P5.2 t1:p52-access-cost (docs/parts/P5.2.md 5.1, 8): T-states and bus remaps of one array opcode, from its handler's first fetch to the next opcode's dispatch (the pop, the read or write and the push included):
// cache and map hit, map miss, cache miss, a general-path hit, a large array, 2 and 4 dimensions, stores and strings. A record, not a limit: it fails only when two fresh machines differ, a path is not the one named, or a value is wrong.
import { pathToFileURL } from 'node:url';
import { fileKit, callRoutine, runUntil, poke, peek, ticks, remapCounter } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const PROG = [
  'DIM a(10)', 'DIM c(10000)', 'DIM m(3, 4)', 'DIM n(3, 4, 2, 2)', 'DIM s$(5, 8)', 's$(1) = "abc"', 'c(9000) = 9', 'x = a(0)',
  'x = a(1)', 'x = a(2)', 'x = a(3)', 'a(4) = 7', 'x = a(4)', 'x = c(9000)', 'x = c(9000)', 'x = a(4)', 'x = m(2, 3)', 'm(2, 3) = 5', 'x = n(2, 3, 1, 1)', 't$ = s$(1)', 't$ = s$(1)', 's$(2) = "hi"', 'PRINT a(4); " "; c(9000); " "; m(2,3); " "; t$; s$(2)',
];
// [label, handler, which fetch of it (1-based), forced map miss]
const WANT = [
  ['1-D load, cache miss', 'OP_ARR_LOAD', 1], ['1-D load, hit', 'OP_ARR_LOAD', 3], ['1-D load, hit, map miss', 'OP_ARR_LOAD', 4, true], ['1-D store, hit', 'OP_ARR_STORE', 2], ['large array, cache miss', 'OP_ARR_LOAD', 6], ['large array, cached', 'OP_ARR_LOAD', 7],
  ['1-D load, cached but not first', 'OP_ARR_LOAD', 8], ['2 dimensions load', 'ARR_OP_LOADN', 1], ['2 dimensions store', 'ARR_OP_STOREN', 1], ['4 dimensions load', 'ARR_OP_LOADN', 2], ['string load, cached but not first', 'OP_STRARR_LOAD', 1], ['string load, hit', 'OP_STRARR_LOAD', 2],
];

function measure(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), bad = [], out = {};
  for (const [label, handler, nth, miss] of WANT) {
    const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY), st = m.cpu.state;
    F.boot(); F.setProgram(PROG);
    const rc = remapCounter(m);
    callRoutine(m, S('V2_RUN_STORED'), { retTo: S('V2_COMMAND_LOOP.loop') });
    // a chunk 1 handler's address is also executed by command banks shown over slot 1 (the compiler): only a fetch with no bank shown counts
    for (let i = 0; i < nth; i++) do { if (runUntil(m, [S(handler)], { maxInstr: 100_000_000 }).status !== 'HIT') throw new Error(`${label}: ${handler} not reached`); } while (peek(m, S('GATE_SHOWN'))[0] !== 0xFF);
    if (miss) poke(m, S('WIN_SH'), [0xFE, 0xFE]);
    const t0 = ticks(m), r0 = rc.n;
    for (let n = 0; st.pc !== st.iy; n++) { m.stepInstruction(); if (n > 2_000_000) throw new Error(`${label}: no dispatch`); }
    out[label] = { t: (ticks(m) - t0) / 8, remaps: rc.n - r0 };
    if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 300_000_000 }).status !== 'HIT') bad.push(`${label}: the program did not end`);
    const err = peek(m, S('VM_ERROR_CODE'))[0];
    if (err !== 0) bad.push(`${label}: error ${err}`);
    if (label === '1-D load, hit') { const row = F.rows().find((r) => r.startsWith('7 ')); if (row !== '7 9 5 abchi') bad.push(`the program printed ${JSON.stringify(row)}`); }
    ctx.release(m);
  }
  return { out, bad };
}

export default async function run(ctx) {
  const a = measure(ctx), b = measure(ctx), bad = [...a.bad];
  if (JSON.stringify(a.out) !== JSON.stringify(b.out)) bad.push('two runs gave different readings');
  const t = (k) => a.out[k].t;
  if (!(t('1-D load, hit') < t('1-D load, cached but not first') && t('1-D load, cached but not first') < t('1-D load, cache miss'))) bad.push('the three load paths do not cost in the order hit < general < miss');
  if (!(t('1-D load, hit') < t('1-D load, hit, map miss'))) bad.push('the forced map miss cost no more than the hit');
  const rows = Object.entries(a.out).map(([name, v]) => `${name}: ${v.t} T/${v.remaps} remaps`);
  for (const l of rows) ctx.log(l);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : rows.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p52-access-cost');
