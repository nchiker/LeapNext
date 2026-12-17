// P1.2 (T5): the pure logic of tests/speed.mjs and its self-test: paths, program list, the lock and its guard, the compare, and the text of
// out/speed/summary.txt and docs/SPEED.md. No machine here (so the self-test can plant faults without running anything), and not a unit.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { abs, rel, sha256, canon } from '../lib/inputs.mjs';

export const TICKS_PER_FRAME = 469504;   // [HW core/clock.js:11]
export const CLASS_ORDER = ['loops', 'float', 'strings', 'arrays', 'print', 'compile', 'info'];   // P3.7: 'info' = oracle:false programs, recorded, never compared

// ---- paths (redirected by the self-test) ----
export const speedDir = () => rel(process.env.LN_SPEED_DIR ?? 'out/speed');
export const lockFile = () => rel(process.env.LN_SPEED_LOCK ?? 'speed.lock.json');
export const docFile = () => rel(process.env.LN_SPEED_DOC ?? 'docs/SPEED.md');
export const summaryFile = () => join(speedDir(), 'summary.txt');
export const dataFile = (side, id) => join(speedDir(), 'data', `${side}.${id}.json`);
export const leapFile = () => join(speedDir(), 'leap.json');
export const lnFile = () => join(speedDir(), 'ln.json');
export const logFile = (unitId) => join(speedDir(), 'log', unitId.replace(/[^A-Za-z0-9._-]/g, '_') + '.log');

export class Stop extends Error {}
export const stop = (msg) => { throw new Stop(msg); };

// ---- small io ----
export const readJson = (p) => JSON.parse(readFileSync(abs(p), 'utf8'));
export function writeAtomic(p, text) {
  mkdirSync(dirname(abs(p)), { recursive: true });
  const tmp = abs(p) + '.tmp';
  writeFileSync(tmp, text);
  renameSync(tmp, abs(p));
}
export const writeJson = (p, o) => writeAtomic(p, JSON.stringify(o, null, 1) + '\n');
const fileSha = (p) => (existsSync(abs(p)) ? sha256(readFileSync(abs(p))) : null);

// ---- the programs: tests/t5/programs/<id>.json, one file per benchmark (no index, no whole-set hash) ----
export const PROGRAM_DIR = 'tests/t5/programs';
export function readPrograms() {
  const out = [];
  for (const name of readdirSync(abs(PROGRAM_DIR)).filter((n) => n.endsWith('.json'))) {
    const file = `${PROGRAM_DIR}/${name}`, prog = readJson(file);
    if (prog.id + '.json' !== name) stop(`${file}: id ${prog.id} does not match the file name`);
    out.push({ ...prog, file, sha: fileSha(file) });
  }
  const rank = (p) => CLASS_ORDER.indexOf(p.class);
  return out.sort((a, b) => rank(a) - rank(b) || (a.id < b.id ? -1 : 1));
}
export const readBudgets = () => readJson('tests/t5/budgets.json');
export const refFile = () => rel(process.env.LN_SPEED_REF ?? 'tests/t5/ref-p37.json');   // P4.1: the P3.7 reference ticks
export const readRef = () => (existsSync(abs(refFile())) ? readJson(refFile()) : null);

// ---- records ----
// A record: benchmark { side, id, compile, run, instr, framesSysvar, screenSha }; boot { side, id: 'boot', ticks, instr, screenSha }.
export const recordFields = (id) => (id === 'boot' ? ['ticks', 'instr', 'screenSha'] : ['compile', 'run', 'instr', 'framesSysvar', 'screenSha']);
export function lockedRecord(rec) {   // what is locked and compared: no side
  const o = {};
  for (const k of recordFields(rec.id)) o[k] = rec[k];
  return o;
}
export const recordSha = (rec) => sha256(canon(lockedRecord(rec)));
// The unit's detail is one JSON line on a PASS (failure text may follow ' | ').
export function parseDetail(detail) {
  try { return JSON.parse(String(detail).split(' | ')[0]); } catch { return null; }
}
export const saveData = (rec) => writeJson(dataFile(rec.side, rec.id), rec);
export const loadData = (side, id) => (existsSync(abs(dataFile(side, id))) ? readJson(dataFile(side, id)) : null);

