// P2.1 (plan review finding 1): generates expected_diffs.json for the 57 package cases whose baseline loads a package that LeapNext no longer has.
//   node tools/gen-expected-diffs.mjs [--jobs N] [--out FILE] [--check]
// Input: tools/p21-package-cases.json { ids: [57 case ids], pins: { id: { ce, line } } } (committed, hand-written from the case programs).
// What it does: runs EVERY baseline case with the T3 procedure of tests/lib/t3.mjs (LeapNext's images on the full machine, the build's symbols,
// the case's packages dropped) and compares each with out/baseline/t3c.json and t3r.json. Then:
//   - a listed case that does not differ in a tier, or a case outside the list that differs: refuses (exit 1), writes nothing;
//   - a listed case whose pinned fields (ce, line, message, stop, status, ve) are not the pins' values: refuses;
//   - otherwise writes one entry per differing (unit, field): { unit, field, want: baseline value, got: new value, reason, part: "P2.1" }.
// --check: writes nothing; exits 1 when the entries it would write differ from the file on disk (the code review's re-run).
// It prints, per package, the distinct (tier, field, got) classes, so a reviewer judges the classes and not the 742 lines.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const LN = join(dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p) => new Uint8Array(readFileSync(join(LN, p)));
const txt = (p) => readFileSync(join(LN, p), 'utf8');

const { fullMachine } = await import('./machine.mjs');
const T3 = await import('../tests/lib/t3.mjs');

// ---- one case on LeapNext, as unitRun does it: the build's symbols (exrom.sym first), msgNames by Leap's V2_MSG_* names, packages dropped ----
function makeLeapNextEnv() {
  const home = rd('out/build/leapnext-0.rom'), ex = rd('out/build/leapnext-1.rom'), banks = rd('out/build/leapnext-banks.bin');
  const S = T3.parseSyms(['out/build/exrom.sym', 'out/build/home.sym'].map(txt)).S;
  const sym = T3.symLookup(S);
  const msgNames = new Map();
  for (const n of T3.parseSyms(T3.SYM_FILES.map(txt)).order) if (n.startsWith('V2_MSG_') && S.has(n)) msgNames.set(S.get(n), n.slice(7));
  const glyphFile = T3.glyphPath(JSON.parse(txt('out/baseline/meta.json')).images.key);
  return T3.makeEnv({ read: rd, newMachine: () => fullMachine({ home, ex, banks }), glyphFile, symbols: { sym, msgNames } });
}

if (!isMainThread) {
  const env = makeLeapNextEnv();
  for (const k of workerData.cases) {
    let out;
    try { out = { id: `${k.set}:${k.id}`, rec: T3.runCase(env, { ...k, packages: [] }, 'run') }; } catch (e) { out = { id: `${k.set}:${k.id}`, error: String((e && e.stack) || e) }; }
    parentPort.postMessage(out);
  }
  process.exit(0);
}

// ---- main ----
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf(n); return i < 0 ? d : argv[i + 1]; };
const jobs = Number(opt('--jobs', 4)), outFile = opt('--out', 'expected_diffs.json'), check = argv.includes('--check');
const listed = JSON.parse(txt('tools/p21-package-cases.json'));
const inList = new Set(listed.ids);
const cases = JSON.parse(txt('out/baseline/cases.json'));
const baseT3c = JSON.parse(txt('out/baseline/t3c.json')), baseT3r = JSON.parse(txt('out/baseline/t3r.json'));
const got = new Map();
await new Promise((resolve, reject) => {
  let live = jobs;
  for (let w = 0; w < jobs; w++) {
    const mine = cases.filter((_, i) => i % jobs === w);
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { cases: mine } });
    worker.on('message', (m) => got.set(m.id, m));
    worker.on('error', reject);
    worker.on('exit', () => { if (--live === 0) resolve(); });
  }
});

