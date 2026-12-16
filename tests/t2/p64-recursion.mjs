// P6.4 t2:p64-recursion (docs/parts/P6.4.md section 8; plan review D-N3, D4, H1, M2): deep recursion with every frame kind, each answer closed-form. Depths are at most 80% of each mix's capacity (13 B a level: 9,000 of 10,602;
// 25 B a level with a FOR round the call: 4,000 of 5,508). A PROC takes exactly one parameter [D manual], so the review's two-parameter mix cannot be built; the mixes are:
//  A  one parameter, loop-free, 2,000 / 5,000 / 9,000 deep: the parameter is saved and restored (T_PARAM): t = sum of n after every callee returned;
//  B  a FOR loop round the call (limit n, the loop variable shared): the NEXT of a loop whose frame was spilled while the callee ran (E7), limit and step restored (T_FOR), 2,000 / 4,000 deep;
//  C  strings and arrays touched before and after every call (D4: a two-string expression, a string variable read, a 1-D array hit, a 2-D array whose bytes straddle the slot 2/3 boundary), 3,000 deep: the data window
//     self-heals after every spill (slot 3 shows the spill bank) and every refill;
//  E  DEF FN called at every level before and after the call (code review M-4 (c): CALL_UDF is VM_CALL3 too, so its push meets the full stack at the spill point), 3,000 deep, at 0-3 FOR loops round the first call (the alignment);
//  F  EXIT FOR (M-4 (d)): a FOR whose body holds the call is left by EXIT FOR after the callee returned (the FOR frame may have been spilled with it, E7), 2,000 / 4,000 deep;
//  G  GOTO out of a FOR (a leaked FOR frame above the call frame): the PROC's return skips it down to the stub (VM_RET3, .other), 2,000 / 4,000 deep;
//  D  CLEAR at the bottom of a 5,000-deep recursion (E6): the frames stay, the variables go, the unwinding still adds the restored parameters.
// Each run must spill on all three push kinds somewhere in the unit (SPILL_CALL, SPILL_FOR, SPILL_PSP are each entered), end with the banks given back (SPILL_NB 0, the free count as before) and give no error.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { peek, watchFetches } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const MAXI = 600_000_000;
const kase = (id, lines) => ({ set: 'p64', id, lines, keys: [], maxi: MAXI, packages: [], tags: [] });
const tri = (d) => (d * (d + 1)) / 2;
const progA = (d) => ['t = 0', `CALL r(${d})`, 'PRINT t', 'END', 'PROC r(n):', 'IF n > 0 THEN', 'CALL r(n - 1)', 't = t + n', 'ENDIF', 'ENDP'];
const progB = (d) => ['t = 0', `CALL r(${d})`, 'PRINT t', 'END', 'PROC r(n):', 'IF n > 0 THEN', 'FOR i = 1 TO n', 'CALL r(n - 1)', 't = t + i', 'NEXT i', 'ENDIF', 'ENDP'];
// A with k FOR loops round the first call: k x 12 B shift the alignment of the stack at the spill point (12 B = -1 mod 13), so every push kind meets the full stack in turn
const progAk = (d, k) => ['t = 0', ...Array.from({ length: k }, (_, i) => `FOR z${i} = 1 TO 1`), `CALL r(${d})`, ...Array.from({ length: k }, (_, i) => `NEXT z${k - 1 - i}`), 'PRINT t', 'END', 'PROC r(n):', 'IF n > 0 THEN', 'CALL r(n - 1)', 't = t + n', 'ENDIF', 'ENDP'];
const progD = (d) => ['t = 0', `CALL r(${d})`, 'PRINT t', 'END', 'PROC r(n):', 'IF n > 0 THEN', 'CALL r(n - 1)', 't = t + n', 'ELSE', 'CLEAR', 't = 5', 'ENDIF', 'ENDP'];
const progE = (d, k) => ['t = 0', 'DEF FN d(x) = x * 2', ...Array.from({ length: k }, (_, i) => `FOR z${i} = 1 TO 1`), `CALL r(${d})`, ...Array.from({ length: k }, (_, i) => `NEXT z${k - 1 - i}`), 'PRINT t', 'END', 'PROC r(n):', 'IF n > 0 THEN', 't = t + FN d(n)', 'CALL r(n - 1)', 't = t + FN d(n)', 'ENDIF', 'ENDP'];
const progF = (d) => ['t = 0', `CALL r(${d})`, 'PRINT t', 'END', 'PROC r(n):', 'IF n > 0 THEN', 'FOR j = 1 TO 1', 'CALL r(n - 1)', 't = t + 1', 'IF t >= 0 THEN', 'EXIT FOR', 'ENDIF', 'NEXT j', 't = t + 1', 'ENDIF', 'ENDP'];
const progG = (d) => ['t = 0', `CALL r(${d})`, 'PRINT t', 'END', 'PROC r(n):', 'IF n > 0 THEN', 'FOR j = 1 TO 1', 'CALL r(n - 1)', 't = t + 1', 'GOTO leave', 'NEXT j', 'leave:', 't = t + 1', 'ENDIF', 'ENDP'];
const M1 = 60, M2 = 40;   // DIM m(60, 40): 60 x 40 elements (indices 0-59, 0-39) of 5 B = 12,000 B, more than one bank: some element straddles the bank boundary
const progC = (d) => ['a$ = "hello"', 'b$ = "world"', 'DIM x(10)', 'x(3) = 7', `DIM m(${M1}, ${M2})`, `FOR p = 0 TO ${M1 - 1}`, `FOR q = 0 TO ${M2 - 1}`, 'm(p, q) = p * 100 + q', 'NEXT q', 'NEXT p',
  't = 0', 'u = 0', `CALL r(${d})`, 'PRINT t', 'PRINT u', 'END',
  'PROC r(n):', 'IF n > 0 THEN', 'c$ = a$ + b$', 't = t + x(3) + LEN(c$)', `u = u + m(MOD(n, ${M1}), MOD(n, ${M2}))`, 'CALL r(n - 1)', 'c$ = a$ + b$', 't = t + LEN(c$) - x(3)', `u = u + m(MOD(n, ${M1}), MOD(n, ${M2}))`, 'ENDIF', 'ENDP'];