// ---- pins and images (for the lock) ----
export function pinsNow() {
  const p = abs('vendor/PINS.json');
  if (!existsSync(p)) return null;
  const j = JSON.parse(readFileSync(p, 'utf8'));
  return { content_sha: j.content_sha, hw: j.hw.commit, lp: j.lp.commit, node: j.versions?.node };
}
export const leapImages = () => ({ home: fileSha('vendor/hw-core/roms/leap-0.rom'), ex: fileSha('vendor/hw-core/roms/leap-1.rom') });

// ---- the lock and the guard (each failure is a STOP: RUNBOOK 7 "baseline mismatch") ----
// leap.json: { ticksPerFrame, images, records: { id: record } }.  speed.lock.json: see makeLock.
export function makeLock({ records, programs, reason, history = [], date }) {
  const benchmarks = {};
  for (const id of Object.keys(records).sort()) benchmarks[id] = { program_sha: programs.find((p) => p.id === id)?.sha ?? null, record_sha: recordSha(records[id]) };
  return { version: 1, date, reason, pins: pinsNow(), ticksPerFrame: TICKS_PER_FRAME, leapImages: leapImages(), benchmarks, history };
}
export const writeLeap = (records) => writeJson(leapFile(), { ticksPerFrame: TICKS_PER_FRAME, images: leapImages(), records: Object.fromEntries(Object.keys(records).sort().map((k) => [k, records[k]])) });

// Rules 1-3 of the guard. programs: the current program files (readPrograms). Returns { lock, leap }.
export function loadLocked(programs) {
  if (!existsSync(abs(lockFile()))) stop(`no ${lockFile()}: run node tests/speed.mjs --baseline first`);
  const lock = readJson(lockFile());
  if (!existsSync(abs(leapFile()))) stop(`${leapFile()} is missing while ${lockFile()} exists (the Leap baseline record): restore it; it is never regenerated silently`);
  const leap = readJson(leapFile());
  const now = pinsNow();
  for (const k of ['content_sha', 'hw', 'lp', 'node']) {
    if (lock.pins?.[k] !== now?.[k]) stop(`the lock was made with ${k} ${lock.pins?.[k]} and the pins now have ${now?.[k]}: core re-pin or Node change, so --rebuild-baseline (TEST_PLAN 7)`);
  }
  const img = leapImages();
  for (const k of ['home', 'ex']) if (lock.leapImages?.[k] !== img[k]) stop(`Leap image ${k} differs from the lock`);
  if (lock.ticksPerFrame !== TICKS_PER_FRAME) stop(`TICKS_PER_FRAME ${TICKS_PER_FRAME} differs from the lock's ${lock.ticksPerFrame}`);
  for (const [id, b] of Object.entries(lock.benchmarks)) {
    const rec = leap.records?.[id];
    if (!rec) stop(`${leapFile()} has no record for ${id}, which the lock has`);
    if (recordSha(rec) !== b.record_sha) stop(`Leap record ${id} in ${leapFile()} does not match the lock (record_sha): the file was changed`);
    if (id !== 'boot') {
      const p = programs.find((q) => q.id === id);
      if (!p) stop(`the lock has benchmark ${id} but ${PROGRAM_DIR}/${id}.json does not exist`);
      if (p.sha !== b.program_sha) stop(`program ${id} changed since the lock (program_sha): use --rebuild-baseline with a reason`);
    }
  }
  for (const p of programs) if (p.oracle !== false && !lock.benchmarks[p.id]) stop(`benchmark ${p.id} has no locked Leap record: run node tests/speed.mjs --add-benchmark ${p.id} --reason "..."`);
  return { lock, leap };
}
// Rule 4: a Leap unit that ran again must give exactly the locked record. fresh: { id: record }.
export function checkFreshLeap(leap, fresh) {
  for (const [id, rec] of Object.entries(fresh)) {
    const locked = leap.records[id];
    for (const k of recordFields(id)) if (locked[k] !== rec[k]) stop(`Leap unit ${id} reran and ${k} is ${rec[k]}, the locked record has ${locked[k]} (baseline mismatch)`);
  }
}

