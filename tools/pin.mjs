// P0.1 pins (+ P0.2b): copy HW and LP at fixed commits (git archive only), copy Leap's saved results, build Leap in the
// copy, compare, record hashes.
// Usage: node tools/pin.mjs            copy, build, compare, write vendor/PINS.json
//        node tools/pin.mjs --verify   hash and compare against vendor/PINS.json (no copying)
// PIN_DATE=YYYY-MM-DD fixes the date written, so that two runs can be compared.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, rmSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const LN = join(dirname(fileURLToPath(import.meta.url)), '..');
const HW = '/home/charlie.day/Projects/2068-Hardware-IDE';
const LP = '/home/charlie.day/2068-Leap';
const HW_COMMIT = '51796b6b888a65daea8bb76ee159a8d761de6c2c';
const LP_COMMIT = '29356c7144b38ad30769f8840b957fa1d976049a';
const VENDOR = join(LN, 'vendor');
const HWC = join(VENDOR, 'hw-core');
const LPC = join(VENDOR, 'leap');
const RES = join(VENDOR, 'leap-results');
const PINS = join(VENDOR, 'PINS.json');

const EXPECT = {
  'leap-0.rom': '5d2aa71dfe944811bcf58247952cb601e28a5c5fa2fac48508fed13579aa94f3',
  'leap-1.rom': 'c52f966998a6af48851819a8b738c8c0585c8523c64e9ca3ec7e491bc91b4e75',
  'commands.bin': 'fd3cddd68559ab13dc511d6a87f9bb2dde576bd7cfac6c745c72098b6385ddaa',
  'ts2068-0.rom': '6338f94b2ee5000b81a64a4f055b8f1d2db6e669e52cafc11233ff63896fae13',
  'ts2068-1.rom': 'e52e861bd30c144f174a596233c6f3e5804cff170fdc50d44ba61a1683b8174c',
};
// Leap's saved results: untracked LP files, so git archive does not carry them (P0.1 step 4).
const RESULTS = [
  { src: join(LP, 'build/qual/2068-Leap.jsonl'), name: '2068-Leap.jsonl', sha: 'b3f80b3860e8a7ec015266a17ea571351b29245586eb6a94e60f505d6874fe55' },
  { src: join(LP, 'build/doc-examples/results.jsonl'), name: 'results.jsonl', sha: 'e5c30dc301f8106cc140ac91309443af4af273cad8e58380c9424d5681e9860e' },
];

function fail(msg) { console.error('pin: STOP: ' + msg); process.exit(1); }
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const shaText = (t) => createHash('sha256').update(t).digest('hex');
function run(cmd, args, opts = {}) { return execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...opts }); }
function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p)); else if (e.isFile()) out.push(p);
  }
  return out.sort();
}
function sortKeys(o) {
  if (Array.isArray(o)) return o.map(sortKeys);
  if (o && typeof o === 'object') return Object.fromEntries(Object.keys(o).sort().map(k => [k, sortKeys(o[k])]));
  return o;
}
// The only commands run against HW/LP besides git archive and the two file copies. --no-optional-locks: read-only.
const git = (tree, ...args) => run('git', ['--no-optional-locks', '-C', tree, ...args]);
function live(tree, commit) {
  try { git(tree, 'cat-file', '-e', commit + '^{commit}'); } catch { fail(`commit ${commit} is not in ${tree}`); }
  return { head: git(tree, 'rev-parse', 'HEAD').trim(), status: git(tree, 'status', '--porcelain') };
}
function hwHashes() {
  const h = {};
  for (const f of walk(HWC)) h[relative(HWC, f)] = sha(f);
  return h;
}
const LEAP_BUILD_FIXED = ['test_basic.bin', 'exrom.bin', 'test_basic.sym', 'exrom.sym', 'test_basic.lst'];
function leapHashes() {
  const b = join(LPC, 'build');
  const pk = readdirSync(b).filter(n => /^v2_package_.*\.bin$/.test(n)).sort();
  const h = {};
  for (const n of [...LEAP_BUILD_FIXED, ...pk]) h['build/' + n] = sha(join(b, n));
  return h;
}
// One SHA-256 over the sorted (path, sha) list of every file under vendor/leap, excluding build/, __pycache__/ and the root v2_*.bin.
function leapSourceTree() {
  const lines = [];
  for (const f of walk(LPC)) {
    const rel = relative(LPC, f);
    if (rel.startsWith('build/') || rel.split('/').includes('__pycache__') || /^v2_[^/]*\.bin$/.test(rel)) continue;
    lines.push(`${rel}\t${sha(f)}\n`);
  }
  return shaText(lines.join(''));
}
function resultHashes() {
  const h = {};
  for (const r of RESULTS) h[r.name] = sha(join(RES, r.name));
  return h;
}
// The SHA-256 of the pins JSON without the date, the HEADs and content_sha itself.
function contentSha(pins) {
  const c = structuredClone(pins);
  delete c.date; delete c.content_sha; delete c.hw.head; delete c.lp.head;
  return shaText(JSON.stringify(sortKeys(c)));
}

