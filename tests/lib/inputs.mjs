// P0.3: file ids, hashing and the recorded `ctx` inputs. No machine here, so the runner (parent) can use it without vendor/.
// An input spec is { kind, ..., sig }: `sig` is what the input was when the unit passed, and inputNow(spec) is what it is now.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LN = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const sortKeys = (o) => Array.isArray(o) ? o.map(sortKeys)
  : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, sortKeys(o[k])])) : o;
export const canon = (o) => JSON.stringify(sortKeys(o));

// Paths in specs are relative to LN. Anything outside LN is refused.
export function rel(p) {
  const r = isAbsolute(p) ? relative(LN, p) : relative(LN, resolve(LN, p));
  if (r.startsWith('..') || isAbsolute(r)) throw new Error(`path outside LeapNext: ${p}`);
  return r;
}
export const abs = (p) => join(LN, rel(p));
export const testsRoot = () => process.env.LN_TESTS_ROOT ?? 'out/tests';
export const baselineDir = () => process.env.LN_BASELINE_DIR ?? 'out/baseline';
export const expectedFile = () => process.env.LN_EXPECTED_FILE ?? 'expected_diffs.json';

export const SYM_FILES = {
  home: 'vendor/leap/build/test_basic.sym', exrom: 'vendor/leap/build/exrom.sym',
  'build-home': 'out/build/home.sym',
  'build-exrom': 'out/build/home.sym',   // P4.4-2: the EXROM is retired and what it held is HOME code; the id stays for the units that name it (plan review L11)
  'build-bank3': 'out/build/banks/3/bank.sym',   // P4.4: the compiler's labels (bank 3)
  'build-bank4': 'out/build/banks/4/bank.sym',   // P4.4-2: the editor's (and text driver's) labels
  'app-home': 'out/app/build/home.sym', 'app-bank3': 'out/app/build/banks/3/bank.sym', 'app-bank7': 'out/app/build/banks/7/bank.sym',   // the app set (docs/parts/APP.md)
};
export function symPath(id) {
  if (id.startsWith('file:')) return rel(id.slice(5));
  if (!SYM_FILES[id]) throw new Error(`unknown symbol file id "${id}" (home, exrom, build-home, build-exrom, build-bank3, build-bank4, app-home, app-bank3, app-bank7, file:<path>)`);
  return SYM_FILES[id];
}
export const IMAGE_SETS = {
  build: { home: 'out/build/leapnext-0.rom', ex: 'out/build/leapnext-1.rom', banks: 'out/build/leapnext-banks.bin' },
  'build-app': { home: 'out/app/build/leapnext-0.rom', ex: 'out/app/build/leapnext-1.rom', banks: 'out/app/build/leapnext-banks.bin' },
  leap: { home: 'vendor/hw-core/roms/leap-0.rom', ex: 'vendor/hw-core/roms/leap-1.rom' },
  stock: { home: 'vendor/hw-core/roms/ts2068-0.rom', ex: 'vendor/hw-core/roms/ts2068-1.rom' },
  commands: { banks: 'vendor/hw-core/roms/commands.bin' },
};
export function imageSet(set) {
  if (set.startsWith('dir:')) {
    const dir = rel(set.slice(4)), out = {};
    for (const [role, name] of [['home', 'home.rom'], ['ex', 'ex.rom'], ['banks', 'banks.bin']]) if (existsSync(abs(join(dir, name)))) out[role] = join(dir, name);
    return out;
  }
  if (!IMAGE_SETS[set]) throw new Error(`unknown image set "${set}" (build, leap, stock, commands, dir:<path>)`);
  return IMAGE_SETS[set];
}

