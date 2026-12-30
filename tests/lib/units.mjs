// P0.3: the runner's logic (parent side): units, state, the skip decision, running a unit in a child process.
// Only the parent writes state [f10]. Imports no machine, so it works whatever vendor/ holds.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join, dirname, resolve as resolvePath, relative } from 'node:path';
import { fork } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LN, abs, rel, sha256, canon, testsRoot, inputNow, inputPaths, resetCaches as resetInputCaches } from './inputs.mjs';
import { footprintBytes } from './footprint.mjs';
import { ALLOWED_BARE, harnessModuleOk } from './allow.mjs';

export const TIERS = ['t0', 't1', 't2', 't3c', 't3r', 't4'];
const CHILD = join(dirname(fileURLToPath(import.meta.url)), 'child.mjs');

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p)); else if (e.isFile()) out.push(p);
  }
  return out.sort();
}
export const stateName = (id) => id.replace(/[^A-Za-z0-9._-]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));
const statePath = (id) => abs(join(testsRoot(), 'state', stateName(id) + '.json'));

// ---- the pins, the harness, the node version ----
export function pinsInfo() {
  const p = abs('vendor/PINS.json');
  if (!existsSync(p)) return null;
  const j = readJson(p);
  return { content: j.content_sha, node: j.versions?.node, hw: j.hw.commit, lp: j.lp.commit };
}
// LN_LIB_DIR redirects the tests/lib part of the harness (the self-test plants a file in a COPY of tests/lib, never in the real one).
export function harnessFiles() {
  const lib = process.env.LN_LIB_DIR ?? 'tests/lib';
  return [...walk(abs(lib)).map(rel), 'tests/run.mjs', 'tools/machine.mjs', 'tools/app-file.mjs', 'package.json'].filter((f) => existsSync(abs(f))).sort();
}
let harnessCache = null;
export function harnessHash() {
  if (harnessCache === null) harnessCache = sha256(harnessFiles().map((f) => `${f}\t${sha256(readFileSync(abs(f)))}\n`).join(''));
  return harnessCache;
}
const lintCache = new Map();
// For the self-test, which rewrites files inside one process; a normal run never calls it.
export function resetCaches() { harnessCache = null; lintCache.clear(); resetInputCaches(); }

