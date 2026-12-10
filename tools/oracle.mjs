#!/usr/bin/env node
// P0.4: the oracle. Runs every exported Leap case (corpus + manual `run` examples) on the plain machine with Leap's release ROM and
// records the T3c (compile) and T3r (run) baselines, then cross-checks the T3r records against Leap's own saved results.
//
//   node tools/oracle.mjs [--jobs N] [--baseline-dir DIR] [--rebuild --reason "text" [--schema-change NAME]]
//
// Everything is written into DIR.tmp-<pid>/ first (default DIR = out/baseline) and renamed into place ONLY when the whole run is good:
//   - a bad run (UNEXPLAINED line, determinism difference, error, missing record, failed spot check) is left in DIR.failed/ (meta.ok=false)
//     and installs nothing [P0.4 code review 2];
//   - --rebuild first diffs the new t3c.json / t3r.json / cases.json against the installed ones, writes rebuild-diff.txt, and refuses unless every
//     difference is excused by an expected_diffs.json entry or by the named --schema-change (then the rejected set is left in DIR.rejected/).
//     The old directory is kept as DIR.prev/ [review 3];
//   - for the default DIR, baseline.lock.json (project root, outside out/) holds the SHA-256 of cases.json, t3c.json and t3r.json. A deleted
//     out/baseline is not silently regenerated: the oracle then needs --rebuild, and installs only a result whose hashes equal the lock.
// Caches in out/cache/ (outside all of this). Host time goes only into meta.json.
// Exit 0 only when: every case ran, the determinism sample is identical, no UNEXPLAINED cross-check line, the spot checks pass, and the
// result was installed.
import { Worker } from 'node:worker_threads';
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import { plainMachine } from './machine.mjs';
import { IMAGE_SETS } from '../tests/lib/inputs.mjs';
import { imageKey, glyphPath, rowsText, parseSyms, symLookup, SYM_FILES, glyphProgramText, glyphProgramId, buildGlyphTable, renderRaw, excusedBy } from '../tests/lib/t3.mjs';

const LN = join(dirname(fileURLToPath(import.meta.url)), '..');
const abs = (p) => join(LN, p);
const readBytes = (p) => new Uint8Array(readFileSync(abs(p)));
const sha256 = (b) => createHash('sha256').update(b).digest('hex');

// Named schema changes: what a --rebuild may change in the records without an expected_diffs entry (code review 3). A "changed" field may take
// any new value; an "added" field may appear. Every other difference must still be excused one by one.
const SCHEMA_CHANGES = {
  'p0.4-review-1': {
    what: 'row 23 left out of pixels/attrs/attrs2 (recorded as pixels23/attrs23/attrs2_23); cases gain err/code/source (P0.4 code review 1 and 6a, 7)',
    changed: { t3r: ['pixels', 'attrs', 'attrs2'] },
    added: { t3r: ['pixels23', 'attrs23', 'attrs2_23'], case: ['err', 'code', 'source'] },
  },
};

// ---------------------------------------------------------------- arguments and guards
const argv = process.argv.slice(2);
const opt = (name, dflt) => { const k = argv.indexOf(name); return k < 0 ? dflt : argv[k + 1]; };
const jobs = Number(opt('--jobs', 4)), rebuild = argv.includes('--rebuild'), reason = opt('--reason', null), schemaChange = opt('--schema-change', null);
const baselineDir = opt('--baseline-dir', 'out/baseline').replace(/\/+$/, '');
const isDefaultDir = resolve(abs(baselineDir)) === resolve(abs('out/baseline'));
const tmpDir = `${baselineDir}.tmp-${process.pid}`, T = (f) => join(tmpDir, f), B = (f) => join(baselineDir, f);
const lockPath = abs('baseline.lock.json');
const fail = (msg, code = 2) => { console.error(msg); try { rmSync(abs(tmpDir), { recursive: true, force: true }); } catch { /* nothing to remove */ } process.exit(code); };