const REASON = 'package case (OD7, OD13, OD15): the package registry and the package words left in P2.1, so the word is an unknown identifier at compile time; pinned by t2:p21-excused-pins';
const MSG = { 2: 'SYNTAX ERROR 2', 32: 'SYNTAX ERROR 32', 64: 'UNEXPECTED' };
const problems = [], entries = [], classes = new Map();
for (const k of cases) {
  const id = `${k.set}:${k.id}`, r = got.get(id);
  if (!r || r.error) { problems.push(`${id}: did not run: ${r?.error?.split('\n')[0]}`); continue; }
  const diffs = {};
  for (const [tier, base] of [['t3c', baseT3c], ['t3r', baseT3r]]) diffs[tier] = T3.compare(tier, k, base[id], r.rec[tier], `${tier}:${id}`, []).diffs;
  const differs = diffs.t3c.length + diffs.t3r.length > 0;
  if (!inList.has(id)) { if (differs) problems.push(`${id}: differs but is not in the list (${T3.describe([...diffs.t3c, ...diffs.t3r])})`); continue; }
  for (const tier of ['t3c', 't3r']) if (!diffs[tier].length) problems.push(`${id}: listed, but ${tier} does NOT differ`);
  const pin = listed.pins[id];
  if (!pin) { problems.push(`${id}: no pin`); continue; }
  const c = r.rec.t3c, t = r.rec.t3r;
  const want = { 't3c.stop': 'message', 't3c.ce': pin.ce, 't3c.line': pin.line, 't3r.status': 'OK', 't3r.ce': pin.ce, 't3r.ve': 0, 't3r.msg': MSG[pin.ce], 't3r.line': pin.line };
  const have = { 't3c.stop': c.stop, 't3c.ce': c.ce, 't3c.line': c.line, 't3r.status': t.status, 't3r.ce': t.ce, 't3r.ve': t.ve, 't3r.msg': t.msg, 't3r.line': t.line };
  for (const f of Object.keys(want)) if (want[f] !== have[f]) problems.push(`${id}: ${f} is ${JSON.stringify(have[f])}, the pin says ${JSON.stringify(want[f])}`);
  const pkg = (k.packages ?? []).join('+') || '(none)';
  for (const tier of ['t3c', 't3r']) for (const d of diffs[tier]) {
    entries.push({ unit: `${tier}:${id}`, field: d.field, want: d.want, got: d.got, reason: REASON, part: 'P2.1' });
    const kind = /^rows\[/.test(d.field) ? 'rows' : d.field, key = `${pkg} | ${tier} ${kind}`;
    const v = ['bytecode', 'attrs', 'attrs2', 'pixels'].includes(kind) ? '(hash/hex differs)' : JSON.stringify(d.got);
    if (!classes.has(key)) classes.set(key, new Map());
    classes.get(key).set(v, (classes.get(key).get(v) ?? 0) + 1);
  }
}
for (const id of listed.ids) if (!cases.some((k) => `${k.set}:${k.id}` === id)) problems.push(`${id}: in the list, not in cases.json`);

console.log(`cases run: ${got.size}; listed: ${listed.ids.length}; entries: ${entries.length} (t3c ${entries.filter((e) => e.unit.startsWith('t3c:')).length}, t3r ${entries.filter((e) => e.unit.startsWith('t3r:')).length})`);
console.log('classes (package | tier field -> distinct got values with counts):');
for (const [key, m] of [...classes].sort()) {
  const vals = [...m].sort((a, b) => b[1] - a[1]);
  console.log(`  ${key}: ` + vals.slice(0, 5).map(([v, n]) => `${v.length > 60 ? v.slice(0, 57) + '...' : v} x${n}`).join('; ') + (vals.length > 5 ? `; +${vals.length - 5} more` : ''));
}
if (problems.length) { console.error(`REFUSED: ${problems.length} problem(s)`); for (const p of problems.slice(0, 20)) console.error('  ' + p); process.exit(1); }
const text = '[\n' + entries.map((e) => JSON.stringify(e)).join(',\n') + '\n]\n';
if (check) {
  const same = existsSync(join(LN, outFile)) && readFileSync(join(LN, outFile), 'utf8') === text;
  console.log(same ? `${outFile}: identical to what this run generates` : `${outFile}: DIFFERS from what this run generates`);
  process.exit(same ? 0 : 1);
}
writeFileSync(join(LN, outFile), text);
console.log(`wrote ${outFile}: ${entries.length} entries`);
