// P4.3 t2:p43-limits (docs/parts/P4.3.md 8.1; the PLAN row's "pool 16K and code 8K limits"): (1) after the boot FREE(1) = 7,168 and FREE() is Leap's +5 B and, from P4.4b, +148 B (a program of one line: 9,023 - the line's 11 B ... read from the screen, not assumed); the
// arrays fill the pool first, then segment 2 (DIM a(3000) takes 6,003 B from the pool, DIM b(3000) the same from segment 2), and a third DIM gives OUT OF MEMORY (error 64): the measured order of Leap's design on 16,384 B. (2) the bytecode limit:
// 40 long assignment lines compile to 7,001 B (over Leap's 4,011 B, under 8,192 B) and compile and run; 60 of them stop at compile error 55 (the full-code message; 8,192 B is the bound: V2_CODE_SIZE). (3) the layout's own sizes from the symbols:
// segment 2 7,168 B, pool 9,216 B, the pair 16,384 B, bytecode 8,192 B. The Array Store is empty here (no LeapNext statement fills it before P5.3: not checked) [U].
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { textKit, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  const seg = S('ARR2_LIMIT') - S('ARR2_BASE'), pool = S('V2_SOURCE_END') - S('PROG_AREA_START'), code = S('V2_CODE_LIMIT') - S('V2_CODE_BASE');
  if (seg !== 7168 || pool !== 9216 || seg + pool !== 16384 || code !== 8192) bad.push(`sizes: segment 2 ${seg}, pool ${pool}, pair ${seg + pool}, bytecode ${code}`);
  const m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 600_000_000 }); if (runUntil(m, [iok], { maxInstr: 900_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  const prog = ['NEW', 'PRINT FREE(); " "; FREE(1)', 'DIM a(3000)', 'PRINT FREE(); " "; FREE(1)', 'DIM b(3000)', 'PRINT FREE(); " "; FREE(1)', 'DIM c(3000)', 'INPUT a$', 'RUN'];
  prog.forEach(type);
  const rows = K.rows().map((r) => r.trimEnd()).filter(Boolean);
  const text = rows.join('|');
  const nums = rows.filter((r) => /^\d+ \d+$/.test(r)).map((r) => r.split(' ').map(Number));
  if (nums.length !== 3) bad.push(`the three FREE lines were not printed (${text.slice(0, 120)})`);
  else {
    const [p0, p1, p2] = nums;
    if (p0[1] !== 7168 || p1[1] !== 7168) bad.push(`FREE(1) is ${p0[1]} / ${p1[1]}, wanted 7168 until the pool is full`);
    if (p0[0] - p1[0] !== 6003) bad.push(`DIM a(3000) took ${p0[0] - p1[0]} B of the pool, wanted 6003`);
    if (p2[0] !== p1[0] || 7168 - p2[1] !== 6003) bad.push(`DIM b(3000) went to the pool (FREE() ${p1[0]} -> ${p2[0]}) or took ${7168 - p2[1]} B of segment 2, wanted 6003`);
    if (p0[0] > 9023 || p0[0] < 9023 - 200) bad.push(`FREE() at the start is ${p0[0]}, outside 9,023 (P4.4b: the 148 B of empty run tables left the pool) less the program's own lines`);
  }
  if (!/OUT OF MEMORY/.test(text)) bad.push(`the third DIM did not give OUT OF MEMORY: ${text.slice(-80)}`);
  // (2) the bytecode limit
  const env = ctxEnv(ctx), line = 'a=' + Array.from({ length: 58 }, () => '1').join('+');
  const mk = (n, extra = []) => ({ set: 'p43', id: `code.${n}`, lines: [...Array.from({ length: n }, () => line), ...extra], keys: [], maxi: 400_000_000, packages: [], tags: [] });
  const c40 = runCase(env, mk(40), 'compile').t3c, c60 = runCase(env, mk(60), 'compile').t3c, len = c40.bytecode.length / 2;
  if (c40.ce !== 0 || c40.stop !== 'compiled' || len <= 4011 || len > 8192) bad.push(`40 lines: ce ${c40.ce}, stop ${c40.stop}, ${len} B (wanted 4,012-8,192 B compiled)`);
  if (c60.ce !== 55) bad.push(`60 lines: compile error ${c60.ce}, wanted 55 (code area full)`);
  const run40 = runCase(env, mk(40, ['PRINT a']), 'run').t3r;
  if (run40.ce !== 0 || run40.ve !== 0 || run40.rows.slice(0, 1)[0].trim() !== '58') bad.push(`the 40-line program did not run to PRINT 58: ce ${run40.ce} ve ${run40.ve} row0 "${run40.rows[0]}"`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `segment 2 ${seg} B, pool ${pool} B, pair ${seg + pool} B, bytecode ${code} B; FREE(1) 7168; the pool fills first (6,003 B for DIM a(3000)), then segment 2, then error 64; a ${len} B bytecode (over Leap's 4,011 B) compiles and runs, 60 lines give compile error 55` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p43-limits');
