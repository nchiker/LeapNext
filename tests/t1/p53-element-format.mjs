// P5.3 t1:p53-element-format (docs/parts/P5.3.md 1.1, 8; review M2): the 5 bytes an element holds and the tag it loads with. Integers are [0][sign][lo][hi][0]; a float has an exponent or byte 4 = 1;
// each value printed from an element equals the same expression printed from a scalar (so an integer stays an integer, a float a float).
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { bankBytes, peek } from '../../tools/machine.mjs';
import { int, flt } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';

// [expression, value, the exact bytes or null (either float form)]
const VALUES = [
  ['0 - 32767 - 1', -32768, int(-32768)], ['0 - 1', -1, int(-1)], ['0', 0, int(0)], ['32767', 32767, int(32767)], ['2.5', 2.5, flt(2.5)], ['0 - 0.75', -0.75, flt(-0.75)], ['90000', 90000, flt(90000)],
  ['65535', 65535, null], ['32768', 32768, null], ['0 - 32769', -32769, null], ['2.5 * 2', 5, null],
];
const value = (b) => {
  if (b[0] === 0) return b[1] === 0xFF && !(b[2] | b[3]) && b[4] ? NaN : (b[2] + 256 * b[3]) - (b[1] ? 65536 : 0);
  const mant = ((b[1] | 0x80) * 2 ** 24 + b[2] * 65536 + b[3] * 256 + b[4]) / 2 ** 32;
  return (b[1] & 0x80 ? -1 : 1) * mant * 2 ** (b[0] - 128);
};

export default async function run(ctx) {
  const bad = [], env = ctxEnv(ctx), SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  const lines = [`DIM a(${VALUES.length})`];
  VALUES.forEach(([e], i) => lines.push(`a(${i}) = ${e}`));
  VALUES.forEach(([e], i) => lines.push(`x = ${e}`, `PRINT a(${i}); " "; x`));
  let m = null;
  const r = runCase(env, { set: 'p53', id: 'format', lines, keys: [], maxi: 400_000_000, packages: [], tags: [] }, 'run', { onRunMachine: (x) => { m = x; } }).t3r;
  if (r.ce !== 0 || r.ve !== 0) bad.push(`ce ${r.ce} ve ${r.ve}`);
  VALUES.forEach(([e], i) => {
    const row = r.rows[i].trim(), half = row.split(' ');
    if (half.length !== 2 || half[0] !== half[1]) bad.push(`${e}: element and scalar print "${row}"`);
  });
  const bank = bankBytes(m, peek(m, S('RAM_MAP'))[0]);
  VALUES.forEach(([e, v, bytes], i) => {
    const got = [...bank.subarray(32 + 5 * i, 37 + 5 * i)];
    if (bytes && String(got) !== String(bytes)) bad.push(`${e}: stored ${got}, want ${bytes}`);
    if (!bytes && !(value(got) === v && (got[0] !== 0 || got[4] === 1))) bad.push(`${e}: stored ${got} is not a float of ${v}`);
  });
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 3).join('; ') : `${VALUES.length} values: the stored bytes and the loaded tag match the scalar's` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p53-element-format');