// ---- the compare (PLAN 6.1) ----
const frames = (t) => (t / TICKS_PER_FRAME).toFixed(2);
const pct = (v) => (v >= 0 ? '+' : '') + v.toFixed(2) + '%';
// One check: ln <= leap * (1 + (budget + allowance) / 100), exact on integers (hundredths of a percent, BigInt).
export function check(leapTicks, lnTicks, budgetPct, { allowancePct = 0.01, edgePct = 0.1 } = {}) {
  const bp = BigInt(Math.round((budgetPct + allowancePct) * 100)), L = BigInt(leapTicks), N = BigInt(lnTicks);
  const limit = L * (10000n + bp);                      // compared with N * 10000
  const pass = N * 10000n <= limit;
  const edge = pass && N * 10000n * 1000n >= limit * BigInt(Math.round((100 - edgePct) * 10));   // within edgePct of the limit
  return { pass, edge, delta: (lnTicks - leapTicks) / leapTicks * 100, limit: budgetPct + allowancePct };
}
// P4.1: the "delta against P3.7" column. refTicks: the P3.7 ticks of the same row (tests/t5/ref-p37.json); information only, never a pass or a fail.
// dRef = LN - P3.7 in ticks; dRefPct = percent of the P3.7 ticks; dRefPts = the same difference in points of Leap's ticks (the unit of PLAN 6.1's margin and of the owner's P4 shares).
export function refDelta(refTicks, lnTicks, leapTicks) {
  if (!Number.isFinite(refTicks)) return { refMissing: true };
  const d = lnTicks - refTicks;
  return { refTicks, dRef: d, dRefPct: d / refTicks * 100, dRefPts: d / leapTicks * 100 };
}
const sgn = (v, f) => (v >= 0 ? '+' : '') + v.toFixed(f);
// leap, ln: { id: record }; programs: [{id, class}]; budgets: budgets.json; column: name; info: report only; ref: the P3.7 reference ({ records }) or null.
// Rows: the run of each non-compile benchmark, compile-long.compile, compile-sum, then boot (INFO, no budget).
export function compare({ leap, ln, programs, budgets, column, info = false, ref = null }) {
  const col = budgets.columns[column];
  if (!col) stop(`unknown column ${column}`);
  const opt = { allowancePct: budgets.allowancePct, edgePct: budgets.edgePct };
  const rows = [];
  const add = (id, phase, cls, l, n, budget) => {
    const c = check(l, n, budget, opt);
    const row = { id: `${id}.${phase}`, cls, leap: l, ln: n, delta: c.delta, limit: c.limit, pass: c.pass, edge: c.edge };
    if (ref) Object.assign(row, refDelta(ref.records[id]?.[phase], n, l));
    rows.push(row);
  };
  for (const p of programs) {
    if (p.oracle === false) continue;
    const l = leap[p.id], n = ln[p.id];
    if (!l || !n) stop(`no ${!l ? 'Leap' : 'LN'} record for ${p.id}`);
    if (p.class === 'compile') add(p.id, 'compile', 'compile', l.compile, n.compile, col.compile);
    else add(p.id, 'run', p.class, l.run, n.run, col[p.class]);
  }
  const sum = (r, k) => programs.filter((p) => p.oracle !== false).reduce((s, p) => s + r[p.id][k], 0);
  rows.push((() => { const c = check(sum(leap, 'compile'), sum(ln, 'compile'), col.compile, opt); const row = { id: 'compile-sum', cls: 'compile', leap: sum(leap, 'compile'), ln: sum(ln, 'compile'), delta: c.delta, limit: c.limit, pass: c.pass, edge: c.edge }; if (ref) Object.assign(row, refDelta(programs.filter((p) => p.oracle !== false).reduce((s, p) => s + (ref.records[p.id]?.compile ?? NaN), 0), sum(ln, 'compile'), sum(leap, 'compile'))); return row; })());
  const passed = rows.filter((r) => r.pass).length, total = rows.length;
  const lines = rows.map((r) => {
    const verdict = r.pass ? 'PASS' : 'OVER';
    const vs = r.dRef === undefined ? '' : ` vsP3.7=${sgn(r.dRefPct, 2)}% (${sgn(r.dRef, 0)} ticks, ${sgn(r.dRefPts, 3)} pts of Leap)`;
    return `${info ? 'INFO' : verdict} ${r.id} ${r.cls} leap=${frames(r.leap)} ln=${frames(r.ln)} delta=${pct(r.delta)} limit=${pct(r.limit)}${r.edge ? ' EDGE' : ''}${info ? ` would=${verdict}` : ''}${vs}`;
  });
  if (leap.boot && ln.boot) {
    const d = (ln.boot.ticks - leap.boot.ticks) / leap.boot.ticks * 100;
    lines.push(`INFO boot.ticks boot leap=${frames(leap.boot.ticks)} ln=${frames(ln.boot.ticks)} delta=${pct(d)} (no budget; owner question)`);
  }
  const ok = passed === total;
  return { column, rows, lines, ok, passed, total, check: (part) => `CHECK ${part} column=${column} ${info ? `INFO would=${ok ? 'PASS' : 'OVER'}` : ok ? 'PASS' : 'OVER'} n=${passed}/${total}` };
}

