// P5.3 t2:p53-mem-float-store (docs/parts/P5.3.md 8): a float stored into an integer-filled array writes its own 5 bytes and nothing else: the neighbours stay zero, the scalars keep their values,
// and the data bank differs from the same program without the store at those bytes only.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { bankBytes, peek } from '../../tools/machine.mjs';
import { flt } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], env = ctxEnv(ctx), SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  const go = (id, store) => {
    let m = null;
    const lines = ['DIM a(3)', 'x = 1', 'y = 2', 'z = 3', store, 'PRINT x; " "; y; " "; z; " "; a(0); " "; a(2)'];
    const r = runCase(env, { set: 'p53', id, lines, keys: [], maxi: 200_000_000, packages: [], tags: [] }, 'run', { onRunMachine: (mm) => { m = mm; } }).t3r;
    if (r.ce !== 0 || r.ve !== 0) bad.push(`${id}: ce ${r.ce} ve ${r.ve}`);
    if (r.rows[0].trim() !== '1 2 3 0 0') bad.push(`${id}: printed "${r.rows[0].trim()}"`);
    return bankBytes(m, peek(m, S('RAM_MAP'))[0]);
  };
  const plain = go('without', 'w = 2.5'), stored = go('with', 'a(1) = 2.5');
  const diff = [];
  for (let i = 0; i < 8192; i++) if (plain[i] !== stored[i]) diff.push(i);
  if (diff.some((i) => i < 37 || i > 41)) bad.push(`bytes outside a(1) changed: ${diff.slice(0, 8)}`);
  if (String([...stored.subarray(37, 42)]) !== String(flt(2.5))) bad.push(`a(1) holds ${[...stored.subarray(37, 42)]}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : 'a(1) = 2.5 changes bytes 37-41 of the data bank only; a(0), a(2) and three scalars intact' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p53-mem-float-store');
