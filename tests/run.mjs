// P0.3: the test runner. Runs the units whose inputs changed, skips the rest with a reason, writes out/tests/summary.txt.
//   node tests/run.mjs --all [--jobs N]            every unit
//   node tests/run.mjs --tier t2 [--jobs N]        one tier (t0 t1 t2 t3c t3r t4)
//   node tests/run.mjs --why FILE...               what a change to FILE would rerun (runs nothing)
//   node tests/run.mjs --force [--tier X | unit ids] --reason "text"
//   node tests/run.mjs --selftest                  the proof of the skip rule
// An agent reads only out/tests/summary.txt (the full output of each unit is in out/tests/log/<unit>.log).
// Only `node:` modules are imported statically: the lib modules are imported (await import) AFTER the summary is deleted and the stop handlers
// are registered, so a harness module that fails to load writes a STOP summary instead of leaving the last green one [final fix pass N2].
import { writeFileSync, mkdirSync, existsSync, readFileSync, rmSync, renameSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

// A stop must not leave the last run's green summary behind: summary.txt is deleted at the start of a run, and every stop writes a STOP line
// (with TOTAL fail=1, PINS and BUILD) in its place [P0.3 code review F4]. Everything die() needs is in this file (none of lib/).
const HERE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const summaryFile = () => join(HERE, process.env.LN_TESTS_ROOT ?? 'out/tests', 'summary.txt');
let runMode = false;
const flat = (t, max = 400) => { t = String(t).replace(/\s*\n\s*/g, ' | ').trim(); return t.length > max ? t.slice(0, max - 3) + '...' : t; };
function pinsOf() {
  const p = join(HERE, 'vendor/PINS.json');
  if (!existsSync(p)) return null;
  const j = JSON.parse(readFileSync(p, 'utf8'));
  return { content: j.content_sha, node: j.versions?.node, hw: j.hw.commit, lp: j.lp.commit };
}
const tailLines = (pins) => {
  const rom = join(HERE, 'out/build/leapnext-0.rom');
  return [
    `PINS ${pins ? `hw-core=${pins.hw.slice(0, 7)} leap=${pins.lp.slice(0, 7)} content=${pins.content.slice(0, 12)}` : 'none'} node=${process.version}`,
    `BUILD ${existsSync(rom) ? createHash('sha256').update(readFileSync(rom)).digest('hex').slice(0, 12) : 'none'}`,
  ];
};
function die(msg) {
  console.error('run: ' + msg);
  if (runMode) {
    let pins = null;
    try { pins = pinsOf(); } catch { /* the stop may be about the pins */ }
    try {
      mkdirSync(dirname(summaryFile()), { recursive: true });
      writeFileSync(summaryFile(), [`STOP ${flat(msg)}`, 'TOTAL pass=0 fail=1 skip=0 time=0.0s', ...tailLines(pins)].join('\n') + '\n');
    } catch { /* nothing more can be done */ }
  }
  process.exit(2);
}
process.on('uncaughtException', (e) => die('uncaught: ' + ((e && e.message) || e)));
process.on('unhandledRejection', (e) => die('unhandled rejection: ' + ((e && e.message) || e)));

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const opt = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined; };
const jobs = Math.max(1, Number(opt('--jobs') ?? 1));
const tiers = argv.flatMap((a, i) => (argv[i - 1] === '--tier' ? [a] : []));
const flagsWithValue = new Set(['--jobs', '--tier', '--reason']);
const positional = argv.filter((a, i) => !a.startsWith('--') && !flagsWithValue.has(argv[i - 1]));