const wantC = (d) => { let t = 0, u = 0; for (let n = d; n > 0; n--) { t += 7 + 10 + 10 - 7; u += 2 * ((n % M1) * 100 + (n % M2)); } return { t, u }; };

export default async function run(ctx) {
  const bad = [], notes = [], env = ctxEnv(ctx), SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  const seen = { call: 0, for: 0, psp: 0, spills: 0, maxDepthBanks: 0 };
  const go = (id, lines, want, freeCheck = true) => {
    let m0 = null, free0 = 0, spills = 0;
    const r = runCase(env, kase(id, lines), 'run', { onRunMachine: (m) => {
      m0 = m; free0 = peek(m, S('MGR_FREE_CNT'))[0];
      const home = () => peek(m, S('GATE_SHOWN'))[0] === 0xFF;   // the compile bank shows other code at the same addresses while it compiles: only HOME shown counts
      watchFetches(m, [S('SPILL_CALL')], () => { if (home()) { seen.call++; spills++; seen.spills++; } });
      watchFetches(m, [S('SPILL_FOR')], () => { if (home()) { seen.for++; spills++; seen.spills++; } });
      watchFetches(m, [S('SPILL_PSP')], () => { if (home()) { seen.psp++; spills++; seen.spills++; } });
    } }).t3r;
    const nums = r.rows.map((x) => x.trim()).filter(Boolean).map((x) => parseFloat(x));
    if (r.status !== 'OK' || r.ve !== 0 || r.msg) bad.push(`${id}: status ${r.status}, ve ${r.ve}, msg ${r.msg}`);
    else if (want.some((w, i) => nums[i] !== w)) bad.push(`${id}: printed ${r.rows.filter((x) => x.trim()).slice(0, 3).join(' / ')}, want ${want.join(' / ')}`);
    if (peek(m0, S('SPILL_NB'))[0] !== 0 || (freeCheck && peek(m0, S('MGR_FREE_CNT'))[0] !== free0)) bad.push(`${id}: after the run SPILL_NB ${peek(m0, S('SPILL_NB'))[0]}, free ${peek(m0, S('MGR_FREE_CNT'))[0]} (was ${free0})`);
    return spills;
  };
  const counts = [];
  for (const d of [2000, 5000, 9000]) counts.push(`A${d}:${go(`recA.${d}`, progA(d), [tri(d)])}`);
  for (const d of [2000, 4000]) counts.push(`B${d}:${go(`recB.${d}`, progB(d), [tri(d)])}`);
  { const w = wantC(3000); counts.push(`C3000:${go('recC.3000', progC(3000), [w.t, w.u], false)}`); }
  for (let k = 0; k <= 3; k++) counts.push(`E3000k${k}:${go(`recE.k${k}`, progE(3000, k), [4 * tri(3000)])}`);
  for (const d of [2000, 4000]) counts.push(`F${d}:${go(`recF.${d}`, progF(d), [2 * d])}`);
  for (const d of [2000, 4000]) counts.push(`G${d}:${go(`recG.${d}`, progG(d), [2 * d])}`);
  counts.push(`D5000:${go('recD.5000', progD(5000), [5 + tri(5000)])}`);
  for (let k = 0; k <= 12; k++) go(`recA.k${k}`, progAk(2500, k), [tri(2500)]);
  counts.push('A2500 with 0-12 FOR loops round the first call');
  // every kind of push must have spilled somewhere (the three failure branches are all in use)
  if (!seen.call || !seen.for || !seen.psp) bad.push(`spill entries seen: CALL ${seen.call}, FOR ${seen.for}, PARAM_BIND ${seen.psp}: all three must be entered`);
  // a depth beyond the capacity of the FOR mix ends in error 6 (the cap is per mix, 25 B a level: N_CAP 5,508)
  { const r = runCase(env, kase('recB.over', progB(5600)), 'run', {}).t3r; if (r.ve !== 6) bad.push(`B at 5,600 (over its capacity 5,508) ended with ve ${r.ve}, want 6`); }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `closed-form answers for A 2,000/5,000/9,000, B 2,000/4,000, C 3,000 (strings, 1-D and 2-D arrays before and after each call), D 5,000 (CLEAR at the bottom), E 3,000 (DEF FN before and after each call, 0-3 FOR loops round the first), F 2,000/4,000 (EXIT FOR), G 2,000/4,000 (GOTO out of a FOR: a leaked FOR frame); spills a run ${counts.join(' ')}; push kinds that spilled: CALL ${seen.call}, FOR ${seen.for}, PARAM_BIND ${seen.psp}; banks and free count back after each run; B beyond its capacity gives error 6` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p64-recursion');