// Per-part references (owner 2026-12-13): `--make-ref <part>` records a part's ticks at its close, and each later part is judged row by row against the previous
// part's reference with its own share. tests/t5/refs.json lists the references in close order (not number order: P5.1 closed before P4.7).
// The 2.0 cap stays against the P3.7 reference (ref-p37.json, the "delta vs P3.7" of the compare).
export const PART_SHARE = { 'P4.2': 0.1, 'P4.3': 0.5, 'P4.4': 1.3, 'P4.4b': 0.1, 'P4.5': 0.1, 'P4.6': 0, 'P4.7': 0, 'P4.7a': 0, 'P4.7b': 0, 'P4.7c': 0,
  'P5.3': { arrays: 8, 'proc-fib': 3, compile: 5, '*': 0.1 },
  'P5.4': { strings: 6, 'arr-str': 6, compile: 5, '*': 0.1 },
  'P5.5': { float: 0.5, compile: 5, '*': 0.1 },
  // P6 (docs/parts/P6_first_question.md Q1 1.1, Opus 2026-12-15): all the P6 shares at once, in the P6.1 build. A later change to one needs a recorded Opus or owner decision.
  'P6.0': 0,
  'P6.1': { compile: 0.25, '*': 0.1 },
  'P6.2': { compile: 0.35, '*': 0.1 },
  // P6.2b (WIDE ids, after P6.4; the P6.2 speed ruling S5 / section 1.3): a provisional entry so the tool judges it at all; its plan review sets the real share (the ruling's worst case used compile 0.5).
  'P6.2b': { compile: 0.5, '*': 0.1 },
  'P6.2b0': 0,   // P6.2b stage 0 (P6.4 review M-3, docs/parts/P6.2b_plan_review.md D13): the entry block moves, HOME's three DW operands change value only: every record must be tick- and instr-identical to ref-p64; no --make-ref
  'P6.3': { loops: 2, 'proc-call': 1, 'proc-fib': 0.75, compile: 0.50, '*': 0.5 },   // Opus P6.3 plan review 2026-12-16 (proc-call 1, proc-fib 0.75: the code banks make both faster than P6.2 so the shares only bound a loss); compile 0.40: Fable ruling 2026-12-16, owner-delegated: Q1's 0.05 was set in T read as ticks (8x unit error); compile 0.50: F-5 (2) applied at P6.3 close (measured +0.469 compile-sum after one lever, -6.786 vs ref-p37; docs/parts/P6.3_makeref_ruling.md)
  'P6.4': { 'proc-call': 0.5, 'proc-fib': 0.5, compile: 0, '*': 0.1 },   // Opus P6.4 plan review 2026-12-16 (D-N7): the hot path is unchanged (0 T); 0.5 covers the +0.245 of an eager refill if a review ever forced it, and is a gate for any unforeseen cost
  'P6.5': { compile: 0.40, '*': 0 },   // compile 0.40: Fable ruling 2026-12-16, owner-delegated: Q1's 0.05 was set in T read as ticks
  'P6.6': { compile: 0, '*': 0.1 },
  'P6.7': 0 };   // points of Leap's ticks (PLAN 6.1); an object is a share per row: by program, else by class, else '*' (RUNBOOK_P5 section 4)
