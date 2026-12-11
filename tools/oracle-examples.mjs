#!/usr/bin/env node
// P3.2: the recorder of the editor oracle. Runs Leap's `keys` and `session` manual examples (27, the ones tools/export_corpus.py excludes) and the P3.2 editing and LIST cases
// (tools/p32-cases.json) on the plain machine with Leap's release ROM, through tests/lib/manual-ex.mjs (the procedure the t2:p32-* units use too), and records them in
// out/baseline/examples.json. It has its OWN lock, examples.lock.json (project root): tools/oracle.mjs and baseline.lock.json are not touched [P3.2 plan review finding 3].
//
//   node tools/oracle-examples.mjs [--dir DIR] [--rebuild --reason "text" [--relock]]
//
//   - It never overwrites: out/baseline/examples.json that exists is kept (exit 2) unless --rebuild --reason is given. A missing file with a lock present is not regenerated silently either.
//   - Every case runs TWICE, on fresh machines; the two records must be identical (determinism).
//   - Cross-checks, each a STOP on an unexplained mismatch (exit 1, nothing installed): (a) every manual example against its own `screen`/`output` text, with Leap's own rules
//     (screen_matches, step_matches: a `...` line is any drawing / blank rows); (b) every manual example against Leap's saved result `actual` in vendor/leap-results/results.jsonl.
//   - The file is installed only when the whole run is good, and (with a lock) only when its SHA-256 equals the lock's; --rebuild with a different hash needs --relock, which keeps the old hash in the lock.
//   - oracle.mjs --rebuild moves the whole out/baseline aside (out/baseline.prev): examples.json must then be copied back or re-recorded here (it must give the lock's hash).
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { plainMachine } from './machine.mjs';
import { IMAGE_SETS } from '../tests/lib/inputs.mjs';
import { makeEnv, imageKey, glyphPath } from '../tests/lib/t3.mjs';
import { runExample, keySpec, screenMatches, stepMatches } from '../tests/lib/manual-ex.mjs';

const LN = join(dirname(fileURLToPath(import.meta.url)), '..');
const abs = (p) => join(LN, p);
const argv = process.argv.slice(2);
const opt = (name, dflt) => { const k = argv.indexOf(name); return k < 0 ? dflt : argv[k + 1]; };
const rebuild = argv.includes('--rebuild'), relock = argv.includes('--relock'), reason = opt('--reason', null);
const dir = opt('--dir', 'out/baseline').replace(/\/+$/, ''), isDefault = resolve(abs(dir)) === resolve(abs('out/baseline'));
const outPath = abs(join(dir, 'examples.json')), lockPath = abs('examples.lock.json');
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const fail = (msg, code = 2) => { console.error(msg); process.exit(code); };

const lock = isDefault && existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')) : null;
if (existsSync(outPath) && !rebuild) fail(`oracle-examples: ${dir}/examples.json already exists. The editor oracle is a reference: it is not overwritten.\nTo record it again on purpose: node tools/oracle-examples.mjs --rebuild --reason "why"`);
if (!existsSync(outPath) && lock && !rebuild) fail(`oracle-examples: ${dir}/examples.json is missing, but examples.lock.json records one from ${lock.date} (${lock.sha256.slice(0, 12)}). It is not regenerated silently (did oracle.mjs --rebuild move out/baseline aside?).\nTo record it again and check it against the lock: node tools/oracle-examples.mjs --rebuild --reason "why"`);
if (rebuild && !reason) fail('oracle-examples: --rebuild needs --reason "why"');
if (relock && !rebuild) fail('oracle-examples: --relock goes with --rebuild --reason');

