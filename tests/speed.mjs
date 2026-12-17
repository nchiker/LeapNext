// P1.2: T5, the speed tier (PLAN 6.1 frame counts against Leap, 6.2 host time and remaps). Method and numbers: docs/parts/P1.2.md.
//   node tests/speed.mjs [--part Pn.m] [--column P2-P4|P5-P6|Final] [--jobs N]   measure what changed, compare LN with Leap, write summary.txt and docs/SPEED.md
//   node tests/speed.mjs --baseline [--reason "text"]           first Leap record + speed.lock.json (refuses if a lock exists)
//   node tests/speed.mjs --rebuild-baseline --reason "text" [--cause repin|upgrade|owner]   the only way to change a locked Leap record
//   node tests/speed.mjs --add-benchmark ID --reason "text"     lock the Leap record of one new benchmark only
//   node tests/speed.mjs --host [--runs 5] [--force --reason "text"]   PLAN 6.2: host ms per frame and remaps; cached by key
//   node tests/speed.mjs --gfx [--force --reason "text"]      P3.7: information programs (oracle:false) at SPEED 1 and 8: far calls, remaps; cached; no pass or fail
//   node tests/speed.mjs --force ID... --reason "text"          rerun named units regardless (ID = ln:int-for, t5:leap:boot, ...)
//   node tests/speed.mjs --make-ref P3.7 [--force --reason "text"]   P4.1: write tests/t5/ref-p37.json from out/speed/ln.json (refuses unless it is the P3.7 build and equals docs/SPEED.md's P3.7 block)
//   node tests/speed.mjs --make-ref <part> [--force --reason "text"]   at a part's close: tests/t5/ref-p<nn>.json from the last --part <part> run (of this build, within its limits and share), added to tests/t5/refs.json;
//                                                                each later part is judged against the previous part's reference with its own share, and against ref-p37.json for the 2.0 cap
//   node tests/speed.mjs --selftest                             planted faults for the compare, guard, alignment and match logic
// Exit: 0 PASS (or information), 1 OVER, 2 STOP. An agent reads only out/speed/summary.txt and docs/SPEED.md.
// Only `node:` modules are imported statically; the lib modules are imported after summary.txt is deleted and the stop handlers are set, so a
// harness module that fails to load writes a STOP summary and not a stale green one (as tests/run.mjs does).
import { writeFileSync, mkdirSync, existsSync, readFileSync, rmSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { hostname } from 'node:os';

const HERE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const summaryPath = () => join(HERE, process.env.LN_SPEED_DIR ?? 'out/speed', 'summary.txt');
let runMode = false;
const flatText = (t, max = 400) => { t = String(t).replace(/\s*\n\s*/g, ' | ').trim(); return t.length > max ? t.slice(0, max - 3) + '...' : t; };
function pinsOf() {
  const p = join(HERE, 'vendor/PINS.json');
  if (!existsSync(p)) return null;
  const j = JSON.parse(readFileSync(p, 'utf8'));
  return { hw: j.hw.commit, lp: j.lp.commit, content_sha: j.content_sha };
}
function tail(pins) {
  const rom = join(HERE, 'out/build/leapnext-0.rom');
  return [
    `PINS ${pins ? `hw-core=${pins.hw.slice(0, 7)} leap=${pins.lp.slice(0, 7)} content=${pins.content_sha.slice(0, 12)}` : 'none'} node=${process.version}`,
    `BUILD ${existsSync(rom) ? createHash('sha256').update(readFileSync(rom)).digest('hex').slice(0, 12) : 'none'}`,
  ];
}
function die(msg, code = 2) {
  console.error('speed: ' + msg);
  if (runMode) {
    let pins = null;
    try { pins = pinsOf(); } catch { /* the stop may be about the pins */ }
    try {
      mkdirSync(dirname(summaryPath()), { recursive: true });
      writeFileSync(summaryPath(), [`STOP ${flatText(msg)}`, ...tail(pins)].join('\n') + '\n');
    } catch { /* nothing more can be done */ }
  }
  process.exit(code);
}
process.on('uncaughtException', (e) => die('uncaught: ' + ((e && e.message) || e)));
process.on('unhandledRejection', (e) => die('unhandled rejection: ' + ((e && e.message) || e)));

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const opt = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined; };
const jobs = Math.max(1, Number(opt('--jobs') ?? 4));
const flagsWithValue = new Set(['--jobs', '--part', '--column', '--reason', '--runs', '--add-benchmark', '--cause', '--make-ref']);
const positional = argv.filter((a, i) => !a.startsWith('--') && !flagsWithValue.has(argv[i - 1]));

if (has('--selftest')) {
  const { selftest } = await import('./t5/selftest.mjs');
  process.exit(await selftest() ? 0 : 1);
}
runMode = true;
const C = await (async () => {
  try { rmSync(summaryPath(), { force: true }); return await import('./t5/core.mjs'); }
  catch (e) { return die('a harness module failed to load: ' + String((e && e.message) || e).split('\n')[0]); }
})();
let units, inputs;
try { units = await import('./lib/units.mjs'); inputs = await import('./lib/inputs.mjs'); }
catch (e) { die('a harness module failed to load: ' + String((e && e.message) || e).split('\n')[0]); }
const { processUnit, pinsInfo, NodeChanged, oneLine } = units;
const { LN, abs, sha256 } = inputs;