export const shareOfRow = (share, r) => (typeof share === 'object' ? share[r.id.split('.')[0]] ?? share[r.cls] ?? share['*'] : share);
export const SHARE_CAP = 2.0;
// Owner, 2026-12-15 (docs/parts/P6_first_question.md Q4: "I agree with Opus on Q4"): for the P5-P6 column the compile rows (compile-long.compile and compile-sum) may be up to 5.0 points of Leap over ref-p37; run rows keep 2.0.
export const COMPILE_CAP_P56 = 5.0;
export const capOf = (r, column) => (column === 'P5-P6' && r.cls === 'compile' ? COMPILE_CAP_P56 : SHARE_CAP);
export const judgedByRef = (part) => !/^P([123]\.|4\.[1-4]$)/.test(part);   // up to P4.4 a share is read as "delta vs P3.7"
// The reference a part is judged against: the one closed before it (the newest one for a part that has none yet). P4.4b was judged against P4.4 (ruling 2026-12-12) and made no reference.
export function prevRefPart(chain, part) {
  if (part === 'P4.4b') return 'P4.4';
  const i = chain.indexOf(part);
  return (i >= 0 ? chain.slice(0, i) : chain).at(-1) ?? null;
}
// -> { lines, over, compared, name }. ref = the previous reference's records; share = undefined: information only (no share set, so no verdict).
// Over = the part stops: it goes into the CHECK line and the exit code, for an information part too.
// OD20 (PLAN 6.1; RUNBOOK 12.1): from P6.2b on the shares and the caps against ref-p37 are reported, not enforced: the line says OVER but `over` (the exit code and --make-ref) stays false.
export const sharesReported = (part) => ['P6.2b', 'P6.5', 'P6.6'].includes(part);
export function vsRef44(res, ref, share, name = 'P4.4', enforce = true) {
  const lines = [];
  let over = false, compared = 0;
  const judged = share !== undefined;
  for (const r of res.rows) {
    const [id, phase] = r.id === 'compile-sum' ? [r.id, 'compile'] : r.id.split('.');
    const was = r.id === 'compile-sum' ? Object.values(ref).reduce((a, x) => a + (x.oracle === false ? 0 : x.compile), 0) : ref[id]?.[phase];
    if (was === undefined) continue;
    compared++;
    const s = judged ? shareOfRow(share, r) : undefined, d = r.ln - was, pts = d / r.leap * 100, overShare = judged && pts > s, overCap = judged && r.dRefPts > capOf(r, res.column);
    over ||= enforce && (overShare || overCap);
    lines.push(`INFO vs${name} ${r.id} ${d >= 0 ? '+' : ''}${d} ticks ${pts >= 0 ? '+' : ''}${pts.toFixed(3)} pts of Leap${overShare ? ` OVER the share ${s}${enforce ? '' : ' (reported, OD20)'}` : ''}${overCap ? ` OVER the ${capOf(r, res.column).toFixed(1)} cap vs P3.7${enforce ? '' : ' (reported, OD20)'}` : ''}`);
  }
  return { lines, over, compared, name, judged };
}
export const checkLine44 = (line, v) => `${line} vs${v.name}=${v.over ? 'OVER' : v.judged ? 'PASS' : 'INFO'} rows=${v.compared}`;
export const exitPart = (v, ok, info, hostBad = false) => (v?.over ? 1 : exitFor(ok, info, hostBad));

// Exit code of a speed check: 0 PASS or information, 1 OVER (a RUNBOOK 7 stop for the part), 2 is a Stop.
export const exitFor = (ok, info, hostBad = false) => (info || (ok && !hostBad) ? 0 : 1);

// ---- the exact answer match (the same rule as bench.mjs findExact, kept here for the self-test of the rule's two readings) ----
export function tokenMatch(row, text) {
  const esc = String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^| )${esc}( |$)`).test(row.trimEnd());
}

// ---- summary.txt (comparison lines only: no unit status, no times) ----
export function tailLines(pins) {
  const rom = abs('out/build/leapnext-0.rom');
  return [
    `PINS ${pins ? `hw-core=${pins.hw.slice(0, 7)} leap=${pins.lp.slice(0, 7)} content=${pins.content_sha.slice(0, 12)}` : 'none'} node=${process.version}`,
    `BUILD ${existsSync(rom) ? createHash('sha256').update(readFileSync(rom)).digest('hex').slice(0, 12) : 'none'}`,
  ];
}
export const flat = (t, max = 400) => { t = String(t).replace(/\s*\n\s*/g, ' | ').trim(); return t.length > max ? t.slice(0, max - 3) + '...' : t; };
export const writeSummary = (lines) => writeAtomic(summaryFile(), lines.join('\n') + '\n');

// ---- docs/SPEED.md: hand-written text outside the markers, generated text between them (no dates) ----
const BEGIN = (k) => `<!-- T5:${k}:begin -->`, END = (k) => `<!-- T5:${k}:end -->`;
const SKELETON = `# LeapNext speed (T5)