const symCache = new Map();
export function readSym(id, name) { // value, or null when the file or the name is missing
  const p = symPath(id);
  if (!existsSync(abs(p))) return null;
  const key = p + ':' + sha256(readFileSync(abs(p)));
  if (!symCache.has(key)) {
    const m = new Map();
    for (const line of readFileSync(abs(p), 'utf8').split('\n')) {
      const t = line.trim().split(/\s+/);
      if (t.length >= 3 && t[1] === 'EQU') { const n = t[0].replace(/:+$/, ''); if (!m.has(n)) m.set(n, parseInt(t[2], 16)); }
    }
    symCache.set(key, m);
  }
  return symCache.get(key).get(name) ?? null;
}
export const fileSha = (p) => (existsSync(abs(p)) ? sha256(readFileSync(abs(p))) : null);

// Parsed JSON files are cached for the life of the process (about 2,000 units read cases.json and the baselines); resetCaches() is for
// the self-test, which rewrites files inside one process.
const jsonCache = new Map();
export function resetCaches() { jsonCache.clear(); symCache.clear(); }
const jsonOf = (p) => {
  const key = p + ':' + fileSha(p);
  if (!jsonCache.has(key)) jsonCache.set(key, JSON.parse(readFileSync(abs(p), 'utf8')));
  return jsonCache.get(key);
};
export function caseRecord(set, id) {
  const f = join(baselineDir(), 'cases.json');
  if (!existsSync(abs(f))) throw new Error(`${f} is missing (P0.4 creates it)`);
  const all = jsonOf(f);
  const rec = Array.isArray(all) ? all.find((c) => c.set === set && c.id === id) : all[`${set}:${id}`];
  if (!rec) throw new Error(`no case ${set}:${id} in ${f}`);
  return rec;
}
// The case ids of a set ("set:id", in file order); [] when cases.json does not exist yet (before P0.4).
export function caseIdList(set) {
  const f = join(baselineDir(), 'cases.json');
  if (!existsSync(abs(f))) return [];
  const all = jsonOf(f);
  return (Array.isArray(all) ? all : []).filter((c) => !set || c.set === set).map((c) => `${c.set}:${c.id}`);
}
export function baselineRecord(tier, key) {
  const f = join(baselineDir(), `${tier}.json`);
  if (!existsSync(abs(f))) throw new Error(`${f} is missing (P0.4 creates it)`);
  const rec = jsonOf(f)[key];
  if (rec === undefined) throw new Error(`no baseline record ${key} in ${f}`);
  return rec;
}
export function expectedEntries(unit) { // a `*` suffix on an entry's unit is a prefix wildcard; order kept (first match wins)
  const f = expectedFile();
  if (!existsSync(abs(f))) return [];
  return jsonOf(f).filter((e) => (e.unit.endsWith('*') ? unit.startsWith(e.unit.slice(0, -1)) : e.unit === unit));
}

// What an input is now (same form as spec.sig), or null when it cannot be evaluated (missing file, name or record).
export function inputNow(spec) {
  try {
    switch (spec.kind) {
      case 'sym': { const v = readSym(spec.file, spec.name); return v === null ? null : v.toString(16); }
      case 'file': return fileSha(spec.path);
      case 'case': return sha256(canon(caseRecord(spec.set, spec.id)));
      case 'caseids': return sha256(canon(caseIdList(spec.set ?? undefined)));   // the list of ids, not the records
      case 'baseline': return sha256(canon(baselineRecord(spec.tier, spec.key)));
      case 'expected': return sha256(canon(expectedEntries(spec.unit)));
      case 'imageset': return sha256(canon(imageSet(spec.set)));   // the role -> path map: which roles a dir: set has now
      default: return null;
    }
  } catch { return null; }
}

// The files an input spec reads (LeapNext-relative), for `--why`.
export function inputPaths(spec) {
  try {
    switch (spec.kind) {
      case 'sym': return [symPath(spec.file)];
      case 'file': return [rel(spec.path)];
      case 'case': return [join(baselineDir(), 'cases.json')];
      case 'caseids': return [join(baselineDir(), 'cases.json')];
      case 'baseline': return [join(baselineDir(), `${spec.tier}.json`)];
      case 'expected': return [expectedFile()];
      case 'imageset': return Object.values(imageSet(spec.set));
      default: return [];
    }
  } catch { return []; }
}
