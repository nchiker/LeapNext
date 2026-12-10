// P0.4: a worker thread of tools/oracle.mjs. Runs its share of the cases; every `every`-th case (by index) is run twice and the two
// records compared (the determinism sample). Reads files itself, in the one place the oracle is allowed to (units go through ctx).
import { parentPort, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plainMachine } from './machine.mjs';
import { makeEnv, runCase } from '../tests/lib/t3.mjs';

const LN = join(dirname(fileURLToPath(import.meta.url)), '..');
const { cases, indices, every, home, ex } = workerData;
const images = { home: new Uint8Array(home), ex: new Uint8Array(ex) };
const env = makeEnv({ read: (p) => new Uint8Array(readFileSync(join(LN, p))), newMachine: () => plainMachine({ home: images.home, ex: images.ex }), images });
for (const [k, i] of indices.entries()) {
  const t0 = Date.now();
  let out;
  try {
    const opts = { end: !!cases[k].shot };   // the end screen of a shot= case goes to the screenshot cross-check, outside the records
    const rec = runCase(env, cases[k], 'run', opts);
    let determinism = 'not sampled';
    if (i % every === 0) determinism = JSON.stringify(runCase(env, cases[k], 'run', opts)) === JSON.stringify(rec) ? 'identical' : 'DIFFERENT';
    out = { i, rec, determinism, ms: Date.now() - t0 };
  } catch (e) { out = { i, error: String((e && e.stack) || e), ms: Date.now() - t0 }; }
  parentPort.postMessage(out);
}