if (process.argv.includes('--verify')) {
  if (!existsSync(PINS)) fail('vendor/PINS.json missing: run node tools/pin.mjs');
  const rec = JSON.parse(readFileSync(PINS, 'utf8'));
  const bad = [];
  const cmp = (label, got, want) => { if (got !== want) bad.push(label); };
  const cmpMap = (label, got, want) => { for (const k of new Set([...Object.keys(got), ...Object.keys(want ?? {})])) cmp(label + k, got[k], want?.[k]); };
  cmpMap('hw-core/', hwHashes(), rec.hw_core_files);
  cmpMap('leap/', leapHashes(), rec.leap_build_files);
  cmp('leap_source_tree', leapSourceTree(), rec.leap_source_tree);
  cmpMap('leap-results/', resultHashes(), rec.leap_results);
  cmp('content_sha', contentSha(rec), rec.content_sha);
  if (bad.length) fail('verify mismatch: ' + bad.join(', '));
  console.log(`pin --verify: OK (${Object.keys(rec.hw_core_files).length} hw-core files, ${Object.keys(rec.leap_build_files).length} leap build files, source tree, ${RESULTS.length} results files; content_sha ${rec.content_sha.slice(0, 12)})`);
  process.exit(0);
}

// 1 record live trees (HEAD is recorded, not required to equal the pin; the pinned commit must exist)
const before = { hw: live(HW, HW_COMMIT), lp: live(LP, LP_COMMIT) };

// 2 copy HW
rmSync(HWC, { recursive: true, force: true }); mkdirSync(HWC, { recursive: true });
const hwTar = execFileSync('git', ['-C', HW, 'archive', HW_COMMIT, 'core', 'roms', 'tests/lib.mjs'], { maxBuffer: 1 << 28 });
execFileSync('tar', ['-x', '-C', HWC], { input: hwTar });

// 3 copy LP (committed tree only, never the working tree)
rmSync(LPC, { recursive: true, force: true }); mkdirSync(LPC, { recursive: true });
const lpTar = execFileSync('git', ['-C', LP, 'archive', LP_COMMIT], { maxBuffer: 1 << 28 });
execFileSync('tar', ['-x', '-C', LPC], { input: lpTar });

// 4 copy Leap's saved results (read only), and check their constants
rmSync(RES, { recursive: true, force: true }); mkdirSync(RES, { recursive: true });
for (const r of RESULTS) {
  if (!existsSync(r.src)) fail('missing Leap results file ' + r.src);
  copyFileSync(r.src, join(RES, r.name));
  if (sha(join(RES, r.name)) !== r.sha) fail(`${r.name}: ${sha(join(RES, r.name))} != ${r.sha}`);
}

// 5 build in the copy (default EXTRA_DEFS = the v2.1.2 release set)
try { run('make', ['-C', LPC, 'build', 'v2-packages'], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } }); }
catch (e) { fail('make failed: ' + String(e.stderr || e.message).split('\n').slice(-6).join(' | ')); }

// 6 compare
const bd = (n) => join(LPC, 'build', n);
const rm = (n) => join(HWC, 'roms', n);
const chk = (label, got, want) => { if (got !== want) fail(`${label}: ${got} != ${want}`); };
chk('build/test_basic.bin vs roms/leap-0.rom', sha(bd('test_basic.bin')), sha(rm('leap-0.rom')));
chk('build/test_basic.bin vs constant', sha(bd('test_basic.bin')), EXPECT['leap-0.rom']);
chk('build/exrom.bin vs roms/leap-1.rom', sha(bd('exrom.bin')), sha(rm('leap-1.rom')));
chk('build/exrom.bin vs constant', sha(bd('exrom.bin')), EXPECT['leap-1.rom']);
for (const n of ['commands.bin', 'ts2068-0.rom', 'ts2068-1.rom']) chk('roms/' + n, sha(rm(n)), EXPECT[n]);

// 7 write PINS.json
const pins = {
  date: process.env.PIN_DATE || new Date().toISOString().slice(0, 10),
  hw: { commit: HW_COMMIT, head: before.hw.head, path: HW },
  lp: { commit: LP_COMMIT, head: before.lp.head, path: LP },
  hw_core_files: hwHashes(),
  leap_build_files: leapHashes(),
  leap_source_tree: leapSourceTree(),
  leap_results: resultHashes(),
  versions: {
    node: run('node', ['--version']).trim(),
    sjasmplus: (r => (r.stdout + r.stderr).split('\n')[0].trim())(spawnSync('sjasmplus', ['--version'], { encoding: 'utf8' })), // prints its banner on stderr
    python3: run('python3', ['--version']).trim(),
  },
};
pins.content_sha = contentSha(pins);
writeFileSync(PINS, JSON.stringify(sortKeys(pins), null, 2) + '\n');

// 8 check nothing moved
const after = { hw: live(HW, HW_COMMIT), lp: live(LP, LP_COMMIT) };
for (const k of ['hw', 'lp']) {
  if (after[k].head !== before[k].head || after[k].status !== before[k].status) fail(`${k.toUpperCase()} HEAD/status changed`);
}
console.log('pin: OK');
console.log(`  HW ${HW_COMMIT.slice(0, 7)}  LP ${LP_COMMIT.slice(0, 7)}  (live HEADs ${before.hw.head.slice(0, 7)} / ${before.lp.head.slice(0, 7)})`);
for (const n of ['leap-0.rom', 'leap-1.rom']) console.log(`  ${n} ${sha(rm(n))}`);
console.log(`  content_sha ${pins.content_sha}`);
console.log(`  HW/LP HEAD and status unchanged`);
