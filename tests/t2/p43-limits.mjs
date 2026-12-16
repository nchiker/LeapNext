// P4.3 t2:p43-limits (docs/parts/P4.3.md 8.1; the PLAN row's "pool 16K and code 8K limits"): (1) as changed by P5.2 (owner-approved: arrays live in the data space): FREE(1) = 7,168 before and
// after DIM a(3000) and DIM b(3000), the pool and symbol cells are what they are with three 1-element arrays, a third DIM of 3000 runs, and (P5.5) FREE() is the real figure: 442,336 with a program stored (P6.1: its block and the floor's one are 16,384 B; 458,720 with none), then 15,024 B less after each DIM of 3,000 (3,000 x 5 B = 15,000 B -> 15,008 B and the next descriptor 16 B). (2) the bytecode limit:
// 40 long assignment lines compile to 7,001 B (over Leap's 4,011 B, under 8,192 B) and compile and run; 60 of them stop at compile error 55 (the full-code message; 8,192 B is the bound: V2_CODE_SIZE). (3) the layout's own sizes from the symbols:
// segment 2 7,168 B, pool 9,216 B, the pair 16,384 B, bytecode 8,192 B. The Array Store is empty here (no LeapNext statement fills it before P5.3: not checked) [U].
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { textKit, typeKeys, runUntil, w16 } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  const seg = S('ARR2_LIMIT') - S('ARR2_BASE'), pool = S('V2_SOURCE_END') - S('PROG_AREA_START'), code = S('V2_CODE_LIMIT') - S('V2_CODE_BASE');
  if (seg !== 7168 || pool !== 9216 || seg + pool !== 16384 || code !== 8192) bad.push(`sizes: segment 2 ${seg}, pool ${pool}, pair ${seg + pool}, bytecode ${code}`);
  const iok = S('IO_READ_KEY');
  const arrays = (size) => {
    const m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
    const type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 600_000_000 }); if (runUntil(m, [iok], { maxInstr: 900_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
    ['NEW', 'PRINT FREE(); " "; FREE(1)', `DIM a(${size})`, 'PRINT FREE(); " "; FREE(1)', `DIM b(${size})`, 'PRINT FREE(); " "; FREE(1)', `DIM c(${size})`, 'PRINT "C "; DIMN(c)', 'INPUT a$', 'RUN'].forEach(type);
    return { text: K.rows().map((r) => r.trimEnd()).filter(Boolean), cells: ['PROG_END', 'VARS_START', 'SYM_END_V', 'RT_BOT'].map((n) => w16(m, S(n))) };
  };
  const big = arrays('3000'), small = arrays('0001'), text = big.text.join('|');
  const nums = big.text.filter((r) => /^\d+\.\d{4} \d+\.\d{4}$/.test(r));
  const WANT = ['442336.0000 442336.0000', '427312.0000 427312.0000', '412288.0000 412288.0000'];
  if (nums.join(',') !== WANT.join(',')) bad.push(`FREE() and FREE(1) around the DIMs: "${nums.join(',')}", wanted "${WANT.join(',')}"`);
  if (!big.text.includes('C 3000')) bad.push(`the third DIM did not run: ${text.slice(-80)}`);
  if (JSON.stringify(big.cells) !== JSON.stringify(small.cells)) bad.push(`pool and symbol cells ${JSON.stringify(big.cells)} with 3,000 elements, ${JSON.stringify(small.cells)} with 1`);
  // (2) the bytecode limit
  const env = ctxEnv(ctx), line = 'a=' + Array.from({ length: 58 }, () => '1').join('+');
  const mk = (n, extra = []) => ({ set: 'p43', id: `code.${n}`, lines: [...Array.from({ length: n }, () => line), ...extra], keys: [], maxi: 400_000_000, packages: [], tags: [] });
  const c40 = runCase(env, mk(40), 'compile').t3c, c60 = runCase(env, mk(60), 'compile').t3c, len = c40.bytecode.length / 2;
  if (c40.ce !== 0 || c40.stop !== 'compiled' || len <= 4011 || len > 8192) bad.push(`40 lines: ce ${c40.ce}, stop ${c40.stop}, ${len} B (wanted 4,012-8,192 B compiled)`);
  if (c60.ce !== 55) bad.push(`60 lines: compile error ${c60.ce}, wanted 55 (code area full)`);
  const run40 = runCase(env, mk(40, ['PRINT a']), 'run').t3r;
  if (run40.ce !== 0 || run40.ve !== 0 || run40.rows.slice(0, 1)[0].trim() !== '58') bad.push(`the 40-line program did not run to PRINT 58: ce ${run40.ce} ve ${run40.ve} row0 "${run40.rows[0]}"`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `segment 2 ${seg} B, pool ${pool} B, pair ${seg + pool} B, bytecode ${code} B; FREE(1) and FREE() 442,336 / 427,312 / 412,288 across the DIMs of 3,000 (the real figure, a float); the pool and symbol cells do not move; a ${len} B bytecode (over Leap's 4,011 B) compiles and runs, 60 lines give compile error 55` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p43-limits');
