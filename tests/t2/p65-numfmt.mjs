// P6.5 t2:p65-numfmt (docs/parts/P6.5.md section 4, part c; OD21): the number display. After the four fraction digits the formatter trims trailing zeros and a bare '.', and
// the text "0" carries no minus sign. PRINT and STR$ share the one formatter site (VM_NUM_TO_TEXT -> FMT_E_FLOAT), so STR$ prints the same text. Programs run on the full machine
// (compile + run, T3's procedure) with the expected screen text in this file. Rounding is unchanged (+0.00005, four digits).
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

// [PRINT argument, expected text]
const PR = [
  ['65535', '65535'], ['3.5', '3.5'], ['-0.00001', '0'], ['0.00004', '0'], ['-0.00004', '0'], ['1/3', '0.3333'], ['-1/3', '-0.3333'], ['2/3', '0.6667'], ['100', '100'], ['0.5', '0.5'], ['-0.5', '-0.5'],
  ['-3.5', '-3.5'], ['2.25', '2.25'], ['0.1', '0.1'], ['1.0001', '1.0001'], ['1.00001', '1'], ['0.99999', '1'], ['2.5 + 2.5', '5'], ['1234.5', '1234.5'], ['100000', '100000'], ['1000000000', '1000000000'],
  ['1000000000 + 0.5', '1000000000.5'], ['0', '0'], ['1', '1'], ['-1', '-1'], ['0.25 * 4', '1'], ['10.5', '10.5'], ['0.0625', '0.0625'],
];
const STR = [
  ['STR$(3.5)', '3.5'], ['STR$(65535)', '65535'], ['STR$(-0.00001)', '0'], ['STR$(1/3)', '0.3333'], ['STR$(-2.5)', '-2.5'], ['STR$(100)', '100'], ['STR$(0.00004)', '0'],
  ['STR$(7) + STR$(0.5)', '70.5'], ['LEN(STR$(2.5))', '3'], ['LEN(STR$(-0.00001))', '1'], ['LEN(STR$(65535))', '5'],
];
const norm = (r) => (r.t3r.rows ?? []).map((x) => String(x).trim()).filter(Boolean).join('|');

export default async function run(ctx) {
  const env = ctxEnv(ctx), bad = [], one = (lines) => runCase(env, { set: 'p65', id: 'x', lines, keys: [], maxi: 200_000_000, packages: [], tags: [] }, 'run');
  const all = [...PR, ...STR];
  for (const [arg, want] of all) {
    const r = one([`PRINT ${arg}`]);
    if (r.t3c.ce !== 0 || r.t3r.ce !== 0 || r.t3r.ve !== 0) bad.push(`PRINT ${arg}: ce ${r.t3c.ce} ve ${r.t3r.ve}`);
    else if (norm(r) !== want) bad.push(`PRINT ${arg}: shows "${norm(r)}", wanted "${want}"`);
  }
  // a variable, and a PRINT with a text before it (the sign cell is per print)
  { const r = one(['a = -0.00001', 'b = -2.5', 'PRINT a', 'PRINT b', 'PRINT a', 'PRINT STR$(b) + "x"']);
    if (norm(r) !== '0|-2.5|0|-2.5x') bad.push(`variables: shows "${norm(r)}", wanted "0|-2.5|0|-2.5x"`); }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') + (bad.length > 4 ? ` (+${bad.length - 4} more)` : '') : `${all.length} PRINT and STR$ cases print the trimmed text (65535, 3.5, 0.3333, -0.00001 and 0.00004 give 0, negatives keep the sign) and a variable case` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p65-numfmt');
