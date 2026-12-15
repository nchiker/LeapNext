// P5.3 t1:p53-access-cost (docs/parts/P5.3.md 8): T-states and bus remaps of float element loads and stores and of 2-4 dimensions, as t1:p52-access-cost measures. A record, not a limit.
import { pathToFileURL } from 'node:url';
import { fileKit, callRoutine, runUntil, poke, peek, ticks, remapCounter } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const PROG = [
  'DIM a(10)', 'DIM m(3, 4)', 'DIM n(3, 4, 2, 2)', 'DIM p(3, 4, 2)', 'a(1) = 2.5', 'x = a(0)', 'x = a(1)', 'x = a(1)', 'a(2) = 0.5', 'm(2, 3) = 2.5', 'x = m(2, 3)', 'p(2, 3, 1) = 4', 'x = p(2, 3, 1)', 'n(2, 3, 1, 1) = 0.5', 'x = n(2, 3, 1, 1)',
  'PRINT a(1); " "; a(2); " "; m(2,3); " "; p(2,3,1); " "; n(2,3,1,1)',
];
// [label, handler, which fetch of it (1-based), forced map miss]
const WANT = [
  ['float load, hit', 'OP_ARR_LOAD', 3], ['float store, hit', 'OP_ARR_STORE', 2], ['2 dimensions float store', 'ARR_OP_STOREN', 1], ['2 dimensions float load', 'ARR_OP_LOADN', 1], ['3 dimensions store', 'ARR_OP_STOREN', 2], ['3 dimensions load', 'ARR_OP_LOADN', 2],
  ['4 dimensions float store', 'ARR_OP_STOREN', 3], ['4 dimensions float load', 'ARR_OP_LOADN', 3],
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
    if (label === 'float load, hit') { const row = F.rows().find((r) => r.startsWith('2.5')); if (row !== '2.5000 0.5000 2.5000 4 0.5000') bad.push(`the program printed ${JSON.stringify(row)}`); }
    ctx.release(m);
  }
  return { out, bad };
}

export default async function run(ctx) {
  const a = measure(ctx), b = measure(ctx), bad = [...a.bad];
  if (JSON.stringify(a.out) !== JSON.stringify(b.out)) bad.push('two runs gave different readings');
  const rows = Object.entries(a.out).map(([name, v]) => `${name}: ${v.t} T/${v.remaps} remaps`);
  for (const l of rows) ctx.log(l);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : rows.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p53-access-cost');