const limit = Number(opt('--limit', 0));   // a trial run on the first N cases (only with --baseline-dir elsewhere)
if (limit && isDefaultDir) fail('oracle: --limit needs --baseline-dir other than out/baseline');
const existing = ['cases.json', 't3c.json', 't3r.json', 'meta.json'].filter((f) => existsSync(abs(B(f))));
const lock = isDefaultDir && existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')) : null;
if (existing.length && !rebuild) fail(`oracle: ${baselineDir}/ already holds ${existing.join(', ')}. The baseline is the reference every later test compares to: it is not overwritten.\nTo rebuild it on purpose: node tools/oracle.mjs --rebuild --reason "why"`);
if (!existing.length && lock && !rebuild) fail(`oracle: ${baselineDir}/ is missing, but baseline.lock.json records a baseline from ${lock.date} (cases.json ${lock.sha256.cases.slice(0, 12)}, t3c.json ${lock.sha256.t3c.slice(0, 12)}, t3r.json ${lock.sha256.t3r.slice(0, 12)}).\nIt is not regenerated silently (was out/ deleted?). To regenerate it and check the result against the lock: node tools/oracle.mjs --rebuild --reason "why"`);
if (rebuild && !reason) fail('oracle: --rebuild needs --reason "why"');
if (schemaChange && !SCHEMA_CHANGES[schemaChange]) fail(`oracle: unknown --schema-change "${schemaChange}" (known: ${Object.keys(SCHEMA_CHANGES).join(', ')})`);
if (schemaChange && !rebuild) fail('oracle: --schema-change goes with --rebuild --reason');
if (!existsSync(abs('vendor/PINS.json'))) fail('oracle: vendor/PINS.json is missing (run tools/pin.mjs)');
const pins = JSON.parse(readFileSync(abs('vendor/PINS.json'), 'utf8'));
const T0 = Date.now();
rmSync(abs(tmpDir), { recursive: true, force: true });
mkdirSync(abs(tmpDir), { recursive: true });
mkdirSync(abs('out/cache'), { recursive: true });
const atomic = (p, text) => { const t = `${abs(p)}.${process.pid}.tmp`; writeFileSync(t, text); renameSync(t, abs(p)); };
const sha256File = (p) => sha256(readFileSync(abs(p)));