// ---- the inputs: Leap's examples (python, from Leap's own sources) and the P3.2 cases ----
const ex = spawnSync('python3', ['-I', '-B', abs('tools/export_examples.py'), abs('vendor/leap')], { encoding: 'utf8', maxBuffer: 64 << 20, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
if (ex.status !== 0) fail(`oracle-examples: export_examples.py failed:\n${ex.stderr}`, 1);
const examples = JSON.parse(ex.stdout);
if (examples.length !== 27 || examples.filter((e) => e.kind === 'keys').length !== 19 || examples.filter((e) => e.kind === 'session').length !== 8) fail(`oracle-examples: expected 27 examples (19 keys, 8 session), exported ${examples.length}`, 1);
const caseFile = readFileSync(abs('tools/p32-cases.json'), 'utf8'), p32 = JSON.parse(caseFile).map((c) => ({ ...c, keycodes: keySpec(c.keys), maxi: 300_000_000 }));
for (const e of examples) e.keycodes ??= [];

// ---- Leap's machine and its glyph table (made by tools/oracle.mjs; not made here) ----
const rd = (p) => new Uint8Array(readFileSync(abs(p)));
const leap = { home: rd(IMAGE_SETS.leap.home), ex: rd(IMAGE_SETS.leap.ex) }, key = imageKey(leap.home, leap.ex);
if (!existsSync(abs(glyphPath(key)))) fail(`oracle-examples: ${glyphPath(key)} is missing: run tools/oracle.mjs first (it makes Leap's glyph table)`, 1);
const env = makeEnv({ read: rd, newMachine: () => plainMachine({ home: leap.home, ex: leap.ex }), images: leap });

const run = (list) => Object.fromEntries(list.map((c) => [c.id, runExample(env, c)]));
const t0 = Date.now();
const first = run([...examples, ...p32]), second = run([...examples, ...p32]);
const problems = [];
for (const id of Object.keys(first)) if (JSON.stringify(first[id]) !== JSON.stringify(second[id])) problems.push(`${id}: the two runs differ (not deterministic)`);

// ---- (a) against the manual's own text, with Leap's rules ----
let manualChecks = 0;
for (const e of examples) {
  const r = first[e.id];
  if (e.kind === 'keys') {
    if (e.out !== null && !screenMatches(r.text, e.out)) problems.push(`${e.id}: screen ${JSON.stringify(r.text)} does not match the manual's ${JSON.stringify(e.out)}`);
    manualChecks++;
  } else {
    e.steps.forEach(([cmd, want], i) => {
      const s = r.steps[i];
      let good, what;
      if (Array.isArray(want)) { good = (want[0] === 'ce' ? s.ce : s.ve) === want[1]; what = want.join(':'); } else if (cmd === 'EDIT' || cmd === 'NEW') { good = s.ce === 0 && s.ve === 0; what = ''; } else { good = s.ce === 0 && s.ve === 0 && stepMatches(s.area, want); what = JSON.stringify(want); }
      if (!good) problems.push(`${e.id} step ${JSON.stringify(cmd)}: got ce=${s.ce} ve=${s.ve} ${JSON.stringify(s.area)}, the manual wants ${what}`);
      manualChecks++;
    });
  }
}
// ---- (b) against Leap's saved results ----
const saved = new Map(readFileSync(abs('vendor/leap-results/results.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((r) => [r.id, r]));
let savedChecks = 0;
for (const e of examples) {
  const s = saved.get(e.id), r = first[e.id];
  if (!s) { problems.push(`${e.id}: no saved Leap result`); continue; }
  if (s.status !== 'PASS') problems.push(`${e.id}: Leap's own saved result is ${s.status}`);
  const got = e.kind === 'keys' ? r.text : r.steps.map((x) => [x.cmd, x.area, x.ce, x.ve]);
  if (JSON.stringify(got) !== JSON.stringify(s.actual)) problems.push(`${e.id}: Leap's saved actual ${JSON.stringify(s.actual).slice(0, 160)} differs from the record ${JSON.stringify(got).slice(0, 160)}`);
  savedChecks++;
}
if (problems.length) { console.error(`oracle-examples: STOP, ${problems.length} problem(s), nothing installed:\n  ${problems.slice(0, 12).join('\n  ')}`); process.exit(1); }

// ---- install ----
const file = { schema: 1, leap_images: key, glyphs: glyphPath(key), cases_sha256: sha256(caseFile), inputs: Object.fromEntries([...examples, ...p32].map((e) => [e.id, e])), examples: Object.fromEntries(examples.map((e) => [e.id, first[e.id]])), cases: Object.fromEntries(p32.map((c) => [c.id, first[c.id]])) };
const text = JSON.stringify(file), hash = sha256(text);
if (lock && hash !== lock.sha256 && !relock) fail(`oracle-examples: the new record (${hash.slice(0, 12)}) differs from the lock (${lock.sha256.slice(0, 12)}). Nothing installed. If the change is intended: --rebuild --reason "why" --relock`, 1);
mkdirSync(dirname(outPath), { recursive: true });
const tmp = `${outPath}.${process.pid}.tmp`;
writeFileSync(tmp, text); renameSync(tmp, outPath);
if (isDefault) {
  const entry = { date: new Date().toISOString(), sha256: hash, examples: examples.length, cases: p32.length, leap_images: key, cases_sha256: file.cases_sha256, ...(lock && relock ? { previous: lock.sha256, reason } : {}) };
  writeFileSync(lockPath, JSON.stringify(entry, null, 1) + '\n');
}
console.log(`oracle-examples: ${examples.length} examples + ${p32.length} cases recorded twice (identical), ${manualChecks} manual-text checks and ${savedChecks} saved-result checks passed, sha256 ${hash.slice(0, 12)}, ${Date.now() - t0} ms${isDefault ? '; lock written' : ''}`);