if (has('--selftest')) {
  const { selftest } = await import('./lib/selftest.mjs');
  process.exit(await selftest() ? 0 : 1);
}
runMode = !has('--why');
// The last finished run's summary is kept as summary.prev.txt (a STOP summary is not).
if (runMode && existsSync(summaryFile())) {
  if (readFileSync(summaryFile(), 'utf8').startsWith('STOP ')) rmSync(summaryFile(), { force: true });
  else renameSync(summaryFile(), summaryFile().replace(/\.txt$/, '.prev.txt'));
}
let abs, sha256, LN, discover, loadState, processUnit, why, stateName, pinsInfo, NodeChanged, TIERS, oneLine, unusedExpected, testsRoot;
try {
  ({ abs, sha256, testsRoot, LN } = await import('./lib/inputs.mjs'));
  ({ discover, loadState, processUnit, why, stateName, pinsInfo, NodeChanged, TIERS, oneLine, unusedExpected } = await import('./lib/units.mjs'));
} catch (e) { die('a harness module failed to load: ' + String((e && e.message) || e).split('\n')[0]); }
if (has('--why')) {
  if (!positional.length) die('--why needs a file');
  for (const l of await why(positional)) console.log(l);
  process.exit(0);
}
if (!has('--all') && !tiers.length && !(has('--force') && positional.length)) die('usage: node tests/run.mjs --all | --tier T | --why FILE | --force ... --reason "text" | --selftest');
if (has('--force') && !opt('--reason')) die('--force needs --reason "text"');
for (const t of tiers) if (!TIERS.includes(t)) die(`unknown tier ${t}`);

// Pins and Node: a mismatch is a stop (RUNBOOK 7).
const pins = pinsInfo();
if (!pins) die('vendor/PINS.json is missing: run node tools/pin.mjs');
if (pins.node !== process.version) die(`Node changed: re-baseline (TEST_PLAN 7): PINS.json has ${pins.node}, running ${process.version}`);
try { execFileSync('node', ['tools/pin.mjs', '--verify'], { cwd: LN, stdio: 'pipe' }); }
catch (e) { die('pin mismatch (stop): ' + String(e.stderr || e.stdout || e.message).trim().split('\n').pop()); }

let units = await discover();
const allIds = units.map((u) => u.id);
// An id that matches no unit, or a selection that is empty, is a stop, never a green "pass=0 fail=0" [final fix pass N10].
const unknownIds = positional.filter((id) => !allIds.includes(id));
if (unknownIds.length) die(`no unit has the id ${unknownIds.slice(0, 3).join(', ')}${unknownIds.length > 3 ? ' ...' : ''}`);
if (tiers.length) units = units.filter((u) => tiers.includes(u.tier));
if (positional.length) units = units.filter((u) => positional.includes(u.id));
const force = has('--force');
if (!units.length) die(`no units selected${tiers.length ? ` (tier ${tiers.join(', ')} has none)` : ''}`);

const t0 = Date.now();
const results = new Array(units.length);
let next = 0;
// Longest first, by the ms each unit saved when it last passed, so that a long unit does not start alone at the end of the run. A t4 unit with no saved
// time counts as long. Only the start order changes: summary.txt lists the units in discovery order.
const rank = units.map((u) => loadState(u.id)?.ms ?? (u.tier === 't4' ? Number.MAX_SAFE_INTEGER : 0));
const order = units.map((u, i) => i).sort((a, b) => rank[b] - rank[a]);
async function worker() {
  while (next < units.length) {
    const i = order[next++];
    try { results[i] = await processUnit(units[i], { force }); }
    catch (e) { if (e instanceof NodeChanged) die(e.message); results[i] = { status: 'FAIL', text: 'runner error: ' + oneLine(String((e && e.message) || e).split('\n')[0]), ms: 0, log: String((e && e.stack) || e) }; }
  }
}
await Promise.all(Array.from({ length: jobs }, worker));

const logDir = abs(join(testsRoot(), 'log'));
mkdirSync(logDir, { recursive: true });
const lines = [];
if (force) lines.push(`FORCED reason: ${oneLine(opt('--reason'))}`);
const total = { PASS: 0, FAIL: 0, SKIP: 0 };
units.forEach((u, i) => {
  const r = results[i];
  total[r.status]++;
  lines.push(`${r.status} ${u.id} ${r.text}`);
  if (r.log !== null && r.log !== undefined) writeFileSync(join(logDir, stateName(u.id) + '.log'), r.log + '\n');
});
lines.push(...unusedExpected(allIds));
lines.push(`TOTAL pass=${total.PASS} fail=${total.FAIL} skip=${total.SKIP} time=${((Date.now() - t0) / 1000).toFixed(1)}s`);
lines.push(...tailLines(pins));
mkdirSync(dirname(summaryFile()), { recursive: true });
writeFileSync(summaryFile(), lines.join('\n') + '\n');
console.log(`out/tests/summary.txt: pass=${total.PASS} fail=${total.FAIL} skip=${total.SKIP}`);
process.exit(total.FAIL ? 1 : 0);
