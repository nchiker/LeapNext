// P5.4 t1:p54-access-cost (docs/parts/P5.4.md 8): T-states and bus remaps of a string read (LEN of a variable), a first store (bump), a store that fits its block and a growth (a new block, the old one freed), as t1:p53-access-cost
// measures arrays. A record, not a limit.
import { pathToFileURL } from 'node:url';
import { fileKit, callRoutine, runUntil, peek, ticks, remapCounter } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const PROG = ['a$ = "hello"', 'b$ = a$', 'a$ = "hi"', 'x = LEN(a$)', 'a$ = "01234567890123456789012345678901234567"', 'PRINT a$; x'];
// [label, handler, which fetch of it (1-based)]
const WANT = [['first store (bump)', 'OP_STORE_STR_VAR', 1], ['store that fits', 'OP_STORE_STR_VAR', 3], ['growth 16 to 64', 'OP_STORE_STR_VAR', 4], ['read (LEN of a variable)', 'BUILTIN_FN_LEN', 1]];

function measure(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), bad = [], out = {};
  for (const [label, handler, nth] of WANT) {
    const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY), st = m.cpu.state;
    F.boot(); F.setProgram(PROG);
    const rc = remapCounter(m);
    callRoutine(m, S('V2_RUN_STORED'), { retTo: S('V2_COMMAND_LOOP.loop') });
    for (let i = 0; i < nth; i++) do { if (runUntil(m, [S(handler)], { maxInstr: 100_000_000 }).status !== 'HIT') throw new Error(`${label}: ${handler} not reached`); } while (peek(m, S('GATE_SHOWN'))[0] !== 0xFF);
    const t0 = ticks(m), r0 = rc.n;
    for (let n = 0; st.pc !== st.iy; n++) { m.stepInstruction(); if (n > 2_000_000) throw new Error(`${label}: no dispatch`); }
    out[label] = { t: (ticks(m) - t0) / 8, remaps: rc.n - r0 };
    if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 300_000_000 }).status !== 'HIT') bad.push(`${label}: the program did not end`);
    if (peek(m, S('VM_ERROR_CODE'))[0] !== 0) bad.push(`${label}: error ${peek(m, S('VM_ERROR_CODE'))[0]}`);
    if (label === 'read (LEN of a variable)') { const row = F.rows().find((r) => r.startsWith('0123')); if (!row || !row.includes('2')) bad.push(`the program printed ${JSON.stringify(row)}`); }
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

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p54-access-cost');
