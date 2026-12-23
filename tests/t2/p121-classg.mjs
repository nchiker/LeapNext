// P12.1 / class G (OD21, step 7) t2:p121-classg (docs/parts/P12.1.md): DIM of a numeric-result function name is compile error 68 (COMPILE_FACTOR reads such a name as the function, so the array would be silently unreachable); every such row of tools/names.json, in upper and lower case; the string-result rows (MID, LEFT ...) stay legal array names; DIMN and ordinary names compile; DIM of a string array with such a name is not affected.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';
import { fill } from '../lib/p62b.mjs';

const RUN = [
  [['DIM dimn(3)', 'dimn(1) = 5', 'PRINT 1'], null],
  [['DIM kay(3)', 'kay(1) = 5', 'PRINT kay(1)'], '5'],
  [['DIM mid(3)', 'mid(1) = 5', 'PRINT mid(1)'], '5'],
  [['DIM left(3)', 'PRINT 1'], '1'],
  [['DIM abs$(3)', 'abs$(1) = "x"', 'PRINT abs$(1)'], 'x'],
];
const ERR = [[['key = 4', 'PRINT key'], 29, 1], [['DIM speed(3)'], 32, 0], [['DIM SPEED(3)'], 32, 0], [['DIM play(3)'], 32, 0], [['DIM PLAY(3)'], 32, 0]];   // key as a scalar still compiles, PRINT key is error 29 (a function needs its bracket); SPEED is a keyword: DIM speed stays error 32, and so is PLAY (P12.4)
const NAMES = [];
const norm = (r) => (r.t3r.rows ?? []).map((x) => String(x).trim()).filter(Boolean).join('|');

export default async function run(ctx) {
  const env = ctxEnv(ctx), bad = [], one = (lines, keys = []) => runCase(env, { set: 'p121', id: 'x', lines, keys, maxi: 400_000_000, packages: [], tags: [] }, 'run');
  for (const [lines, want, keys] of RUN) {
    const r = one(lines, keys);
    if (r.t3c.ce !== 0 || r.t3r.ce !== 0 || r.t3r.ve !== 0) bad.push(`${JSON.stringify(lines).slice(0, 70)}: ce ${r.t3c.ce} ve ${r.t3r.ve}`);
    else if (want !== null && norm(r) !== want) bad.push(`${JSON.stringify(lines).slice(0, 70)}: shows "${norm(r)}", wanted "${want}"`);
  }
  const reg = JSON.parse(Buffer.from(ctx.file('tools/names.json')).toString('utf8'));
  const numeric = reg.rows.filter((r) => r.cls === 'FN' && (r.argtype & 0x80) === 0).map((r) => r.name).filter((n) => n !== 'SPEED' && n !== 'PLAY'), strings = reg.rows.filter((r) => r.cls === 'FN' && (r.argtype & 0x80) !== 0).map((r) => r.name);
  if (numeric.length < 35 || strings.length < 5) bad.push('names.json: ' + numeric.length + ' numeric-result and ' + strings.length + ' string-result function rows');
  for (const name of new Set(numeric)) for (const w of [name, name.toLowerCase()]) {
    const r = one(['DIM ' + w + '(3)']);
    if (r.t3c.ce !== 68) bad.push('DIM ' + w + '(3): ce ' + r.t3c.ce + ', wanted 68');
  }
  for (const name of new Set(strings)) {
    const r = one(['DIM ' + name + '(3)']);
    if (r.t3c.ce === 68) bad.push('DIM ' + name + '(3): error 68 for a string-result name');
  }
  for (const [lines, ce, line] of ERR) {
    const r = one(lines);
    if (r.t3c.ce !== ce || r.t3c.line !== line || r.t3c.stop !== 'message') bad.push(`${JSON.stringify(lines).slice(0, 70)}: ce ${r.t3c.ce} line ${r.t3c.line}, wanted ${ce} at ${line}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') + (bad.length > 4 ? ` (+${bad.length - 4} more)` : '') : `${RUN.length} programs run to the expected screen, ${ERR.length} programs stop at the expected compile error and line, DIM of every numeric-result function name (upper and lower case) is error 68` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p121-classg');
