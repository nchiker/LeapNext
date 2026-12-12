#!/usr/bin/env node
// P4.2: the recorder of the depth and maxima oracle (docs/parts/P4.2.md 8.1). Runs the programs of tests/lib/p42-cases.mjs on the plain machine with Leap's release ROM (the T3r procedure of tests/lib/t3.mjs) and records them in
// out/baseline/p42.json: the largest recursion depth (a bisect) with the records at it and one above it, and every maxima program. Its OWN lock, p42.lock.json (project root); oracle.mjs and its lock are not touched.
//   node tools/oracle-p42.mjs [--rebuild --reason "text" [--relock]]
// Never overwrites; each record is made twice on fresh machines and must be identical; installed only when the whole run is good (as tools/oracle-p34.mjs).
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { plainMachine } from './machine.mjs';
import { IMAGE_SETS } from '../tests/lib/inputs.mjs';
import { makeEnv, imageKey, glyphPath, runCase } from '../tests/lib/t3.mjs';
import { depthProgram, maximaPrograms, depthMax } from '../tests/lib/p42-cases.mjs';

const LN = join(dirname(fileURLToPath(import.meta.url)), '..'), abs = (p) => join(LN, p);
const argv = process.argv.slice(2), opt = (n, d) => { const k = argv.indexOf(n); return k < 0 ? d : argv[k + 1]; };
const rebuild = argv.includes('--rebuild'), relock = argv.includes('--relock'), reason = opt('--reason', null);
const outPath = abs('out/baseline/p42.json'), lockPath = abs('p42.lock.json');
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const fail = (msg, code = 2) => { console.error(msg); process.exit(code); };
const lock = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')) : null;
if (existsSync(outPath) && !rebuild) fail('oracle-p42: out/baseline/p42.json already exists. It is a reference: not overwritten.\nTo record it again on purpose: node tools/oracle-p42.mjs --rebuild --reason "why" [--relock]');
if (!existsSync(outPath) && lock && !rebuild) fail(`oracle-p42: out/baseline/p42.json is missing, but p42.lock.json records one from ${lock.date} (${lock.sha256.slice(0, 12)}). Not regenerated silently: use --rebuild --reason`);
if (rebuild && !reason) fail('oracle-p42: --rebuild needs --reason "why"');
if (relock && !rebuild) fail('oracle-p42: --relock goes with --rebuild --reason');

const rd = (p) => new Uint8Array(readFileSync(abs(p)));
const leap = { home: rd(IMAGE_SETS.leap.home), ex: rd(IMAGE_SETS.leap.ex) }, key = imageKey(leap.home, leap.ex);
if (!existsSync(abs(glyphPath(key)))) fail(`oracle-p42: ${glyphPath(key)} is missing: run tools/oracle.mjs first`, 1);
const env = makeEnv({ read: rd, newMachine: () => plainMachine({ home: leap.home, ex: leap.ex }), images: leap });
const run = (k) => runCase(env, k, 'run').t3r;

const record = () => {
  const max = depthMax((n) => run(depthProgram(n)));
  return { depth: { max, at: run(depthProgram(max)), above: run(depthProgram(max + 1)), at739: run(depthProgram(739)) }, maxima: Object.fromEntries(maximaPrograms().map((k) => [k.id, run(k)])) };
};
const t0 = Date.now();
const a = record(), b = record();
if (JSON.stringify(a) !== JSON.stringify(b)) fail('oracle-p42: the two recordings differ (not deterministic). Nothing installed.', 1);
const file = { schema: 1, leap_images: key, cases_sha256: sha256(readFileSync(abs('tests/lib/p42-cases.mjs'))), ...a };
const text = JSON.stringify(file), hash = sha256(text);
if (lock && hash !== lock.sha256 && !relock) fail(`oracle-p42: the new record (${hash.slice(0, 12)}) differs from the lock (${lock.sha256.slice(0, 12)}). Nothing installed. If intended: --rebuild --reason "why" --relock`, 1);
mkdirSync(dirname(outPath), { recursive: true });
const tmp = `${outPath}.${process.pid}.tmp`; writeFileSync(tmp, text); renameSync(tmp, outPath);
writeFileSync(lockPath, JSON.stringify({ date: new Date().toISOString(), sha256: hash, depth_max: a.depth.max, programs: Object.keys(a.maxima).length, leap_images: key, cases_sha256: file.cases_sha256, ...(lock && relock ? { previous: lock.sha256, reason } : {}) }, null, 1) + '\n');
console.log(`oracle-p42: depth max ${a.depth.max}; ${Object.keys(a.maxima).length} maxima programs recorded twice (identical); ${Object.entries(a.maxima).map(([id, r]) => `${id}=${r.status}/ce${r.ce}/ve${r.ve}`).join(' ')}; sha256 ${hash.slice(0, 12)}, ${Date.now() - t0} ms; lock written`);