Generated by \`node tests/speed.mjs\` (part P1.2 created it). Only the text between the \`<!-- T5:... -->\` markers is written by the tool; a rerun with
nothing to measure leaves this file byte-identical (no dates inside the blocks). Method and numbers: \`docs/parts/P1.2.md\`. Budgets: PLAN 6.1 and 6.2,
as data in \`tests/t5/budgets.json\`.

## How it is measured
- **Metric:** bus ticks of the pinned core (emulated time, never wall-clock) from the call of \`V2_RUN_STORED\` to the stop at the end of the program, in
  two phases: compile (to \`V2_COMPILE_RUN.compiled\`) and run. Frames = ticks / 469,504 at 1x. All comparisons are on integer ticks.
- **Machines:** Leap V2.1.2 on the plain oracle machine; LeapNext on the full machine (SCLD 2, 512K, command ROM), both at 1x.
- **Start:** every run starts at a frame interrupt, after the interrupt routine has returned, so interrupts are on during the run.
- **Rule:** per benchmark, \`LN ticks <= Leap ticks * (1 + (budget + 0.01) / 100)\`; the class budgets apply to run ticks; the compile class is checked
  on \`compile-long\` and on the sum of all compile ticks. \`EDGE\` = within 0.1% of the limit. \`boot\` is information only.
- **Pi 400:** not tried on a Pi 400.

## Leap V2.1.2 baseline (locked in \`speed.lock.json\`)
${BEGIN('leap')}
${END('leap')}

## Results by part
${BEGIN('parts')}
${END('parts')}

## Host time (PLAN 6.2)
${BEGIN('host')}
${END('host')}

## Information programs (P3.7; no budget, no Leap baseline)
${BEGIN('gfx')}
${END('gfx')}
`;
const between = (text, k) => {
  const a = text.indexOf(BEGIN(k)), b = text.indexOf(END(k));
  if (a < 0 || b < 0) stop(`${docFile()} lacks the markers for ${k}`);
  return [a + BEGIN(k).length, b];
};
export function setBlock(text, k, body) { const [a, b] = between(text, k); return text.slice(0, a) + '\n' + body.replace(/\n+$/, '') + '\n' + text.slice(b); }
export const readDoc = () => (existsSync(abs(docFile())) ? readFileSync(abs(docFile()), 'utf8') : SKELETON);
export const writeDoc = (text) => { if (text !== (existsSync(abs(docFile())) ? readFileSync(abs(docFile()), 'utf8') : null)) writeAtomic(docFile(), text); };

