// P12.1 t2:p121-maxima (docs/parts/P12.1.md): the nesting maximum of REPEAT, pinned as t2:p65-maxima pins block IF, FOR and brackets. A REPEAT level costs 4 B of Z80 stack (its call of the statement
// list and the statement return), so the stack check stops it at compile error 60, as the block IF; the compile stack's 819 frames are not reached. One level more than the pin stops at error 60; a mixed
// REPEAT / FOR nesting shares the frame cap of 819 (error 62). A control: a pin moved by one level is reported.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export const PIN = 317;
const nm = (i) => 'r' + (i % 200) + Math.floor(i / 200);
const reps = (n) => [...Array.from({ length: n }, (_, i) => `REPEAT ${nm(i)}`), 'PRINT 5', ...Array.from({ length: n }, (_, i) => `END REPEAT ${nm(n - 1 - i)}`)];
const mixed = (n) => [...Array.from({ length: n }, (_, i) => (i % 2 ? `FOR v${i % 200}${Math.floor(i / 200)} = 1 TO 1` : `REPEAT ${nm(i)}`)), 'PRINT 5', ...Array.from({ length: n }, (_, i) => { const k = n - 1 - i; return k % 2 ? `NEXT v${k % 200}${Math.floor(k / 200)}` : `END REPEAT ${nm(k)}`; })];

export default async function run(ctx) {
  const env = ctxEnv(ctx), bad = [], compile = (lines) => runCase(env, { set: 'p121', id: 'x', lines, keys: [], maxi: 100_000_000, packages: [], tags: [] }, 'compile').t3c;
  const holds = (f, ce, n) => { const a = compile(f(n)), b = compile(f(n + 1)); return a.ce === 0 && b.ce === ce; };
  if (PIN === 0) { let lo = 50, hi = 900; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (compile(reps(mid)).ce === 0) lo = mid; else hi = mid; } return { pass: false, detail: `measured: ${lo} levels compile, ${lo + 1} stops at ce ${compile(reps(lo + 1)).ce}` }; }
  if (!holds(reps, 60, PIN)) bad.push(`REPEAT: the maximum is not ${PIN} (it compiles: ${compile(reps(PIN)).ce === 0}; one more stops at ce ${compile(reps(PIN + 1)).ce}, wanted 60)`);
  for (const d of [-1, 1]) if (holds(reps, 60, PIN + d)) bad.push(`control: REPEAT with the pin moved by ${d} still holds (the comparison is vacuous)`);
  const over = compile(reps(PIN + 1));
  if (over.line !== PIN + 1) bad.push(`REPEAT: the stop at ${PIN + 1} levels is at line ${over.line}, wanted ${PIN + 1} (the line after the 318th REPEAT: the list check runs once its name is read)`);
  if (PIN < 212) bad.push(`REPEAT maximum ${PIN} is below the block IF's Leap figure 212`);
  // the compile stack is shared: 819 frames in all (the 820th is error 62), whatever mixes REPEAT and FOR
  const m = compile(mixed(160)); if (m.ce !== 0) bad.push(`160 mixed REPEAT / FOR levels: ce ${m.ce}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `REPEAT nesting pinned: ${PIN} levels compile, one more is error 60 at its line; a pin moved by one level is reported; 160 mixed levels compile` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p121-maxima');
