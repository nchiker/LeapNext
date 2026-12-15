// P5.2 t2:p52-mem-oob (docs/parts/P5.2.md 8): the corpus cases mem.oob_*: a store outside the array is error 10 and writes nothing: the descriptors and elements in the first data bank equal their image, and every byte from 16 to DS_NEXT (the
// alignment padding too) equals what the same program without the bad line leaves.
import { pathToFileURL } from 'node:url';
import { bankBytes, peek } from '../../tools/machine.mjs';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [];
  const env = ctxEnv(ctx), SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  const go = (id, lines, want = {}) => {
    let m = null;
    const r = runCase(env, { set: 'p52', id, lines, keys: [], maxi: 900_000_000, packages: [], tags: [] }, 'run', { onRunMachine: (x) => { m = x; } }).t3r;
    const rows = r.rows.map((x) => x.trim()).filter(Boolean), { ce = 0, ve = 0, out } = want;
    if (r.ce !== ce || r.ve !== ve) bad.push(`${id}: ce ${r.ce} ve ${r.ve}, want ${ce} ${ve}`);
    if (out && rows.join('/') !== out.join('/')) bad.push(`${id}: ${JSON.stringify(rows)}, want ${JSON.stringify(out)}`);
    return { r, m, rows };
  };
  // the expected data space: per array a 16-byte descriptor, then the elements, the block 16-aligned from address 16
  const image = (arrays) => {
    const out = new Map(); let at = 16;
    for (const values of arrays) {
      const n = values.length, data = at + 16, d = [2, n & 255, n >> 8, 1, 0, 1, 0, 1, 0, 5, data & 255, data >> 8, 0, n & 255, n >> 8, 0];
      d.forEach((v, i) => out.set(at + i, v));
      // P5.3: 5 B elements, an integer is [0][sign][lo][hi][0]
      values.forEach((v, i) => [0, v < 0 ? 255 : 0, v & 255, (v >> 8) & 255, 0].forEach((b, k) => out.set(data + 5 * i + k, b)));
      at = data + Math.ceil(5 * n / 16) * 16;
    }
    return { out, next: at };
  };
  for (const [id, lines, arrays] of [
    ['mem.oob_write_end', ['DIM a(5)', 'a(0) = 7', 'a(5) = 99'], [[7, 0, 0, 0, 0]]],
    ['mem.oob_write_end2', ['DIM a(5)', 'a(2) = 7', 'a(7) = 99'], [[0, 0, 7, 0, 0]]],
    ['mem.oob_write_neg', ['DIM a(5)', 'a(1) = 3', 'a(-1) = 2'], [[0, 3, 0, 0, 0]]],
    ['mem.oob_neg_big', ['DIM a(3)', 'DIM b(3)', 'b(0) = 5', 'a(-1) = 30000'], [[0, 0, 0], [5, 0, 0]]],
  ]) {
    const { m } = go(id, lines, { ve: 10 });
    const bank = bankBytes(m, peek(m, S('RAM_MAP'))[0]), { out, next } = image(arrays);
    for (const [at, v] of out) if (bank[at] !== v) { bad.push(`${id}: data address ${at} holds ${bank[at]}, want ${v}`); break; }
    if (peek(m, S('DS_NEXT'))[0] !== next) bad.push(`${id}: DS_NEXT ${peek(m, S('DS_NEXT'))[0]}, want ${next}`);
    const bad1 = Uint8Array.from(bank.subarray(16, next)), ref = go(`${id}.ref`, lines.slice(0, -1)).m;
    const clean = bankBytes(ref, peek(ref, S('RAM_MAP'))[0]).subarray(16, next), at = bad1.findIndex((v, i) => v !== clean[i]);
    if (at >= 0) bad.push(`${id}: data address ${at + 16} holds ${bad1[at]}, ${clean[at]} without the bad line`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'four out-of-range stores: error 10, descriptors, elements and padding unchanged' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p52-mem-oob');