const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
export function leapBlock(leap, programs) {
  const rows = programs.filter((p) => leap.records[p.id]).map((p) => {
    const r = leap.records[p.id];
    return [`\`${p.id}\``, p.class, r.compile, frames(r.compile), r.run, frames(r.run), r.instr];
  });
  const b = leap.records.boot;
  return `Ticks per frame ${TICKS_PER_FRAME.toLocaleString('en-US')}. Leap image SHA-256: HOME \`${leap.images.home.slice(0, 8)}\`, EXROM \`${leap.images.ex.slice(0, 8)}\`.\n\n`
    + table(['benchmark', 'class', 'compile ticks', 'compile frames', 'run ticks', 'run frames', 'run instructions'], rows)
    + (b ? `\n\n\`boot\` (reset to the first key wait, information): ${b.ticks} ticks = ${frames(b.ticks)} frames, ${b.instr} instructions.` : '');
}
export function partBlock(part, column, result, info) {
  const withRef = result.rows.some((r) => r.dRef !== undefined);
  const rows = result.rows.map((r) => [part, column, `\`${r.id}\``, r.cls, frames(r.leap), frames(r.ln), pct(r.delta), pct(r.limit), (info ? 'info: ' : '') + (r.pass ? 'PASS' : 'OVER') + (r.edge ? ' EDGE' : ''),
    ...(withRef ? [r.dRef === undefined ? 'n/a' : `${sgn(r.dRef, 0)}`, r.dRef === undefined ? 'n/a' : `${sgn(r.dRefPct, 3)}%`, r.dRef === undefined ? 'n/a' : `${sgn(r.dRefPts, 3)}`] : [])]);
  return table(['part', 'column', 'benchmark', 'class', 'Leap frames', 'LN frames', 'delta', 'limit', 'result', ...(withRef ? ['delta vs P3.7 (ticks)', 'delta vs P3.7 (%)', 'delta vs P3.7 (points of Leap)'] : [])], rows)
    + (info ? `\n\nInformation only (${part} has no verdict of its own; the numbers are checked against the \`${column}\` limits for reading).` : '')
    + (withRef ? '\n\n`delta vs P3.7` is information only, never a pass or a fail: LN ticks minus the P3.7 ticks of `tests/t5/ref-p37.json` (build `96e2d4985e6c`), in ticks, as a percent of the P3.7 ticks, and in points of Leap\'s ticks (the unit of the +3.01% limit and of the P4 shares in PLAN 6.1). The constant chip `CLS` saving (about 2.96 frames) is in both numbers and cancels.' : '');
}
const partKey = (s) => s.replace(/^P/, '').split('.').map((n) => Number(n.replace(/\D/g, '') || 0)).reduce((a, n) => a * 1000 + n, 0);
export function setPart(text, part, body) {
  const [a, b] = between(text, 'parts');
  const region = text.slice(a, b);
  const blocks = new Map();
  for (const m of region.matchAll(/<!-- T5:part:([^ ]+):begin -->\n([\s\S]*?)\n<!-- T5:part:\1:end -->/g)) blocks.set(m[1], m[2]);
  blocks.set(part, body);
  const out = [...blocks.keys()].sort((x, y) => partKey(x) - partKey(y)).map((k) => `### ${k}\n<!-- T5:part:${k}:begin -->\n${blocks.get(k)}\n<!-- T5:part:${k}:end -->`).join('\n\n');
  return text.slice(0, a) + '\n' + out + '\n' + text.slice(b);
}
export function hostBlock(hosts) {
  if (!hosts.length) return 'No host run yet (`node tests/speed.mjs --host`). Pi 400: not tried on a Pi 400.';
  const out = [];
  for (const h of hosts) {
    const rows = h.benchmarks.map((r) => [`\`${r.id}\``, r.leapMs.toFixed(3), r.lnMs.toFixed(3), (r.lnMs / r.leapMs).toFixed(3), r.leapFullMs === null ? 'n/a' : r.leapFullMs.toFixed(3), r.leapFullMs === null ? 'n/a' : (r.leapFullMs / r.leapMs).toFixed(3), r.remapsLeap, r.remapsLn]);
    out.push(`**${h.host}** (Node ${h.node}, ${h.runs} runs, median host ms per simulated frame of the run phase):\n\n`
      + table(['benchmark', 'Leap ms/frame', 'LN ms/frame', 'LN/Leap', 'Leap on full machine', 'full/plain (info)', 'remaps Leap', 'remaps LN'], rows)
      + `\n\nTotal over the benchmarks: LN/Leap = ${h.totalRatio.toFixed(3)} (rule: OVER above 1.100; recorded only in P1.2); Leap on the full machine / plain = ${h.totalFullRatio.toFixed(3)} (information${h.leapFullNa?.length ? `; n/a for ${h.leapFullNa.join(', ')}: Leap without the shim stops at a message on the full machine, cause not traced` : ''}). `
      + `Remaps in the run phase: Leap ${h.remapsPerFrameLeap.toFixed(2)}, LN ${h.remapsPerFrameLn.toFixed(2)} per frame (budget 200). Far calls with a bank switch: ${h.farCallsPerFrameLn === undefined ? 'n/a (old record)' : h.farCallsPerFrameLn.toFixed(2)} per frame LN (budget 100). `
      + (h.pi400 ? 'Pi 400 run.' : 'Pi 400: not tried on a Pi 400.'));
  }
  return out.join('\n\n');
}