// ---- the lint: what a unit may import [P0.3 code review F3] ----
// A unit gets every input through ctx. Allowed imports (tests/lib/allow.mjs): the NAMED harness modules tools/machine.mjs, tests/lib/t3.mjs and
// tests/lib/standalone.mjs, and node:crypto, node:url, node:path. A unit that needs more is named here (with the imports it may add). The lint
// is enforced in processUnit: a hit is a FAIL. It reads text, so child.mjs checks the same list on every import the unit file makes at run
// time [final fix pass N1c, N4].
export const LINT_EXEMPT = { 'tests/t2/app-build.mjs': ['node:child_process'],'tests/t0/build-selftest.mjs': ['node:child_process'], 'tests/t1/p41-census.mjs': ['node:child_process'], 'tests/t2/p62b-wide-narrow.mjs': ['../lib/p62b.mjs'] };   // P6.2b: the helper that recompiles the corpus through t3.mjs (the unit holds no machine access itself)   // run tools/build.mjs and tools/census.mjs; declare their files with ctx.noMachine (P4.1 plan review H1)
const STATIC_IMPORT = /\b(?:import|export)\b\s*(?:[\w*${},\s]*?\bfrom\s*)?(['"])([^'"\n]+)\1/g;
const DYNAMIC_IMPORT = /\bimport\s*\(\s*([^)]*)\)/g;
const BANNED = [
  [/\brequire\s*\(|\bcreateRequire\b/, 'require'], [/\bprocess\s*\.\s*(binding|getBuiltinModule|dlopen)\b/, 'process.binding/getBuiltinModule'],
  [/\bmodule\s*\.\s*register(Hooks)?\b/, 'module.register'], [/\beval\s*\(|\bnew\s+Function\b/, 'eval/new Function'],
  [/(?<![.\w$])(?:leapSyms|syms)\b/, 'syms/leapSyms (use ctx.sym or ctx.syms)'], [/vendor\//, 'vendor/'], [/node:fs\b|\breadFileSync\b/, 'node:fs/readFileSync'],
  // Reads that go round cpuBus, so the footprint would not see them [final fix pass N1b]. Units use readMapped(m, ...), peek(m, ...), bankDump.
  [/\.\s*bus\b/, '.bus (the bus object reads ROM outside the footprint hooks: use readMapped)'], [/\.\s*map\s*\.\s*(read|write)\b/, '.map.read (use readMapped)'],
  [/\.\s*peek\s*\(/, 'a .peek( method (use peek(m, addr))'], [/\.\s*added\s*\.\s*memory\b/, '.added.memory (use bankDump)'],
];
const WARN = [[/\bDate\s*\.\s*now\b|\bnew\s+Date\b|\bperformance\s*\.\s*now\b|\bMath\s*\.\s*random\b/, 'host clock or random number (a unit must be deterministic)']];
const stripComments = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
export function lintUnit(file) {
  if (lintCache.has(file)) return lintCache.get(file);
  const text = stripComments(readFileSync(abs(file), 'utf8')), dir = dirname(abs(file)), exempt = LINT_EXEMPT[file] ?? [];
  const problems = [], warnings = [];
  const specOk = (spec) => {
    if (ALLOWED_BARE.has(spec) || exempt.includes(spec)) return true;
    const target = spec.startsWith('file:') ? fileURLToPath(spec) : spec.startsWith('.') || spec.startsWith('/') ? resolvePath(dir, spec) : null;
    if (target === null) return false;
    return harnessModuleOk(relative(LN, target));
  };
  for (const m of text.matchAll(STATIC_IMPORT)) if (!specOk(m[2])) problems.push(`import "${m[2]}" is not allowed`);
  for (const m of text.matchAll(DYNAMIC_IMPORT)) {
    const lit = /^(['"])([^'"$]+)\1$/.exec(m[1].trim());
    if (!lit) problems.push('import() with a non-literal specifier'); else if (!specOk(lit[2])) problems.push(`import("${lit[2]}") is not allowed`);
  }
  for (const [re, name] of BANNED) if (re.test(text)) problems.push(`uses ${name}`);
  for (const [re, name] of WARN) if (re.test(text)) warnings.push(name);
  const out = { problems, warnings };
  lintCache.set(file, out);
  return out;
}

// ---- units ----
const isList = (text) => /export\s+(async\s+)?function\s+cases\b|export\s+const\s+cases\b/.test(text);

// A unit: { id, tier, file, caseId }. List modules (cases(ctx), run(ctx, id)) give one unit per case.
export async function discover() {
  const units = [];
  for (const tier of TIERS) {
    const dir = abs(`tests/${tier}`);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).filter((n) => n.endsWith('.mjs')).sort()) {
      const file = `tests/${tier}/${name}`, text = readFileSync(abs(file), 'utf8');
      if (isList(text)) {
        const { makeCtx } = await import('./ctx.mjs');
        const mod = await import(pathToFileURL(abs(file)).href);
        for (const id of await mod.cases(makeCtx(`${tier}:list`, { list: true }).ctx)) units.push({ id: `${tier}:${id}`, tier, file, caseId: id });
      } else units.push({ id: `${tier}:${name.slice(0, -4)}`, tier, file, caseId: null });
    }
  }
  return units;
}

// ---- state ----
export const loadState = (id) => (existsSync(statePath(id)) ? readJson(statePath(id)) : null);
export function saveState(id, state) {
  mkdirSync(dirname(statePath(id)), { recursive: true });
  const tmp = statePath(id) + '.tmp';
  writeFileSync(tmp, JSON.stringify(state, null, 1));
  renameSync(tmp, statePath(id));
}
export const dropState = (id) => rmSync(statePath(id), { force: true });
const imageBytes = (sha) => { const p = abs(join(testsRoot(), 'images', sha + '.bin')); return existsSync(p) ? readFileSync(p) : null; };

// ---- the skip decision (the rule of P0.3; reasons name the first difference) ----
// cur: { node, pins (content_sha), harness, unit, image(key, spec) -> {sha, length, bytes} | null, input(spec) -> sig | null }
export function currentOf(unit) {
  return {
    node: process.version,
    pins: pinsInfo()?.content ?? null,
    harness: harnessHash(),
    unit: sha256(readFileSync(abs(unit.file))),
    image(spec) {
      if (!spec.src || !existsSync(abs(spec.src))) return null;
      const bytes = readFileSync(abs(spec.src));
      return { sha: sha256(bytes), length: bytes.length, bytes };
    },
    input: inputNow,
  };
}
export class NodeChanged extends Error {}
const inputLabel = (spec) => (spec.kind === 'case' ? `${spec.set}:${spec.id}` : spec.name ?? spec.path ?? spec.set ?? spec.key ?? spec.unit ?? '');

// -> { run: true, reason } | { run: false, reason }
export function decide(state, cur) {
  if (!state || state.result !== 'PASS') return { run: true, reason: state ? 'last run failed' : 'no state' };
  if (state.node !== cur.node) throw new NodeChanged('Node changed: re-baseline (TEST_PLAN 7)');
  if (state.pins !== cur.pins) return { run: true, reason: 'pins changed' };
  if (state.harness !== cur.harness) return { run: true, reason: 'harness changed' };
  if (state.unit !== cur.unit) return { run: true, reason: 'unit file changed' };
  const now = {};
  // A derived image (ctx.derived) is covered by the whole-file input of its source: any change of that file reruns the unit below.
  const derived = (spec) => !spec.src && spec.from && state.inputs.some((s) => s.kind === 'file' && s.path === spec.from);
  for (const [key, spec] of Object.entries(state.images)) {
    if (derived(spec)) continue;
    if (!spec.src) return { run: true, reason: `image ${key} has no file source` };
    const n = cur.image(spec);
    if (n === null) return { run: true, reason: `image ${key}: file ${spec.src} missing` };
    if (n.length !== spec.length) return { run: true, reason: `image ${key} length ${spec.length} -> ${n.length}` };
    now[key] = n;
  }
  for (const spec of state.inputs) {
    if (cur.input(spec) !== spec.sig) return { run: true, reason: `input changed: ${spec.kind} ${inputLabel(spec)}` };
  }
  let bytes = 0;
  for (const [key, spec] of Object.entries(state.images)) {
    if (derived(spec)) continue;
    for (const [s, e] of state.footprint[key] ?? []) bytes += e - s;
    if (now[key].sha === spec.sha) continue;
    const old = imageBytes(spec.sha);
    if (old === null) return { run: true, reason: `image ${key}: old bytes not stored` };
    for (const [s, e] of state.footprint[key] ?? []) {
      for (let i = s; i < e; i++) {
        if (old[i] !== now[key].bytes[i]) return { run: true, reason: `${spec.role === 'banks' ? 'banks' : key}+$${i.toString(16).toUpperCase().padStart(4, '0')} changed` };
      }
    }
  }
  const nm = state.inputs.filter((s) => s.nm).length;
  const k = Object.values(state.images).filter((s) => !derived(s)).length;
  return { run: false, reason: k === 0 ? `unchanged (no machine; ${nm} files)` : `unchanged (footprint ${bytes} B in ${k} images)` };
}

// ---- running one unit in a fresh child process ----
export function runChild(unit, { timeoutMs = 20 * 60 * 1000 } = {}) {
  return new Promise((resolve) => {
    // LN_UNIT_EXEMPT: the unit's LINT_EXEMPT imports, which the child's import check also lets through.
    const child = fork(CHILD, [unit.file, unit.caseId ?? '', unit.id], { cwd: LN, silent: true, execArgv: [], env: { ...process.env, LN_UNIT_EXEMPT: JSON.stringify(LINT_EXEMPT[unit.file] ?? []) } });
    let msg = null, err = '', closed = false, ipcDone = false, how = '', fin = false;
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.stderr.on('data', (d) => { err += d; });
    child.stdout.on('data', (d) => { err += d; });
    // The result message can still be on its way when the process has exited (P0.4 builder: one spurious "exited without a result" in 1910).
    // So the unit is finished only when the process is closed AND the IPC channel has delivered its message or been closed.
    const done = () => {
      if (fin || !closed || !(msg || ipcDone)) return;
      fin = true; clearTimeout(timer);
      resolve(msg ?? { pass: false, detail: `child exited (${how}) without a result: ${err.trim().split('\n').slice(-3).join(' | ')}`, log: err, images: {}, footprint: {}, flags: [], inputs: [], lastM1: [], ms: 0 });
    };
    child.on('message', (m) => { msg = m; done(); });
    child.on('disconnect', () => { ipcDone = true; done(); });
    child.on('close', (code, signal) => { closed = true; how = signal ?? code; done(); setTimeout(() => { ipcDone = true; done(); }, 2000).unref(); });
  });
}

// Decide, run if needed, write state (parent only). -> { status: PASS|FAIL|SKIP, text, ms, log }
// One line per unit in summary.txt: line breaks become " | ", and the text is capped (the full text goes to the log).
export const oneLine = (t, max = 400) => { t = String(t).replace(/\s*\n\s*/g, ' | ').trim(); return t.length > max ? t.slice(0, max - 3) + '...' : t; };

export async function processUnit(unit, { force = false } = {}) {
  const lint = lintUnit(unit.file);
  if (lint.problems.length) {   // enforced here, before the skip decision: a unit that breaks the rules never gets (or keeps) a green result
    dropState(unit.id);
    return { status: 'FAIL', text: 'lint: ' + oneLine(lint.problems.join('; ')), ms: 0, log: 'lint: ' + lint.problems.join('\n      ') };
  }
  const state = loadState(unit.id);
  const cur = currentOf(unit);
  if (!force) {
    const d = decide(state, cur);
    if (!d.run) return { status: 'SKIP', text: d.reason, ms: 0, log: null };
  }
  const r = await runChild(unit);
  const log = (r.log ? r.log + '\n' : '') + (r.pass && r.detail ? 'PASS detail: ' + r.detail + '\n' : '') + (lint.warnings.length ? `lint warning: ${lint.warnings.join('; ')}\n` : '');
  if (!r.pass) {
    dropState(unit.id);
    const m1 = r.lastM1?.length ? '   last M1: ' + r.lastM1.map((a) => '$' + a.toString(16).toUpperCase().padStart(4, '0')).join(' ') : '';
    return { status: 'FAIL', text: oneLine(r.detail) + m1, ms: r.ms, log: log + 'FAIL detail: ' + r.detail };
  }
  saveState(unit.id, {
    unit: cur.unit, harness: cur.harness, pins: cur.pins, node: cur.node,
    images: r.images, footprint: r.footprint, flags: r.flags, inputs: r.inputs,
    result: 'PASS', date: new Date().toISOString().slice(0, 10), ms: r.ms,
  });
  const fp = Object.values(r.footprint).reduce((n, runs) => n + footprintBytes(runs), 0);
  return { status: 'PASS', text: `${(r.ms / 1000).toFixed(1)}s`, ms: r.ms, log, detail: r.detail, fp };
}

// expected_diffs.json entries that match no discovered unit (a `*` suffix is a prefix wildcard): lines for summary.txt [P0.4 request, TEST_PLAN 4].
export function unusedExpected(unitIds, file = process.env.LN_EXPECTED_FILE ?? 'expected_diffs.json') {
  if (!existsSync(abs(file))) return [];
  const entries = readJson(abs(file));
  const out = [];
  entries.forEach((e, i) => {
    const hit = typeof e.unit === 'string' && unitIds.some((id) => (e.unit.endsWith('*') ? id.startsWith(e.unit.slice(0, -1)) : id === e.unit));
    if (!hit) out.push(`WARN unused ${file}[${i}] unit=${e.unit} field=${e.field ?? '-'}`);
  });
  return out;
}

// ---- --why FILE ----
export async function why(files, unitList = null) {   // unitList: the self-test passes its own units
  const lines = [];
  const units = unitList ?? await discover();
  const harness = new Set(harnessFiles());
  for (const f of files.map(rel)) {
    const hit = [];
    let quiet = 0;
    for (const u of units) {
      const st = loadState(u.id);
      if (!st) continue;
      const reasons = [];
      if (u.file === f) reasons.push('unit file');
      if (harness.has(f)) reasons.push('harness');
      if (f === 'vendor/PINS.json') reasons.push('pins');
      for (const spec of st.inputs) {
        if (!inputPaths(spec).map(rel).includes(f)) continue;
        const what = inputLabel(spec);
        if (['case', 'caseids', 'baseline', 'expected', 'imageset'].includes(spec.kind)) {   // one record of a shared file (or a set's role map): only a change reruns
          if (inputNow(spec) !== spec.sig) reasons.push(`input ${spec.kind} ${what} changed`); else quiet++;
        } else reasons.push(`input ${spec.kind} ${what}`);
      }
      for (const [key, spec] of Object.entries(st.images)) {
        if (spec.src !== f) continue;
        if (!existsSync(abs(f))) { reasons.push(`image ${key}: file missing`); continue; }
        const now = readFileSync(abs(f)), sha = sha256(now);
        if (sha === spec.sha) continue;
        if (now.length !== spec.length) { reasons.push(`image ${key} length ${spec.length} -> ${now.length}`); continue; }
        const old = imageBytes(spec.sha);
        if (!old) { reasons.push(`image ${key}: old bytes not stored`); continue; }
        const at = (st.footprint[key] ?? []).flatMap(([s, e]) => Array.from({ length: e - s }, (_, i) => s + i)).filter((i) => old[i] !== now[i]);
        if (at.length) reasons.push(`${key}+$${at[0].toString(16).toUpperCase().padStart(4, '0')} changed${at.length > 1 ? ` (+${at.length - 1} more)` : ''}`);
        if (st.flags.includes('beyond-banks') && spec.role === 'banks') reasons.push('flag beyond-banks');
      }
      if (reasons.length) hit.push(`${u.id}: ${reasons.join('; ')}`);
    }
    lines.push(hit.length ? `${f} would rerun:` : `${f}: no unit would rerun`, ...hit.map((h) => '  ' + h));
    if (quiet) lines.push(`  (${quiet} input record(s) of this file are read by units and unchanged)`);
  }
  return lines;
}