// ---- pins and Node: the same check as tests/run.mjs (a mismatch is a stop, RUNBOOK 7) ----
function checkPins({ node = true } = {}) {
  const pins = pinsInfo();
  if (!pins) C.stop('vendor/PINS.json is missing: run node tools/pin.mjs');
  if (node && pins.node !== process.version) C.stop(`Node changed: re-baseline (TEST_PLAN 7): PINS.json has ${pins.node}, running ${process.version}`);
  try { execFileSync('node', ['tools/pin.mjs', '--verify'], { cwd: LN, stdio: 'pipe' }); }
  catch (e) { C.stop('pin mismatch (stop): ' + String(e.stderr || e.stdout || e.message).trim().split('\n').pop()); }
}
const finish = (lines, code) => {
  C.writeSummary([...lines, ...tail(pinsOf())]);
  console.log(`${C.summaryFile()}: ${lines.length} lines, exit ${code}`);
  process.exit(code);
};

// ---- units ----
const BENCH = 'tests/t5/bench.mjs';
const unitOf = (side, id) => ({ id: `t5:${side}:${id}`, tier: 't5', file: BENCH, caseId: `${side}:${id}` });
function allUnits(programs, sides = ['leap', 'ln']) {
  const out = [];
  for (const side of sides) for (const id of [...programs.filter((p) => side === 'ln' || p.oracle !== false).map((p) => p.id), 'boot']) out.push(unitOf(side, id));
  return out;
}
const normId = (s) => (s.startsWith('t5:') ? s : `t5:${s}`);

// Runs units through the runner's processUnit (footprint, state, skip rule, lint). Returns { fresh: {side:{id:record}}, status: {unitId: PASS|SKIP}, forcedMissing }.
// A PASS writes the unit's record to the data directory; a SKIP whose data file is missing is rerun with force ("data file missing").
async function runUnits(list, forceIds = new Set()) {
  const fresh = { leap: {}, ln: {} }, notes = [];
  const failures = [];
  let skipped = 0, passed = 0;
  const doOne = async (u, force) => {
    let r;
    try { r = await processUnit(u, { force }); }
    catch (e) { if (e instanceof NodeChanged) C.stop(e.message); r = { status: 'FAIL', text: 'runner error: ' + oneLine(String((e && e.message) || e).split('\n')[0]), log: String((e && e.stack) || e) }; }
    if (r.log !== null && r.log !== undefined) { mkdirSync(dirname(abs(C.logFile(u.id))), { recursive: true }); writeFileSync(abs(C.logFile(u.id)), r.log + '\n'); }
    return r;
  };
  let next = 0;
  const results = new Array(list.length);
  const worker = async () => { while (next < list.length) { const i = next++; results[i] = await doOne(list[i], forceIds.has(list[i].id)); } };
  await Promise.all(Array.from({ length: jobs }, worker));
  for (let i = 0; i < list.length; i++) {
    const u = list[i], [, side, id] = u.id.split(':');
    let r = results[i];
    if (r.status === 'SKIP' && !C.loadData(side, id)) { notes.push(`${u.id}: data file missing, rerun with force`); r = await doOne(u, true); }
    if (r.status === 'FAIL') { failures.push(`${u.id}: ${r.text}`); continue; }
    if (r.status === 'PASS') {
      const rec = C.parseDetail(r.detail);
      if (!rec) { failures.push(`${u.id}: the unit gave no record: ${oneLine(r.detail)}`); continue; }
      C.saveData(rec); fresh[side][id] = rec; passed++;
    } else skipped++;
  }
  console.log(`units: ${passed} ran, ${skipped} skipped${notes.length ? '; ' + notes.join('; ') : ''}`);
  if (failures.length) C.stop(`${failures.length} unit(s) failed: ${failures.slice(0, 3).join(' || ')}`);
  return fresh;
}
const records = (side, programs) => {   // all records of a side (fresh or stored): { id: record }
  const out = {};
  for (const id of [...programs.filter((p) => side === 'ln' || p.oracle !== false).map((p) => p.id), 'boot']) { out[id] = C.loadData(side, id); if (!out[id]) C.stop(`no data for ${side}:${id}`); }
  return out;
};
const today = () => new Date().toISOString().slice(0, 10);

// ---- --part / --column (the speed check) ----
async function cmdPart() {
  checkPins();
  const programs = C.readPrograms(), budgets = C.readBudgets();
  const part = opt('--part') ?? '-', column = opt('--column') ?? budgets.parts[part] ?? budgets.infoParts[part];
  if (!column) C.stop(`part ${part} has no column in budgets.json: give --column`);
  const info = !(part in budgets.parts);   // P1.2 and ad hoc runs report information only
  const { leap } = C.loadLocked(programs);
  const force = new Set(has('--force') ? positional.map(normId) : []);
  if (has('--force') && !opt('--reason')) C.stop('--force needs --reason "text"');
  const fresh = await runUnits(allUnits(programs), force);
  C.checkFreshLeap(leap, fresh.leap);
  const ln = records('ln', programs);
  C.writeJson(C.lnFile(), { ticksPerFrame: C.TICKS_PER_FRAME, build: romId(), part, column, records: ln });
  const res = C.compare({ leap: leap.records, ln, programs, budgets, column, info, ref: C.readRef() });
  const lines = [...(has('--force') ? [`FORCED reason: ${flatText(opt('--reason'))}`] : []), ...res.lines];
  if (!info) lines.push(...hostLines(budgets), ...(programs.some((p) => p.oracle === false) ? C.gfxLines(gfxRecord(programs)) : []));
  const SHARE = C.PART_SHARE;
  const vref = C.judgedByRef(part) ? vsPrevious(res, part) : null;
  if (vref) lines.push(...vref.lines);
  if (vref && !vref.judged) lines.push(`WARNING: ${part} has no share set: the vs${vref.name} rows are information only.`);
  if (info && !vref && SHARE[part] !== undefined) lines.push(`WARNING: ${part} is an information part: the exit code does NOT report a share overrun. Read "delta vs P3.7" (points of Leap) against the share ${SHARE[part]} of this part and the cumulative ${Object.entries(SHARE).filter(([k]) => k <= part).reduce((a, [, v]) => a + v, 0).toFixed(1)} up to it; over = the part stops (PLAN 6.1).`);
  lines.push(vref ? C.checkLine44(res.check(part), vref) : res.check(part));
  let doc = C.readDoc();
  doc = C.setBlock(doc, 'leap', C.leapBlock(leap, programs));
  doc = C.setPart(doc, part, C.partBlock(part, column, res, info));
  C.writeDoc(doc);
  const hostBad = lines.some((l) => l.startsWith('HOST OVER') || l.startsWith('HOST STALE'));
  finish(lines, C.exitPart(vref, res.ok, info, hostBad));
}

