// P4.2 (docs/parts/P4.2.md 8.1): the inputs of the depth and maxima oracle, shared by the recorder (tools/oracle-p42.mjs, which records Leap's results in out/baseline/p42.json under p42.lock.json) and the units
// t2:p42-depth and t2:p42-maxima (which run LeapNext on the same programs and compare; they never run Leap). Deterministic: no Math.random.
// Leap's Appendix D maxima [D vendor/leap/docs/manual/07_appendices.md "Limits"]: 251 number names, "about 170" one-character string values, 255 array names, recursion 739 with an empty program, FREE() 8967 on an empty machine.
export const MAXI = 200_000_000;
export const depthProgram = (n) => ({ set: 'p42', id: `depth.${n}`, lines: [`CALL r(${n})`, 'PRINT "ok"', 'END', 'PROC r(n):', 'IF n > 0 THEN', 'CALL r(n - 1)', 'ENDIF', 'ENDP'], keys: [], maxi: MAXI, packages: [], tags: [] });
const mk = (id, lines) => ({ set: 'p42', id, lines, keys: [], maxi: MAXI, packages: [], tags: [] });
const nums = (n) => Array.from({ length: n }, (_, i) => `n${i} = ${i % 7}`);
const strs = (n) => Array.from({ length: n }, (_, i) => `s${i}$ = "x"`);
const arrs = (n) => Array.from({ length: n }, (_, i) => `DIM a${i}(1)`);
export const maximaPrograms = () => [
  mk('free', ['PRINT FREE()', 'PRINT FREE(1)']),
  mk('nums.251', [...nums(251), 'PRINT n250']),
  mk('nums.252', [...nums(252), 'PRINT n251']),
  mk('strs.160', [...strs(160), 'PRINT s159$']),
  mk('strs.170', [...strs(170), 'PRINT s169$']),
  mk('strs.180', [...strs(180), 'PRINT s179$']),
  mk('arrs.255', [...arrs(255), 'a254(1) = 5', 'PRINT a254(1)']),
  mk('arrs.256', [...arrs(256), 'a255(1) = 5', 'PRINT a255(1)']),
  mk('all.100', [...nums(100), ...strs(100), ...arrs(100), 'PRINT n99 + a99(0)', 'PRINT s99$']),
  mk('all.max', [...nums(251), ...strs(170), ...arrs(255), 'PRINT n250', 'PRINT s169$', 'PRINT a254(0)']),
];
// The bisect of the recursion maximum: the largest n in [lo, hi] for which `CALL r(n)` returns normally (status OK, ce 0, ve 0, no message). run(n) -> the T3r record.
export function depthMax(run, lo = 600, hi = 900) {
  const ok = (r) => r.status === 'OK' && r.ce === 0 && r.ve === 0 && !r.msg;
  if (!ok(run(lo))) throw new Error(`depth ${lo} does not return normally`);
  if (ok(run(hi))) throw new Error(`depth ${hi} still returns normally`);
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (ok(run(mid))) lo = mid; else hi = mid; }
  return lo;
}
