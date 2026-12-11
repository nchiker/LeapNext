#!/usr/bin/env node
// P3.4: the recorder of the pixel oracle (docs/parts/P3.4.md, plan review Q4/M5). Runs the programs of tests/lib/p34-cases.mjs on the plain machine with Leap's release ROM (the T3r procedure of tests/lib/t3.mjs) and
// Leap's REAL GFX_LINE on every line of lineCases() (a call to the routine, the bitmap hashed), and records them in out/baseline/p34.json. Its OWN lock, p34.lock.json (project root); oracle.mjs, oracle-examples.mjs
// and their locks are not touched.
//   node tools/oracle-p34.mjs [--rebuild --reason "text" [--relock]]
//   - It never overwrites: an existing out/baseline/p34.json is kept (exit 2) unless --rebuild --reason is given; a missing file with a lock present is not regenerated silently.
//   - Every program and line is recorded TWICE on fresh machines; the two records must be identical.
//   - Installed only when the whole run is good, and (with a lock) only when its SHA-256 equals the lock's; a different hash needs --rebuild --relock (the old hash stays in the lock).
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { plainMachine, ROMS, leapSyms, runUntil, poke, callRoutine } from './machine.mjs';
import { IMAGE_SETS } from '../tests/lib/inputs.mjs';
import { makeEnv, imageKey, glyphPath, runCase } from '../tests/lib/t3.mjs';
import { programs, lineCases } from '../tests/lib/p34-cases.mjs';

const LN = join(dirname(fileURLToPath(import.meta.url)), '..'), abs = (p) => join(LN, p);
const argv = process.argv.slice(2), opt = (n, d) => { const k = argv.indexOf(n); return k < 0 ? d : argv[k + 1]; };
const rebuild = argv.includes('--rebuild'), relock = argv.includes('--relock'), reason = opt('--reason', null);
const outPath = abs('out/baseline/p34.json'), lockPath = abs('p34.lock.json');
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const fail = (msg, code = 2) => { console.error(msg); process.exit(code); };
const lock = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')) : null;
if (existsSync(outPath) && !rebuild) fail('oracle-p34: out/baseline/p34.json already exists. It is a reference: not overwritten.\nTo record it again on purpose: node tools/oracle-p34.mjs --rebuild --reason "why"');
if (!existsSync(outPath) && lock && !rebuild) fail(`oracle-p34: out/baseline/p34.json is missing, but p34.lock.json records one from ${lock.date} (${lock.sha256.slice(0, 12)}). Not regenerated silently (--rebuild --reason "why").`);
if (rebuild && !reason) fail('oracle-p34: --rebuild needs --reason "why"');
if (relock && !rebuild) fail('oracle-p34: --relock goes with --rebuild --reason');

const rd = (p) => new Uint8Array(readFileSync(abs(p)));
const leap = { home: rd(IMAGE_SETS.leap.home), ex: rd(IMAGE_SETS.leap.ex) }, key = imageKey(leap.home, leap.ex);
if (!existsSync(abs(glyphPath(key)))) fail(`oracle-p34: ${glyphPath(key)} is missing: run tools/oracle.mjs first`, 1);
const env = makeEnv({ read: rd, newMachine: () => plainMachine({ home: leap.home, ex: leap.ex }), images: leap });

const recordPrograms = () => Object.fromEntries(programs().map((k) => [k.id, runCase(env, k, 'run').t3r]));
const recordLines = () => {
  const S = leapSyms(abs('vendor/leap/build')), lm = plainMachine({ home: ROMS.leap.home, ex: ROMS.leap.ex }), ret = S.get('IO_READ_KEY');
  runUntil(lm, [ret], { maxInstr: 200_000_000 });
  return lineCases().map(([x0, y0, x1, y1]) => {
    lm.memory.ram.fill(0, 0x4000, 0x5800);
    poke(lm, S.get('GFX_LINE_X0'), [x0, y0, x1, y1]); poke(lm, S.get('GFX_LINE_ATTR'), [7]); poke(lm, S.get('GFX_LINE_OVER'), [0]);
    callRoutine(lm, S.get('GFX_LINE'), { retTo: ret });
    if (runUntil(lm, [ret], { maxInstr: 400000 }).status !== 'HIT') throw new Error(`GFX_LINE ${x0},${y0},${x1},${y1} did not return`);
    return sha256(lm.memory.ram.slice(0x4000, 0x5800)).slice(0, 16);
  });
};
const t0 = Date.now();
const a = { programs: recordPrograms(), lines: recordLines() }, b = { programs: recordPrograms(), lines: recordLines() };
if (JSON.stringify(a) !== JSON.stringify(b)) fail('oracle-p34: the two recordings differ (not deterministic). Nothing installed.', 1);
const bad = Object.entries(a.programs).filter(([, r]) => r.ce !== 0 || r.status !== 'OK').map(([id, r]) => `${id}: status ${r.status}, ce ${r.ce}`);
if (bad.length) fail(`oracle-p34: STOP, programs that do not run clean on Leap (the generator must give compile error 0, plan review H2): ${bad.slice(0, 6).join('; ')}`, 1);
const file = { schema: 1, leap_images: key, cases_sha256: sha256(readFileSync(abs('tests/lib/p34-cases.mjs'))), programs: a.programs, lines: a.lines };
const text = JSON.stringify(file), hash = sha256(text);
if (lock && hash !== lock.sha256 && !relock) fail(`oracle-p34: the new record (${hash.slice(0, 12)}) differs from the lock (${lock.sha256.slice(0, 12)}). Nothing installed. If intended: --rebuild --reason "why" --relock`, 1);
mkdirSync(dirname(outPath), { recursive: true });
const tmp = `${outPath}.${process.pid}.tmp`; writeFileSync(tmp, text); renameSync(tmp, outPath);
writeFileSync(lockPath, JSON.stringify({ date: new Date().toISOString(), sha256: hash, programs: Object.keys(a.programs).length, lines: a.lines.length, leap_images: key, cases_sha256: file.cases_sha256, ...(lock && relock ? { previous: lock.sha256, reason } : {}) }, null, 1) + '\n');
console.log(`oracle-p34: ${Object.keys(a.programs).length} programs and ${a.lines.length} lines recorded twice (identical), sha256 ${hash.slice(0, 12)}, ${Date.now() - t0} ms; lock written`);