const romId = () => createHash('sha256').update(readFileSync(abs('out/build/leapnext-0.rom'))).digest('hex').slice(0, 12);
// ---- the per-part references (owner 2026-12-13; the chain and the judging rule are in tests/t5/core.mjs) ----
const refDir = () => process.env.LN_SPEED_REFDIR ?? 'tests/t5';
const chainFile = () => `${refDir()}/refs.json`;
const readChain = () => (existsSync(abs(chainFile())) ? C.readJson(chainFile()) : C.stop(`${chainFile()} is missing: it lists the per-part references in close order`));
const partRefFile = (part) => `${refDir()}/ref-p${part.slice(1).replace('.', '')}.json`;
function vsPrevious(res, part) {
  const prev = C.prevRefPart(readChain(), part);
  if (!prev) C.stop(`no reference before ${part} in ${chainFile()}: it cannot be judged`);
  const file = prev === 'P3.7' ? C.refFile() : partRefFile(prev);
  if (!existsSync(abs(file))) C.stop(`${file} is missing (node tests/speed.mjs --make-ref ${prev}): ${part} cannot be judged`);
  if (!C.readRef()) C.stop(`${C.refFile()} is missing: the 2.0 cap of ${part} cannot be checked`);
  const v = C.vsRef44(res, C.readJson(file).records, C.PART_SHARE[part], prev, !C.sharesReported(part));
  if (v.compared === 0) C.stop(`${file} has no row of this run: ${part} cannot be judged`);
  return v;
}
async function makePartRef(part) {
  checkPins();
  const file = partRefFile(part), chain = readChain();
  if (existsSync(abs(file)) && !has('--force')) C.stop(`${file} exists: it is made once (--force --reason "text" to remake it)`);
  if (has('--force') && !opt('--reason')) C.stop('--force needs --reason "text"');
  const build = romId(), programs = C.readPrograms(), budgets = C.readBudgets();
  if (!existsSync(abs(C.lnFile()))) C.stop(`${C.lnFile()} is missing: run node tests/speed.mjs --part ${part} first`);
  const data = C.readJson(C.lnFile()), ln = data.records;
  if (data.build !== build) C.stop(`${C.lnFile()} is of build ${data.build}, not ${build}: run node tests/speed.mjs --part ${part} first`);
  if (data.part !== part) C.stop(`${C.lnFile()} is of the run for ${data.part ?? 'no part'}, not ${part}: run node tests/speed.mjs --part ${part} first`);
  const res = C.compare({ leap: C.loadLocked(programs).leap.records, ln, programs, budgets, column: data.column, info: true, ref: C.readRef() });
  if (!res.ok) C.stop(`build ${build} is over its limits (${res.passed}/${res.total}): no reference is made from it`);
  if (C.judgedByRef(part) && vsPrevious(res, part).over) C.stop(`build ${build} is over the share or the cap of ${part}: no reference is made from it`);
  const records = {};
  for (const p of programs) { const r = ln[p.id]; if (!r) C.stop(`${C.lnFile()} has no record for ${p.id}`); records[p.id] = { compile: r.compile, run: r.run, instr: r.instr, framesSysvar: r.framesSysvar, screenSha: r.screenSha, ...(p.oracle === false ? { oracle: false } : {}) }; }
  C.writeJson(file, { part, build, date: today(), ticksPerFrame: C.TICKS_PER_FRAME, note: `The ticks of the ${part} ROM (build ${build}), made by node tests/speed.mjs --make-ref ${part} after a --part ${part} run within limits. The next part is judged against them (tests/t5/refs.json). Data, never rewritten without --force --reason.`, records });
  if (!chain.includes(part)) C.writeJson(chainFile(), [...chain, part]);
  finish([`MAKE-REF ${part} ${Object.keys(records).length} records from build ${build}`], 0);
}

