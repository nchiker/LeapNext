// P6.2b t2:p62b-names (docs/parts/P6.2b.md 6.1, review S9): ce1 and ce39 positive. 252 numbers and 256 arrays; the edges of the counts (251, 252, 253, 504, 505, 1,003), 4,032 numbers compile and RUN gives
// error 64 (the carve refuses at H_MIN, program kept), 4,033 gives compile error 1 (TOO MANY VARIABLES); 4,095 arrays compile, 4,096 gives error 39; a mix of numbers, strings and arrays; sums at ids 0, 251, 252, 503.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { wide, fill, sfill, dimfill, tail } from '../lib/p62b.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const chk = (what, got, want) => { if (got !== want) bad.push(`${what}: "${got}", want "${want}"`); };
  // the numbers: assigned and printed back at the edges (ids 0, 250, 251 | 252, 253 | 503, 504 | 1,002)
  for (const n of [251, 252, 253, 504, 505, 1003]) {
    const r = wide(ctx, [...fill(n), `PRINT v${n - 1}; " "; v0; " "; v${n >> 1}`, 'END']);
    chk(`${n} numbers`, `${r.ce}/${r.ve}/${tail(r.rows)}`, `0/0/${n - 1} 0 ${n >> 1}`);
  }
  { const r = wide(ctx, [...fill(300), 'PRINT v251 + v252 + v253 + v299', 'END']); chk('sum 251+252+253+299', tail(r.rows), '1055'); }
  // strings and arrays across 252 / 256
  { const r = wide(ctx, [...sfill(300), 'PRINT a251$; a252$; a253$; a299$', 'END']); chk('300 strings', `${r.ce}/${r.ve}/${tail(r.rows)}`, '0/0/s251s252s253s299'); }
  { const r = wide(ctx, [...dimfill(260, 3), 'q0(2) = 1: q255(2) = 2: q256(2) = 3: q259(2) = 4', 'PRINT q0(2) + q255(2) + q256(2) + q259(2)', 'END']); chk('260 arrays', `${r.ce}/${r.ve}/${tail(r.rows)}`, '0/0/10'); }
  // the caps: 4,032 numbers compile and the RUN is refused by the carve (error 64 = OUT OF MEMORY); 4,033 is compile error 1
  { const r = wide(ctx, [...fill(4032), 'END']); chk('4,032 numbers', `${r.ce}/${r.ve}/${tail(r.rows)}`, '0/64/OUT OF MEMORY'); }
  { const r = wide(ctx, [...fill(4033), 'END']); chk('4,033 numbers', `${r.ce}/${r.ve}`, '1/0'); if (!/TOO MANY VARIABLES/.test(r.rows.join('|'))) bad.push('4,033 numbers: no TOO MANY VARIABLES'); }
  { const r = wide(ctx, [...sfill(4033), 'END']); chk('4,033 strings', `${r.ce}`, '1'); }
  // arrays: 4,095 compile (a DIM each of 1 element is too much for the data space to refuse: the tables are 12,285 B), 4,096 gives error 39
  { const r = wide(ctx, [...dimfill(4096, 1), 'END']); chk('4,096 arrays', `${r.ce}`, '39'); if (!/TOO MANY VARIABLES/.test(r.rows.join('|'))) bad.push('4,096 arrays: no TOO MANY VARIABLES'); }
  { const r = wide(ctx, [...dimfill(4095, 1), 'q4094(0) = 7', 'PRINT q4094(0) + q0(0)', 'END']); chk('4,095 arrays', `${r.ce}/${r.ve}/${tail(r.rows)}`, '0/0/7'); }
  // a mix: 600 numbers + 1,000 strings + 300 arrays all RUN, sums at the ends
  { const r = wide(ctx, [...fill(600), ...sfill(1000), ...dimfill(300, 2), 'q299(1) = v599', 'PRINT q299(1); a999$; v300 + v251', 'END']); chk('600 N + 1,000 S + 300 A', `${r.ce}/${r.ve}/${tail(r.rows)}`, '0/0/599s999551'); }
  notes.push('251..1,003 names, 4,032 / 4,033 numbers, 4,033 strings, 4,095 / 4,096 arrays and a 600 + 1,000 + 300 mix behave as the plan says (ce1 and ce39 positive)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p62b-names');