// ---- P3.7: information programs (class "info", "oracle": false) at SPEED 1 and SPEED 8: recorded, never a pass or a fail ----
// One rule: PLAN 6.2's 100 far calls / 200 remaps a frame are tested by `--host` on the mean of the 12 budget programs at SPEED 1 (HOST PASS/OVER).
// An information program is only recorded at both speeds; a figure above the ceiling is flagged `above-ceiling` (owner ruling 2026-12-11: not applied at
// SPEED 8) and goes to the owner; it never changes an exit code. Only a wiring fault is a Stop (gfxValidate).
export const GFX_CEILING = { far: 100, remaps: 200 };
export const gfxFrames = (run) => run / TICKS_PER_FRAME;
// rec: { s1, s8, s8again: { compile, run, framesSysvar, far, remaps }, control: { s1: ok, s8: ok } }; unit: the ln unit record (SPEED 1 ticks must equal it).
export function checkControl(cFar, cNear, what) {
  if (cFar.far !== 1 || cFar.remaps !== 2 || cNear.far !== 0 || cNear.remaps !== 0) stop(`${what}: the far-call counter is mis-wired: stub far call counted ${cFar.far} far / ${cFar.remaps} remaps (want 1 / 2), stub near call ${cNear.far} / ${cNear.remaps} (want 0 / 0)`);
}
// rec: { s1, s8, s8again: { compile, run, framesSysvar, far, remaps }, control: { s1: ok, s8: ok } }; unit: the ln unit
export function gfxValidate(id, rec, unit) {
  if (!unit) stop(`gfx ${id}: no unit record: run node tests/speed.mjs --part first`);
  if (rec.s1.compile !== unit.compile || rec.s1.run !== unit.run) stop(`gfx ${id}: SPEED 1 ticks ${rec.s1.compile}/${rec.s1.run} differ from the unit record ${unit.compile}/${unit.run}`);
  for (const k of ['s1', 's8']) if (!(rec[k].far > 0)) stop(`gfx ${id}: no far call counted at ${k === 's1' ? 'SPEED 1' : 'SPEED 8'}: the watch is mis-wired or the program does not run the statement`);
  if (rec.s8.run !== rec.s8again.run || rec.s8.compile !== rec.s8again.compile || rec.s8.far !== rec.s8again.far) stop(`gfx ${id}: two fresh SPEED 8 machines differ (determinism)`);
  const d1 = Math.abs(rec.s1.framesSysvar - gfxFrames(rec.s1.compile + rec.s1.run));
  if (d1 > 1.5) stop(`gfx ${id}: SPEED 1 FRAMES delta ${rec.s1.framesSysvar} is more than 1.5 from ticks/${TICKS_PER_FRAME}`);
}
export function gfxFigures(rec) {
  const f = (r) => { const fr = gfxFrames(r.run); return { frames: fr, sysvar: r.framesSysvar, far: r.far, farPerFrame: r.far / fr, remapsPerFrame: r.remaps / fr }; };
  const a = f(rec.s1), b = f(rec.s8);
  const over = (x) => x.farPerFrame > GFX_CEILING.far || x.remapsPerFrame > GFX_CEILING.remaps;
  return { s1: { ...a, over: over(a) }, s8: { ...b, over: over(b) } };
}
const gf = (x) => x.toFixed(2);
export function gfxLines(g) {
  if (!g) return ['INFO gfx n/a: no gfx record for this computer and build: run node tests/speed.mjs --gfx'];
  const out = [];
  for (const [id, r] of Object.entries(g.programs)) {
    const f = gfxFigures(r);
    out.push(`INFO ${id} frames S1=${gf(f.s1.frames)} S8=${gf(f.s8.frames)} far/frame S1=${gf(f.s1.farPerFrame)} S8=${gf(f.s8.farPerFrame)} remaps/frame S1=${gf(f.s1.remapsPerFrame)} S8=${gf(f.s8.remapsPerFrame)}${f.s1.over ? ' above-ceiling-at-SPEED-1 (recorded, to the owner)' : ''}${f.s8.over ? ' above-ceiling-at-SPEED-8 (recorded, owner ruling 2026-12-11)' : ''}`);
  }
  return out;
}
export function gfxBlock(g) {
  if (!g) return 'No gfx run yet (`node tests/speed.mjs --gfx`). Not tried on a Pi 400.';
  const rows = Object.entries(g.programs).map(([id, r]) => { const f = gfxFigures(r); return [`\`${id}\``, gf(f.s1.frames), f.s1.sysvar, r.s1.far, gf(f.s1.farPerFrame), gf(f.s1.remapsPerFrame), gf(f.s8.frames), f.s8.sysvar, r.s8.far, gf(f.s8.farPerFrame), gf(f.s8.remapsPerFrame), (f.s1.over ? 'S1 over ' : '') + (f.s8.over ? 'S8 over (ruling: not held)' : '')]; });
  return `Information programs (class \`info\`, \`oracle: false\`): no Leap baseline, no budget, never a pass or a fail. Run phase only; frame = run ticks / ${TICKS_PER_FRAME.toLocaleString('en-US')} at every CPU speed. SPEED 1 is the default machine; SPEED 8 is the machine's CPU speed slot 8 (\`fullSlots({ speed: 8 })\`; the \`SPEED\` statement is P10.2). `
    + `Far calls = fetches at \`FARCALL_FAR\` from the end of the compile to the end of the run (control: stub far call = 1 far, 2 remaps, at both speeds). PLAN 6.2's 100 far calls / 200 remaps are tested on the 12 budget programs at SPEED 1 only (HOST lines); a figure above them here is flagged, not failed (owner ruling 2026-12-11).\n\n`
    + table(['program', 'S1 frames', 'S1 FRAMES', 'S1 far calls', 'S1 far/frame', 'S1 remaps/frame', 'S8 frames', 'S8 FRAMES', 'S8 far calls', 'S8 far/frame', 'S8 remaps/frame', 'flag'], rows)
    + `\n\nBuild ${g.build}, ${g.host}. Not tried on a Pi 400.`;
}