// ---------------------------------------------------------------- step 1: export (python, from Leap's own sources)
const countsPath = abs('out/cache/export-counts.json');
const ex = spawnSync('python3', ['-I', '-B', abs('tools/export_corpus.py'), abs('vendor/leap'), '--excluded', abs(T('excluded.json')), '--counts', countsPath], { encoding: 'utf8', maxBuffer: 256 << 20, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
if (ex.status !== 0) fail(`oracle: export_corpus.py failed:\n${ex.stderr}`, 1);
atomic(T('cases.json'), ex.stdout);
const cases = JSON.parse(ex.stdout).slice(0, limit || undefined), counts = JSON.parse(readFileSync(countsPath, 'utf8'));
const key = (c) => `${c.set}:${c.id}`;
if (!limit && (counts.corpus.exported !== 671 || counts.corpus.total !== 673 || counts.corpus.post_lost !== 20 || counts.manual.exported !== 282 || counts.manual.total !== 329 || counts.manual.excluded !== 47 ||
  counts.tags.rnd.length !== 1 || counts.tags.rnd[0] !== 'corpus:fn.rnd.zero')) fail(`oracle: the exported counts differ from the note: ${JSON.stringify({ ...counts, tags: Object.fromEntries(Object.entries(counts.tags).map(([k, v]) => [k, v.length])) })}`, 1);
console.error(`export: corpus ${counts.corpus.exported}/${counts.corpus.total}, manual ${counts.manual.exported}/${counts.manual.total} (excluded ${counts.manual.excluded}), post_lost ${counts.corpus.post_lost}, tags timing=${counts.tags.timing.length} rnd=${counts.tags.rnd.length}`);

// ---------------------------------------------------------------- step 2a: the glyph table (the builder is in tests/lib/t3.mjs; this assembles and caches it)
const leapImg = { home: readBytes(IMAGE_SETS.leap.home), ex: readBytes(IMAGE_SETS.leap.ex) };
const imgKey = imageKey(leapImg.home, leapImg.ex);
function glyphs() {
  const { S } = parseSyms(SYM_FILES.map((f) => readFileSync(abs(f), 'utf8'))), sym = symLookup(S);
  const text = glyphProgramText(sym('GFX_PUTCHAR')), s12 = glyphProgramId(text), binPath = `out/cache/glyph-${s12}.bin`;
  if (!existsSync(abs(binPath))) {
    const tmp = abs(`out/cache/glyph-${s12}.tmp`);
    mkdirSync(tmp, { recursive: true });
    writeFileSync(join(tmp, 'g.asm'), text + `    SAVEBIN "${join(tmp, 'g.bin')}", $F400, $-$F400\n`);
    const r = spawnSync('sjasmplus', [join(tmp, 'g.asm')], { encoding: 'utf8' });
    if (r.status !== 0) fail(`oracle: sjasmplus failed for the glyph program:\n${r.stdout}${r.stderr}`, 1);
    writeFileSync(abs(binPath), readFileSync(join(tmp, 'g.bin')));
    rmSync(tmp, { recursive: true, force: true });
  }
  let table;
  try { table = buildGlyphTable({ newMachine: () => plainMachine({ home: leapImg.home, ex: leapImg.ex }), sym, bin: readBytes(binPath) }); } catch (e) { fail(`oracle: ${e.message}`, 1); }
  atomic(glyphPath(imgKey), JSON.stringify(table));
  return { glyphProgram: s12, glyphs: Object.keys(table).length };
}
const DETERMINISM_EVERY = 20;
const glyphInfo = glyphs();
console.error(`glyph table: ${glyphInfo.glyphs} cells (program ${glyphInfo.glyphProgram}), images ${imgKey}`);

// ---------------------------------------------------------------- step 4: run all the cases, split over `jobs` workers
const results = new Array(cases.length), det = { sampled: 0, identical: 0, different: [] }, errors = [];
let caseMs = 0, done = 0;
await new Promise((resolveAll) => {
  let live = jobs;
  for (let w = 0; w < jobs; w++) {
    const indices = cases.map((_, i) => i).filter((i) => i % jobs === w);
    let settled = false;
    const settle = () => { if (!settled) { settled = true; if (--live === 0) resolveAll(); } };   // an `error` then an `exit` of one worker count once [review 8]
    if (!indices.length) { settle(); continue; }
    const worker = new Worker(new URL('./oracle-worker.mjs', import.meta.url), { workerData: { cases: indices.map((i) => cases[i]), indices, every: DETERMINISM_EVERY, home: leapImg.home.buffer.slice(0), ex: leapImg.ex.buffer.slice(0) } });
    worker.on('message', (r) => {
      caseMs += r.ms; done++;
      if (r.error) errors.push({ case: key(cases[r.i]), error: r.error }); else results[r.i] = r.rec;
      if (r.determinism === 'identical') { det.sampled++; det.identical++; } else if (r.determinism === 'DIFFERENT') { det.sampled++; det.different.push(key(cases[r.i])); }
      if (done % 100 === 0) console.error(`  ${done}/${cases.length} cases`);
    });
    worker.on('error', (e) => { errors.push({ case: `worker ${w}`, error: String((e && e.stack) || e) }); settle(); });
    worker.on('exit', settle);
  }
});

const t3c = {}, t3r = {}, endScreens = new Map();
cases.forEach((c, i) => { if (results[i]) { t3c[key(c)] = results[i].t3c; t3r[key(c)] = results[i].t3r; if (results[i].end) endScreens.set(key(c), results[i].end); } });
atomic(T('t3c.json'), JSON.stringify(t3c));
atomic(T('t3r.json'), JSON.stringify(t3r));

// ---------------------------------------------------------------- step 4b: cross-check against Leap's own saved results (T3r only; T3c has no Leap result to compare with)
const jsonl = (f) => readFileSync(abs(f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const byCase = new Map(cases.map((c) => [key(c), c]));
const cross = [], seen = new Set(), problems = [];
// The text area only: rows 0-22 (row 23 is the status bar: the version text, or LOADED after a package load from tape).
const area = (text) => { const r = String(text).split('\n').slice(0, 23); while (r.length && !r[r.length - 1]) r.pop(); return r.join('\n'); };
// The allowed causes, narrowly [review 5]: package-path only when rows 0-22 agree; timing and rnd only for screen text (or a WAIT status);
// never for ce, ve or line.
function cause(c, field, leapVal, oracleVal) {
  const text = field === 'out' || field === 'actual', wait = field === 'status' && (leapVal === 'WAIT' || oracleVal === 'WAIT');
  if (text && c.set === 'manual' && c.packages.length && area(leapVal) === area(oracleVal)) return 'package-path';
  if ((text || wait) && c.tags.includes('timing')) return 'timing';
  if ((text || wait) && c.tags.includes('rnd')) return 'rnd';
  return 'UNEXPLAINED';
}
let compared = 0;
for (const r of jsonl('vendor/leap-results/2068-Leap.jsonl')) {
  const c = byCase.get(`corpus:${r.cid}`);
  if (!c) continue;   // not exported (hw.out_baseline, hw.in_baseline)
  const rec = t3r[key(c)];
  if (!rec || !r.result) { problems.push(`${key(c)}: ${!rec ? 'no oracle record' : 'no Leap result'}`); continue; }
  compared++; seen.add(key(c));
  const got = { ce: rec.ce, ve: rec.ve, msg: rec.msg, status: rec.status, line: rec.line, out: rowsText(rec.rows) };
  for (const f of ['ce', 've', 'msg', 'status', 'line', 'out']) if (JSON.stringify(r.result[f]) !== JSON.stringify(got[f])) cross.push({ id: key(c), field: f, leap: r.result[f], oracle: got[f], cause: cause(c, f, r.result[f], got[f]) });
}
for (const r of jsonl('vendor/leap-results/results.jsonl')) {
  const c = byCase.get(`manual:${r.id}`);
  if (!c || r.kind !== 'run') continue;   // keys / session / tape examples are not exported
  const rec = t3r[key(c)];
  if (!rec) { problems.push(`${key(c)}: no oracle record`); continue; }
  compared++; seen.add(key(c));
  const got = rowsText(rec.rows, c.rows);
  if (r.actual !== got) cross.push({ id: key(c), field: 'actual', leap: r.actual, oracle: got, cause: cause(c, 'actual', r.actual, got) });
}
// Every exported case must have a Leap record to compare with: a missing one is an error, not a skip [review 6c].
for (const c of cases) if (!seen.has(key(c))) problems.push(`${key(c)}: not compared (no Leap saved result)`);
if (compared !== cases.length) problems.push(`compared ${compared} cases, expected ${cases.length}`);

// (a) manual err= expectations on ce / ve / status [review 6a]: Leap's check_result (manual_run.py:93-109).
let errChecks = 0;
for (const c of cases) {
  if (c.set !== 'manual') continue;
  const rec = t3r[key(c)];
  if (!rec) continue;
  errChecks++;
  const want = c.err ? { ce: c.err[0] === 'ce' ? c.err[1] : 0, ve: c.err[0] === 've' ? c.err[1] : 0 } : { ce: 0, ve: 0, status: 'OK' };
  for (const f of ['ce', 've', 'status']) if (f in want && rec[f] !== want[f]) cross.push({ id: key(c), field: `${f} (err=${c.err ? c.err.join(':') : 'none'})`, leap: want[f], oracle: rec[f], cause: 'UNEXPLAINED' });
}
// (b) the 32 committed screenshots (shot=): the end screen rendered with Leap's renderer must equal the PNG's image data [review 6b].
// node:zlib only; the PNG is read chunk by chunk (IDAT inflated). On a mismatch the scanlines of rows 0-22 are compared alone, to name package-path.
const pngData = (file) => {
  const b = readFileSync(abs(file)), idat = [];
  let at = 8, w = 0, h = 0;
  while (at < b.length) { const len = b.readUInt32BE(at), type = b.toString('latin1', at + 4, at + 8); if (type === 'IHDR') { w = b.readUInt32BE(at + 8); h = b.readUInt32BE(at + 12); } if (type === 'IDAT') idat.push(b.subarray(at + 8, at + 8 + len)); at += 12 + len; }
  return { w, h, raw: inflateSync(Buffer.concat(idat)) };
};
let shots = 0, shotsEqual = 0;
for (const c of cases) {
  if (c.set !== 'manual' || !c.shot) continue;
  const end = endScreens.get(key(c));
  if (!end) { problems.push(`${key(c)}: no end screen for shot=${c.shot}`); continue; }
  shots++;
  const png = pngData(`vendor/leap/docs/manual/images/${c.shot}.png`), mine = Buffer.from(renderRaw(end.scr, end.attr8x1));
  if (png.w === 512 && png.h === 384 && png.raw.equals(mine)) { shotsEqual++; continue; }
  const rows0to22 = (1 + 512 * 3) * 8 * 2 * 23;   // scanlines of character rows 0-22 (scale 2)
  const area22 = png.raw.length === mine.length && png.raw.subarray(0, rows0to22).equals(mine.subarray(0, rows0to22));
  cross.push({ id: key(c), field: `screenshot ${c.shot}.png`, leap: `${png.w}x${png.h} ${sha256(png.raw).slice(0, 12)}`, oracle: sha256(mine).slice(0, 12), cause: c.packages.length && area22 ? 'package-path' : 'UNEXPLAINED' });
}
// (c) manual code= / source= size expectations (manual_run.py:248-253; code review 7: mem.compile.1 carries both).
let sizeChecks = 0;
for (const c of cases) {
  if (c.set !== 'manual' || (c.code == null && c.source == null)) continue;
  sizeChecks++;
  const bc = t3c[key(c)], codeLen = bc.stop === 'compiled' ? bc.bytecode.length / 2 : null;
  const source = c.lines.reduce((a, l) => a + Buffer.from(l, 'latin1').length + 3, 0);
  if (c.code != null && codeLen !== c.code) cross.push({ id: key(c), field: 'code', leap: c.code, oracle: codeLen, cause: 'UNEXPLAINED' });
  if (c.source != null && source !== c.source) cross.push({ id: key(c), field: 'source', leap: c.source, oracle: source, cause: 'UNEXPLAINED' });
}
const lines = cross.map((x) => `${x.id}\t${x.field}\tleap=${JSON.stringify(x.leap)}\toracle=${JSON.stringify(x.oracle)}\tcause=${x.cause}`);
const unexplained = cross.filter((x) => x.cause === 'UNEXPLAINED');
const byCause = {};
for (const x of cross) byCause[x.cause] = (byCause[x.cause] ?? 0) + 1;
atomic(T('crosscheck.txt'), `# cross-check of T3r records against vendor/leap-results (2068-Leap.jsonl, results.jsonl); ${compared} of ${cases.length} cases compared, ${cross.length} field mismatches\n` +
  `# also: manual err= vs ce/ve/status on ${errChecks} records; ${shots} shot= PNGs, ${shotsEqual} pixel-identical; code=/source= sizes on ${sizeChecks} record(s)\n# causes: ${JSON.stringify(byCause)}\n` +
  lines.join('\n') + (lines.length ? '\n' : '') + problems.map((p) => `PROBLEM\t${p}\n`).join(''));

// ---------------------------------------------------------------- step 4c: spot checks named by the note
const spot = [];
const rowsOf = (k) => t3r[k]?.rows;
const sp = (name, ok, detail) => spot.push({ name, ok: !!ok, detail });
if (!limit) {
  const r = rowsOf('manual:kw.print.1');
  sp('manual:kw.print.1 rows', r && JSON.stringify(r.slice(0, 5)) === JSON.stringify(['AB', 'A               B', '123', '', 'xy']), JSON.stringify(r?.slice(0, 5)));
  sp('corpus:lit.float.too_big ce=64', t3r['corpus:lit.float.too_big']?.ce === 64, `ce=${t3r['corpus:lit.float.too_big']?.ce}`);
  const t = rowsText(rowsOf('corpus:input.num') ?? []).split('\n');
  sp('corpus:input.num ends with row 42', t[t.length - 1] === '42', JSON.stringify(t.slice(-2)));
}

// ---------------------------------------------------------------- step 4d: the verdict, then meta.json
const count = (o, f) => Object.values(o).reduce((a, r) => { const v = r?.[f] ?? 'none'; a[v] = (a[v] ?? 0) + 1; return a; }, {});
const prev = existsSync(abs(B('meta.json'))) ? JSON.parse(readFileSync(abs(B('meta.json')), 'utf8')) : null;
const recorded = Object.keys(t3r).length;
const bad = errors.length || det.different.length || unexplained.length || problems.length || spot.some((s) => !s.ok) || recorded !== cases.length;
const sha = { cases: sha256File(T('cases.json')), t3c: sha256File(T('t3c.json')), t3r: sha256File(T('t3r.json')) };
const meta = {
  ok: !bad, date: new Date().toISOString(), totalMs: Date.now() - T0, caseMs, jobs,
  cases: counts, casesJsonSha: sha.cases, sha256: sha,
  images: { home: sha256(leapImg.home), ex: sha256(leapImg.ex), key: imgKey }, glyphProgram: glyphInfo.glyphProgram, pinsContentSha: pins.content_sha,
  tags: counts.tags, recorded, t3rStatus: count(t3r, 'status'), t3cStop: count(t3c, 'stop'),
  determinism: { every: DETERMINISM_EVERY, sampled: det.sampled, identical: det.identical, different: det.different },
  crosscheck: { compared, mismatches: cross.length, byCause, unexplained: unexplained.length, problems, errChecks, shots, shotsEqual, sizeChecks }, spotChecks: spot,
  errors: errors.length, schemaChange: schemaChange ?? null,
  rebuilds: [...(prev?.rebuilds ?? lock?.rebuilds ?? []), ...(rebuild ? [{ date: new Date().toISOString(), reason, schemaChange: schemaChange ?? null }] : [])],
};
atomic(T('meta.json'), JSON.stringify(meta, null, 1));

console.error(`recorded ${meta.recorded}/${cases.length} cases in ${(meta.totalMs / 1000).toFixed(1)} s (${(caseMs / 1000).toFixed(1)} s of case time over ${jobs} jobs)`);
console.error(`T3r status: ${JSON.stringify(meta.t3rStatus)}; T3c stop: ${JSON.stringify(meta.t3cStop)}`);
console.error(`determinism: ${det.identical}/${det.sampled} identical${det.different.length ? '; DIFFERENT: ' + det.different.join(', ') : ''}`);
console.error(`cross-check: ${compared}/${cases.length} compared, ${cross.length} field mismatches ${JSON.stringify(byCause)}; err= checks on ${errChecks}; screenshots ${shotsEqual}/${shots} pixel-identical; code=/source= checks ${sizeChecks}`);
for (const s of spot) console.error(`spot check ${s.ok ? 'ok  ' : 'FAIL'} ${s.name}: ${s.detail}`);
for (const e of errors) console.error(`ERROR ${e.case}: ${e.error.split('\n')[0]}`);
for (const p of problems) console.error(`PROBLEM ${p}`);
if (unexplained.length) console.error(`UNEXPLAINED cross-check mismatches: ${unexplained.length} (see ${baselineDir}.failed/crosscheck.txt): a RUNBOOK 7 stop`);

const park = (suffix) => { rmSync(abs(`${baselineDir}.${suffix}`), { recursive: true, force: true }); renameSync(abs(tmpDir), abs(`${baselineDir}.${suffix}`)); return `${baselineDir}.${suffix}`; };
if (bad) {
  console.error(`oracle: the run is NOT good. Nothing was installed; the result is in ${park('failed')}/ (meta.ok=false). ${existing.length ? `${baselineDir}/ is unchanged.` : ''}`);
  process.exit(1);
}

// ---------------------------------------------------------------- rebuild: diff old against new, refuse unexcused differences [review 3]
const abbreviate = (v) => { const s = typeof v === 'string' ? v : JSON.stringify(v); return s === undefined ? 'absent' : s.length > 60 ? `${s.slice(0, 40)}...(${s.length})` : s; };
const flatten = (rec) => { const o = {}; for (const [k, v] of Object.entries(rec ?? {})) { if (k === 'rows' && Array.isArray(v)) v.forEach((r, i) => { o[`rows[${i}]`] = r; }); else o[k] = v; } return o; };
function diffSets(kind, oldMap, newMap, expectedEntries, schema) {
  const out = [];
  for (const k of [...new Set([...Object.keys(oldMap), ...Object.keys(newMap)])].sort()) {
    const o = oldMap[k], n = newMap[k];
    const fo = o === undefined ? { '(record)': 'absent' } : flatten(o), fn = n === undefined ? { '(record)': 'absent' } : flatten(n);
    for (const f of [...new Set([...Object.keys(fo), ...Object.keys(fn)])]) {
      if (JSON.stringify(fo[f]) === JSON.stringify(fn[f])) continue;
      const unit = `${kind}:${k}`;
      const e = kind === 'case' ? undefined : excusedBy(expectedEntries, unit, f, fo[f], fn[f]);
      let why = null;
      if (e) why = `expected_diffs (${e.part ?? ''} ${e.reason ?? ''})`;
      else if (schema) {
        const tier = kind === 'case' ? 'case' : 't3r';
        if (kind !== 't3c' && o !== undefined && n !== undefined && fo[f] === undefined && (schema.added[tier] ?? []).includes(f)) why = `schema-change ${schemaChange}: field added`;
        else if (kind === 't3r' && (schema.changed.t3r ?? []).includes(f)) why = `schema-change ${schemaChange}: definition changed`;
      }
      out.push({ unit, field: f, old: fo[f], new: fn[f], excused: why });
    }
  }
  return out;
}
if (existing.length) {
  const oldJson = (f) => { const p = abs(B(f)); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null; };
  const oc = oldJson('cases.json'), o3c = oldJson('t3c.json'), o3r = oldJson('t3r.json');
  if (!oc || !o3c || !o3r) { fail(`oracle: the installed ${baselineDir}/ is incomplete, so it cannot be diffed. Move it away by hand (it is not deleted here), then run --rebuild again.`, 1); }
  const expectedEntries = existsSync(abs('expected_diffs.json')) ? JSON.parse(readFileSync(abs('expected_diffs.json'), 'utf8')) : [];
  const schema = schemaChange ? SCHEMA_CHANGES[schemaChange] : null;
  const caseMap = (a) => Object.fromEntries(a.map((c) => [key(c), c]));
  const diffs = [...diffSets('case', caseMap(oc), caseMap(JSON.parse(ex.stdout)), expectedEntries, schema), ...diffSets('t3c', o3c, t3c, expectedEntries, schema), ...diffSets('t3r', o3r, t3r, expectedEntries, schema)];
  const bad2 = diffs.filter((d) => !d.excused), byField = {};
  for (const d of diffs) { const k = `${d.unit.split(':')[0]}.${d.field.replace(/\[\d+\]/, '[n]')} ${d.excused ? 'excused' : 'UNEXCUSED'}`; byField[k] = (byField[k] ?? 0) + 1; }
  writeFileSync(abs(T('rebuild-diff.txt')), `# old ${baselineDir}/ against the new records. reason: ${reason}; schema-change: ${schemaChange ?? 'none'}${schemaChange ? ` (${SCHEMA_CHANGES[schemaChange].what})` : ''}\n` +
    `# ${diffs.length} differences, ${bad2.length} unexcused. by field: ${JSON.stringify(byField)}\n` + diffs.map((d) => `${d.unit}\t${d.field}\told=${abbreviate(d.old)}\tnew=${abbreviate(d.new)}\t${d.excused ?? 'UNEXCUSED'}`).join('\n') + '\n');
  console.error(`rebuild diff: ${diffs.length} differences, ${bad2.length} unexcused ${JSON.stringify(byField)}`);
  if (bad2.length) {
    console.error(`oracle: ${bad2.length} difference(s) between the installed baseline and the new records are not excused (an expected_diffs.json entry or a named --schema-change). First: ${bad2.slice(0, 3).map((d) => `${d.unit} ${d.field}`).join('; ')}`);
    console.error(`Nothing was installed. The rejected set and rebuild-diff.txt are in ${park('rejected')}/; ${baselineDir}/ is unchanged. A difference here is a baseline mismatch: a RUNBOOK 7 stop.`);
    process.exit(1);
  }
} else if (lock && (lock.sha256.cases !== sha.cases || lock.sha256.t3c !== sha.t3c || lock.sha256.t3r !== sha.t3r)) {
  console.error(`oracle: the regenerated baseline differs from baseline.lock.json (${['cases', 't3c', 't3r'].filter((k) => lock.sha256[k] !== sha[k]).join(', ')}); nothing was installed. It is in ${park('rejected')}/ for inspection. A baseline mismatch: a RUNBOOK 7 stop.`);
  process.exit(1);
}

// ---------------------------------------------------------------- install: keep the old directory as .prev, rename the new one into place
if (existing.length) { rmSync(abs(`${baselineDir}.prev`), { recursive: true, force: true }); renameSync(abs(baselineDir), abs(`${baselineDir}.prev`)); }
renameSync(abs(tmpDir), abs(baselineDir));
if (isDefaultDir) writeFileSync(lockPath, JSON.stringify({ date: meta.date, reason: reason ?? 'first baseline', schemaChange: schemaChange ?? null, sha256: sha, rebuilds: meta.rebuilds }, null, 1) + '\n');
console.error(`oracle: installed ${baselineDir}/${existing.length ? ` (the previous one is ${baselineDir}.prev/)` : ''}`);
console.error(`SHA-256 cases.json ${sha.cases}`);
console.error(`SHA-256 t3c.json   ${sha.t3c}`);
console.error(`SHA-256 t3r.json   ${sha.t3r}`);
process.exit(0);