// ---- --make-ref P3.7 (P4.1): the reference ticks of the P3.7 ROM, made once, before any ROM byte changes ----
const P37_BUILD = '96e2d4985e6c', P37_EXROM = '7de72fe97a95', P37_BANKS = '0:3785755e 1:7bd66327 2:ffe6beb4 3:66251fe4 4:55b1002c 5:4ea948a6 6:2f6a009f';
async function cmdMakeRef() {
  const part = opt('--make-ref');
  if (!/^P\d+\.\d+[a-z]?$/.test(part ?? '')) C.stop('--make-ref takes a part name (Pn.m)');
  if (part !== 'P3.7') return makePartRef(part);
  checkPins();
  const file = C.refFile();
  if (existsSync(abs(file)) && !has('--force')) C.stop(`${file} exists: it is made once (--force --reason "text" to remake it)`);
  if (has('--force') && !opt('--reason')) C.stop('--force needs --reason "text"');
  const build = createHash('sha256').update(readFileSync(abs('out/build/leapnext-0.rom'))).digest('hex').slice(0, 12);
  // [review L-4] not HOME alone: the EXROM image and every bank CRC must be the P3.7 build's too (P3.7 ids from docs/STATUS.md; the bank CRCs of banks 0-3 and 6 and the EXROM id are the values of out/build/build.json at P4.1, a build proven equal to P3.7's by +0 ticks on all 13 rows)
  const exrom = createHash('sha256').update(readFileSync(abs('out/build/leapnext-1.rom'))).digest('hex').slice(0, 12);
  const bankCrcs = JSON.parse(readFileSync(abs('out/build/build.json'), 'utf8')).banks.map((b) => `${b.index}:${b.crc32 ?? b.crc}`).join(' ');
  if (exrom !== P37_EXROM || bankCrcs !== P37_BANKS) C.stop(`the EXROM image is ${exrom} / bank CRCs ${bankCrcs}, not P3.7's ${P37_EXROM} / ${P37_BANKS}: the P3.7 reference can only be made from the P3.7 ROM`);
  if (build !== P37_BUILD) C.stop(`the build is ${build}, not P3.7's ${P37_BUILD}: the P3.7 reference can only be made from the P3.7 ROM`);
  const programs = C.readPrograms();
  if (!existsSync(abs(C.lnFile()))) C.stop(`${C.lnFile()} is missing: run node tests/speed.mjs --part P3.7 first`);
  const ln = C.readJson(C.lnFile()).records;
  // every benchmark record must equal the P3.7 block of docs/SPEED.md to two decimals (frames)
  const doc = C.readDoc(), m = /<!-- T5:part:P3.7:begin -->\n([\s\S]*?)\n<!-- T5:part:P3.7:end -->/.exec(doc);
  if (!m) C.stop('docs/SPEED.md has no P3.7 block');
  const speedRows = new Map();
  for (const line of m[1].split('\n')) { const c = line.split('|').map((x) => x.trim()); const mm = /^`([^`]+)\.(run|compile)`$/.exec(c[3] ?? ''); if (mm) speedRows.set(mm[1] + '.' + mm[2], Number(c[6])); }
  const frames2 = (t) => (t / C.TICKS_PER_FRAME).toFixed(2);
  const bad = [];
  for (const p of programs.filter((q) => q.oracle !== false)) {
    const phase = p.class === 'compile' ? 'compile' : 'run', want = speedRows.get(`${p.id}.${phase}`), got = frames2(ln[p.id]?.[phase]);
    if (want === undefined || Number(got) !== want) bad.push(`${p.id}.${phase}: ln.json ${got} frames, SPEED.md P3.7 block ${want}`);
  }
  if (bad.length) C.stop(`out/speed/ln.json is not the P3.7 run: ${bad.slice(0, 3).join('; ')}`);
  const records = {};
  for (const p of programs) { const r = ln[p.id]; if (!r) C.stop(`out/speed/ln.json has no record for ${p.id}`); records[p.id] = { compile: r.compile, run: r.run, instr: r.instr, framesSysvar: r.framesSysvar, screenSha: r.screenSha }; }
  C.writeJson(file, { part: 'P3.7', build: P37_BUILD, date: today(), ticksPerFrame: C.TICKS_PER_FRAME, note: 'The ticks of the P3.7 ROM (build 96e2d4985e6c), made by node tests/speed.mjs --make-ref P3.7 from out/speed/ln.json, which equalled the P3.7 block of docs/SPEED.md to two decimals. Data, never rewritten without --force --reason.', records });
  finish([`MAKE-REF P3.7 ${Object.keys(records).length} records from build ${P37_BUILD}`], 0);
}

// ---- --baseline / --rebuild-baseline / --add-benchmark ----
async function cmdBaseline() {
  checkPins();
  const programs = C.readPrograms();
  if (existsSync(abs(C.lockFile()))) C.stop(`${C.lockFile()} exists: the Leap baseline is made once (use --rebuild-baseline or --add-benchmark)`);
  await runUnits(allUnits(programs, ['leap']));
  const recs = records('leap', programs);
  C.writeLeap(recs);
  C.writeJson(C.lockFile(), C.makeLock({ records: recs, programs, reason: opt('--reason') ?? 'first Leap baseline (P1.2)', date: today() }));
  let doc = C.readDoc();
  doc = C.setBlock(doc, 'leap', C.leapBlock(JSON.parse(readFileSync(abs(C.leapFile()), 'utf8')), programs));
  C.writeDoc(doc);
  finish(['BASELINE leap ' + Object.keys(recs).sort().map((id) => id + (recs[id].run !== undefined ? `=${recs[id].compile}/${recs[id].run}` : `=${recs[id].ticks}`)).join(' '), `LOCK ${C.lockFile()} ${Object.keys(recs).length} records`], 0);
}
async function cmdRebuild() {
  checkPins();
  const reason = opt('--reason');
  if (!reason) C.stop('--rebuild-baseline needs --reason "text"');
  const programs = C.readPrograms();
  if (!existsSync(abs(C.lockFile()))) C.stop('no lock to rebuild');
  const lock = C.readJson(C.lockFile()), old = existsSync(abs(C.leapFile())) ? C.readJson(C.leapFile()) : { records: {} };
  await runUnits(allUnits(programs, ['leap']), new Set(allUnits(programs, ['leap']).map((u) => u.id)));
  const recs = records('leap', programs);
  const diffs = [];
  for (const id of Object.keys(recs)) for (const k of C.recordFields(id)) if (old.records[id]?.[k] !== recs[id][k]) diffs.push(`${id}.${k}: ${old.records[id]?.[k] ?? 'none'} -> ${recs[id][k]}`);
  const cause = opt('--cause');
  console.log(diffs.length ? diffs.join('\n') : 'no record differs');
  if (diffs.length && !['repin', 'upgrade', 'owner'].includes(cause)) C.stop(`${diffs.length} Leap record field(s) differ and --cause repin|upgrade|owner is not given (TEST_PLAN 7): ${diffs.slice(0, 3).join('; ')}`);
  C.writeLeap(recs);
  C.writeJson(C.lockFile(), C.makeLock({ records: recs, programs, reason, date: today(), history: [...(lock.history ?? []), { date: today(), reason, cause: cause ?? null, changed: diffs.length }] }));
  finish([`REBUILD leap ${diffs.length} field(s) changed (${cause ?? 'none'}): ${flatText(reason)}`], 0);
}
async function cmdAdd() {
  checkPins();
  const id = opt('--add-benchmark'), reason = opt('--reason');
  if (!reason) C.stop('--add-benchmark needs --reason "text"');
  const programs = C.readPrograms(), p = programs.find((q) => q.id === id);
  if (!p) C.stop(`no program file for ${id}`);
  if (p.oracle === false) C.stop(`${id} has "oracle": false: its own baseline is not built in P1.2`);
  if (!existsSync(abs(C.lockFile())) || !existsSync(abs(C.leapFile()))) C.stop('no lock: run --baseline first');
  const lock = C.readJson(C.lockFile()), leap = C.readJson(C.leapFile());
  if (lock.benchmarks[id]) C.stop(`${id} is already locked`);
  const others = programs.filter((q) => q.id !== id);
  C.loadLocked(others);   // the existing entries still hold (guard rules 1-3 over the programs that are already locked)
  await runUnits([unitOf('leap', id)]);
  const rec = C.loadData('leap', id);
  const records2 = { ...leap.records, [id]: rec };
  const before = JSON.stringify(Object.keys(lock.benchmarks).sort().map((k) => [k, lock.benchmarks[k]]));
  C.writeLeap(records2);
  const nl = { ...lock, benchmarks: { ...lock.benchmarks, [id]: { program_sha: p.sha, record_sha: C.recordSha(rec) } }, history: [...(lock.history ?? []), { date: today(), reason, added: id }] };
  if (JSON.stringify(Object.keys(lock.benchmarks).sort().map((k) => [k, nl.benchmarks[k]])) !== before) C.stop('internal: an existing lock entry changed');
  C.writeJson(C.lockFile(), nl);
  finish([`ADDED ${id} (only its record and lock entry): ${flatText(reason)}`], 0);
}

// ---- --host (PLAN 6.2): in-process, bare machines, a clock; not a unit ----
const hostFileOf = () => C.speedDir() + '/host-' + hostname().replace(/[^A-Za-z0-9._-]/g, '_') + '.json';
function hostKey(programs, runs) {
  const f = (p) => (existsSync(abs(p)) ? sha256(readFileSync(abs(p))) : 'none');
  return sha256(JSON.stringify({
    leap: C.leapImages(), build: ['out/build/leapnext-0.rom', 'out/build/leapnext-1.rom', 'out/build/leapnext-banks.bin'].map(f),
    programs: programs.map((p) => [p.id, p.sha]), bench: f(BENCH), speed: f('tests/speed.mjs'), core: f('tests/t5/core.mjs'), node: process.version, runs,
  }));
}
function hostRecords() {
  const dir = abs(C.speedDir());
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((n) => /^host-.*\.json$/.test(n)).sort().map((n) => JSON.parse(readFileSync(join(dir, n), 'utf8')));
}
// HOST lines for a speed-check part: from the cached record of this computer; stale or absent is a stop at a real check.
function hostLines(budgets) {
  const h = (() => { try { return JSON.parse(readFileSync(abs(hostFileOf()), 'utf8')); } catch { return null; } })();
  if (!h) return ['HOST STALE no host record for this computer: run node tests/speed.mjs --host'];
  const programs = C.readPrograms();
  if (h.key !== hostKey(programs, h.runs)) return ['HOST STALE the host record is older than the images or programs: run node tests/speed.mjs --host'];
  const out = [`HOST ${h.totalRatio > 1 + budgets.host.totalOverPct / 100 ? 'OVER' : 'PASS'} total LN/Leap=${h.totalRatio.toFixed(3)} limit=${(1 + budgets.host.totalOverPct / 100).toFixed(3)} (${h.host}, ${h.runs} runs)`];
  for (const b of h.benchmarks) if (b.lnMs / b.leapMs > 1 + budgets.host.watchPct / 100) out.push(`HOST WATCH ${b.id} LN/Leap=${(b.lnMs / b.leapMs).toFixed(3)}`);
  out.push(`HOST ${h.remapsPerFrameLn > budgets.host.remapsPerFrame ? 'OVER' : 'PASS'} remaps per frame LN=${h.remapsPerFrameLn.toFixed(2)} limit=${budgets.host.remapsPerFrame}`);
  out.push(`HOST ${h.farCallsPerFrameLn > budgets.host.farCallsPerFrame ? 'OVER' : 'PASS'} far calls with a bank switch: ${h.farCallsPerFrameLn === undefined ? 'n/a (old record)' : h.farCallsPerFrameLn.toFixed(2)} per frame LN (LeapNext's own frames) limit=${budgets.host.farCallsPerFrame}` + (h.farCallsPerFrameLnMax === undefined ? '' : `; busiest ${h.farCallsPerFrameLnMaxId} ${h.farCallsPerFrameLnMax.toFixed(2)}`));
  return out;
}
// P2.2 control: with nothing converted the real far-call count is 0, which a mis-wired watch would also print. So a stub far call (bank 0) and a stub near
// call (bank H, already shown) run first on a fresh LeapNext machine (mk): the counter must read 1 and 0, the remap counter 2 and 0. P3.7: shared with --gfx (SPEED 8 too).
function farControl(M, S3, S4, mk, bank, target) {
  const m = mk(), st = m.cpu.state, STUB = 0xF600;
  let far = 0, remaps = 0;
  const orig = m.bus.remap;
  m.bus.remap = function remapCounted(...a) { remaps++; return orig.apply(this, a); };
  m.bus.watchFetches([S3.get('FARCALL_FAR')], () => { far++; });
  if (M.runUntil(m, [S3.get('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') C.stop('host control: the LeapNext machine did not reach IO_READ_KEY');
  M.poke(m, STUB, [0xCD, S3.get('FARCALL') & 255, S3.get('FARCALL') >> 8, bank, target & 255, target >> 8, 0x18, 0xFE]);
  Object.assign(st, { iff1: 0, iff2: 0, halted: 0, prefix: 0, sp: 0xFF00, pc: STUB });
  far = 0; remaps = 0;
  for (let n = 0; st.pc !== STUB + 6; n++) { if (n > 100000) C.stop('host control: the stub did not return'); m.stepInstruction(); }
  return { far, remaps };
}
async function cmdHost() {
  checkPins({ node: false });
  const programs = C.readPrograms(), budgets = C.readBudgets();
  const runs = Math.max(1, Number(opt('--runs') ?? 5));
  const key = hostKey(programs, runs), file = hostFileOf();
  const force = has('--force');
  if (force && !opt('--reason')) C.stop('--force needs --reason "text"');
  const old = existsSync(abs(file)) ? JSON.parse(readFileSync(abs(file), 'utf8')) : null;
  if (old && old.key === key && !force) {
    console.log(`host: SKIP (same key, ${file})`);
  } else {
    const M = await import('../tools/machine.mjs'), B = await import('./t5/bench.mjs');
    const rd = (p) => new Uint8Array(readFileSync(abs(p)));
    const S1 = M.syms(abs('vendor/leap/build/exrom.sym')), S2 = M.syms(abs('out/build/home.sym')), S3 = M.syms(abs('out/build/home.sym')), S4 = M.syms(abs('out/build/banks/0/bank.sym'));
    const leapImgs = { home: M.ROMS.leap.home, ex: M.ROMS.leap.ex };
    const build = { home: rd('out/build/leapnext-0.rom'), ex: rd('out/build/leapnext-1.rom'), banks: rd('out/build/leapnext-banks.bin') };
    const kinds = {
      leap: { mk: () => M.plainMachine(leapImgs), S: (n) => S1.get(n) },
      ln: { mk: () => M.fullMachine(build), S: (n) => S2.get(n) },
      leapFull: { mk: () => M.fullMachine({ ...leapImgs, banks: M.ROMS.commands }), S: (n) => S1.get(n) },
    };
    const once = (kind, prog) => {   // one bare run: { compile, run, ms (run phase), remaps (run phase) }
      const k = kinds[kind], m = k.mk();
      let remaps = 0, all = 0, t = 0, ms = 0, count = false, far = 0;
      const orig = m.bus.remap;
      m.bus.remap = function remapCounted(...a) { all++; if (count) remaps++; return orig.apply(this, a); };
      // P2.2: far calls with a bank switch = instruction fetches at FARCALL_FAR (home.sym), counted in the run phase on the LeapNext machine only
      if (kind === 'ln') m.bus.watchFetches([S3.get('FARCALL_FAR')], () => { if (count) far++; });
      const r = B.measure(m, k.S, prog, { mark: (name) => { if (name === 'compiled') { t = performance.now(); count = true; remaps = 0; far = 0; } else if (name === 'end') { ms = performance.now() - t; count = false; } } });
      // Leap without the shim on the full machine is an information column only: a program that does not finish there (the two PROC
      // benchmarks stop at a message, cause not traced) is recorded as n/a. LN and Leap on the plain machine must finish.
      if (!r.ok) { if (kind === 'leapFull') return { failed: r.why }; C.stop(`host: ${kind}:${prog.id}: ${r.why}`); }
      if (!B.findExact(r.rows, prog.expect)) { if (kind === 'leapFull') return { failed: 'wrong answer' }; C.stop(`host: ${kind}:${prog.id}: the answer ${prog.expect} is not on the screen`); }
      return { compile: r.compile, run: r.run, ms, remaps, remapsAll: all, farCalls: far };
    };
    // P2.2 control (now farControl, shared with --gfx): a stub far call and a stub near call must read 1 far / 2 remaps and 0 / 0.
    const cFar = farControl(M, S3, S4, kinds.ln.mk, 0, S4.get('E_RET')), cNear = farControl(M, S3, S4, kinds.ln.mk, 0xFF, S3.get('HOME_RET'));
    C.checkControl(cFar, cNear, 'host control');
    console.log(`host control: stub far call = ${cFar.far} far call, ${cFar.remaps} remaps; stub near call = ${cNear.far}, ${cNear.remaps}`);
    const warm = programs.find((p) => p.id === 'proc-call') ?? programs[0];
    for (const k of Object.keys(kinds)) once(k, warm);   // warm-up (JIT) before anything is timed
    const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
    const benchmarks = [];
    let bootRemaps = { leap: 0, ln: 0 };
    for (const p of programs.filter((q) => q.oracle !== false)) {
      const got = { leap: [], ln: [], leapFull: [] };
      for (let i = 0; i < runs; i++) for (const k of Object.keys(kinds)) got[k].push(once(k, p));   // interleaved
      if (!bootRemaps.leap) bootRemaps = { leap: got.leap[0].remapsAll, ln: got.ln[0].remapsAll };
      const dL = C.loadData('leap', p.id), dN = C.loadData('ln', p.id);
      if (!dL || !dN) C.stop(`host: no unit record for ${p.id}: run the part first`);
      for (const k of ['leap', 'ln', 'leapFull']) {
        const d = k === 'ln' ? dN : dL;
        for (const g of got[k]) {
          if (g.failed) continue;
          if (g.compile !== d.compile || g.run !== d.run) {
            if (k === 'leapFull') p.leapFullTicksEqual = false; else C.stop(`host: ${k}:${p.id} ticks ${g.compile}/${g.run} differ from the unit record ${d.compile}/${d.run} (hooks must not change timing)`);
          }
        }
      }
      const leapFullFailed = got.leapFull.find((g) => g.failed)?.failed ?? null;
      const perFrame = (k) => got[k].map((g) => g.ms / (g.run / C.TICKS_PER_FRAME));
      const f = (k) => (k === 'leapFull' && leapFullFailed ? { med: null, slow: null } : { med: median(perFrame(k)), slow: Math.max(...perFrame(k)) });
      const run0 = got.leap[0].run / C.TICKS_PER_FRAME, runLn = got.ln[0].run / C.TICKS_PER_FRAME;   // P3.1: LeapNext's own frames (print-scroll runs 112 frames on LeapNext, 507 on Leap)
      benchmarks.push({
        id: p.id, run: got.leap[0].run, leapMs: f('leap').med, leapSlow: f('leap').slow, lnMs: f('ln').med, lnSlow: f('ln').slow, leapFullMs: f('leapFull').med, leapFullFailed,
        leapFullTicksEqual: p.leapFullTicksEqual !== false, remapsLeap: median(got.leap.map((g) => g.remaps)), remapsLn: median(got.ln.map((g) => g.remaps)), remapsPerFrameLn: median(got.ln.map((g) => g.remaps)) / runLn,
        remapsPerFrameLeap: median(got.leap.map((g) => g.remaps)) / run0,
        farCallsLn: median(got.ln.map((g) => g.farCalls)), farCallsPerFrameLn: median(got.ln.map((g) => g.farCalls)) / runLn, lnFrames: runLn,
      });
      console.log(`host ${p.id}: Leap ${f('leap').med.toFixed(3)} LN ${f('ln').med.toFixed(3)} Leap-full ${f('leapFull').med === null ? 'n/a (' + leapFullFailed + ')' : f('leapFull').med.toFixed(3)} ms/frame`);
    }
    const sum = (k) => benchmarks.reduce((s, b) => s + b[k], 0), mean = (k) => sum(k) / benchmarks.length;
    const rec = {
      host: hostname(), node: process.version, runs, key, pi400: false, benchmarks,
      remapsBootAndRun: { leap: bootRemaps.leap, ln: bootRemaps.ln, note: 'all remaps from reset to the end of the first benchmark (boot included): proves the counter counts; the run-phase figures are in benchmarks' },
      totalRatio: sum('lnMs') / sum('leapMs'),
      totalFullRatio: benchmarks.filter((b) => b.leapFullMs !== null).reduce((s, b) => s + b.leapFullMs, 0) / benchmarks.filter((b) => b.leapFullMs !== null).reduce((s, b) => s + b.leapMs, 0),
      leapFullNa: benchmarks.filter((b) => b.leapFullMs === null).map((b) => b.id),
      remapsPerFrameLn: mean('remapsPerFrameLn'), farCallsPerFrameLn: mean('farCallsPerFrameLn'), farCallsPerFrameLnMax: Math.max(...benchmarks.map((b) => b.farCallsPerFrameLn)), farCallsPerFrameLnMaxId: benchmarks.reduce((a, b) => (b.farCallsPerFrameLn > a.farCallsPerFrameLn ? b : a)).id, remapsPerFrameLeap: mean('remapsPerFrameLeap'),
      note: 'ms are host wall-clock for this computer on this day; ticks equal the unit records (checked). Not tried on a Pi 400.',
    };
    C.writeJson(file, rec);
  }
  let doc = C.readDoc();
  doc = C.setBlock(doc, 'host', C.hostBlock(hostRecords()));
  C.writeDoc(doc);
  const h = JSON.parse(readFileSync(abs(file), 'utf8'));
  finish([...(force ? [`FORCED reason: ${flatText(opt('--reason'))}`] : []), ...hostLines(budgets).map((l) => l.replace(/^HOST /, 'HOST (recorded only in P1.2) ')),
    `HOST total LN/Leap=${h.totalRatio.toFixed(3)} Leap-on-full-machine/Leap=${h.totalFullRatio.toFixed(3)} (information) remaps/frame LN=${h.remapsPerFrameLn.toFixed(2)} Leap=${h.remapsPerFrameLeap.toFixed(2)}`,
    'HOST Pi 400: not tried on a Pi 400'], 0);
}

// ---- --gfx (P3.7): the information programs at SPEED 1 and SPEED 8, far calls and remaps in the run phase; in-process, cached by key; never a pass or fail ----
const gfxFileOf = () => C.speedDir() + '/gfx.json';
function gfxKey(programs) {
  const f = (p) => (existsSync(abs(p)) ? sha256(readFileSync(abs(p))) : 'none');
  return sha256(JSON.stringify({ build: ['out/build/leapnext-0.rom', 'out/build/leapnext-1.rom', 'out/build/leapnext-banks.bin'].map(f), programs: programs.filter((p) => p.oracle === false).map((p) => [p.id, p.sha]), bench: f(BENCH), speed: f('tests/speed.mjs'), core: f('tests/t5/core.mjs'), node: process.version }));
}
function gfxRecord(programs) {   // the cached record if it is for this build and these programs, else null
  try { const g = JSON.parse(readFileSync(abs(gfxFileOf()), 'utf8')); return g.key === gfxKey(programs) ? g : null; } catch { return null; }
}
async function cmdGfx() {
  checkPins({ node: false });
  const programs = C.readPrograms().filter((p) => p.oracle === false);
  if (!programs.length) C.stop('no information programs (oracle:false) in tests/t5/programs');
  const key = gfxKey(C.readPrograms());
  const old = gfxRecord(C.readPrograms());
  if (old && !has('--force')) console.log(`gfx: SKIP (same key, ${gfxFileOf()})`);
  else {
    if (has('--force') && !opt('--reason')) C.stop('--force needs --reason "text"');
    const M = await import('../tools/machine.mjs'), B = await import('./t5/bench.mjs');
    const rd = (p) => new Uint8Array(readFileSync(abs(p)));
    const S2 = M.syms(abs('out/build/home.sym')), S3 = M.syms(abs('out/build/home.sym')), S4 = M.syms(abs('out/build/banks/0/bank.sym'));
    const build = { home: rd('out/build/leapnext-0.rom'), ex: rd('out/build/leapnext-1.rom'), banks: rd('out/build/leapnext-banks.bin') };
    const mk = (speed) => () => M.fullMachine({ ...build, speed });
    const control = {};
    for (const speed of [1, 8]) { C.checkControl(farControl(M, S3, S4, mk(speed), 0, S4.get('E_RET')), farControl(M, S3, S4, mk(speed), 0xFF, S3.get('HOME_RET')), `gfx control (SPEED ${speed})`); control['s' + speed] = true; }
    console.log('gfx control: stub far call = 1 far call, 2 remaps; stub near call = 0, 0 (SPEED 1 and SPEED 8)');
    const once = (speed, prog) => {
      const m = mk(speed)();
      let remaps = 0, far = 0, count = false;
      const orig = m.bus.remap;
      m.bus.remap = function remapCounted(...a) { if (count) remaps++; return orig.apply(this, a); };
      m.bus.watchFetches([S3.get('FARCALL_FAR')], () => { if (count) far++; });
      const r = B.measure(m, (n) => S2.get(n), prog, { mark: (name) => { if (name === 'compiled') { count = true; far = 0; remaps = 0; } else if (name === 'end') count = false; } });
      if (!r.ok) C.stop(`gfx ${prog.id} at SPEED ${speed}: ${r.why}`);
      if (!B.findExact(r.rows, prog.expect)) C.stop(`gfx ${prog.id} at SPEED ${speed}: the answer ${prog.expect} is not on the screen`);
      return { compile: r.compile, run: r.run, framesSysvar: r.framesSysvar, far, remaps };
    };
    const progs = {};
    for (const p of programs) {
      const rec = { s1: once(1, p), s8: once(8, p), s8again: once(8, p), control };
      C.gfxValidate(p.id, rec, C.loadData('ln', p.id));
      progs[p.id] = { s1: rec.s1, s8: rec.s8 };
      console.log(`gfx ${p.id}: ${C.gfxLines({ programs: { [p.id]: progs[p.id] } })[0].replace(/^INFO /, '')}`);
    }
    C.writeJson(gfxFileOf(), { host: hostname(), node: process.version, key, build: createHash('sha256').update(readFileSync(abs('out/build/leapnext-0.rom'))).digest('hex').slice(0, 12), programs: progs, note: 'ticks, far calls and remaps are emulated and equal on every computer; information only. Not tried on a Pi 400.' });
  }
  const g = JSON.parse(readFileSync(abs(gfxFileOf()), 'utf8'));
  let doc = C.readDoc();
  doc = C.setBlock(doc, 'gfx', C.gfxBlock(g));
  C.writeDoc(doc);
  finish([...(has('--force') ? [`FORCED reason: ${flatText(opt('--reason'))}`] : []), ...C.gfxLines(g), 'INFO gfx: recorded only, no pass or fail; Pi 400: not tried on a Pi 400'], 0);
}

try {
  if (has('--make-ref')) await cmdMakeRef();
  else if (has('--baseline')) await cmdBaseline();
  else if (has('--rebuild-baseline')) await cmdRebuild();
  else if (has('--add-benchmark')) await cmdAdd();
  else if (has('--host')) await cmdHost();
  else if (has('--gfx')) await cmdGfx();
  else if (has('--part') || has('--column') || (has('--force') && positional.length)) await cmdPart();
  else die('usage: node tests/speed.mjs --part Pn.m | --baseline | --rebuild-baseline | --add-benchmark ID | --host | --gfx | --force ID... --reason "text" | --selftest');
} catch (e) {
  if (e instanceof C.Stop) die(e.message);
  throw e;
}
