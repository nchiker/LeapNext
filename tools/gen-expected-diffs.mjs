// Generates expected_diffs.json AND tools/p23-reserved-cases.json (P2.1, extended by P2.3 plan review M1). Never edit either by hand.
//   node tools/gen-expected-diffs.mjs [--jobs N] [--out FILE] [--check]
// It runs EVERY baseline case with the T3 procedure of tests/lib/t3.mjs (LeapNext's images on the full machine, the build's symbols, the case's packages dropped) and compares each with
// out/baseline/t3c.json and t3r.json. The pin of a case is the RULE of tests/t2/p23-reserved-pins.mjs (`pinRule`: the earliest error line of the program text, by tools/names.json's reserved rows)
// or an entry of `EXPLICIT` below (with a reason). It REFUSES (exit 1, writes nothing) when:
//   - the rule gives a pin and the case does not differ from the baseline in t3c and t3r, or differs and the rule gives none (and no explicit pin);
//   - a pinned case's run is not the pin (stop, ce, line, status, ve, message), so a pin and a run that disagree never become an expected diff;
//   - a case of P2.1's 57 (tools/p21-package-cases.json, read for its ids only: P2.3's file supersedes its pins) is not pinned.
// Output: expected_diffs.json, one entry per differing (unit, field): { unit, field, want: baseline value, got: new value, reason, part }, part "P2.1" for a P2.1 package case that stays at its
// P2.1 error (ULAPLUS 2, LPRINT 32, LLIST 64), "P2.3" for every case that is NOT YET (ce 72) or newly caught; and tools/p23-reserved-cases.json (ids, pins with the word and the owning part,
// the cases that mention a reserved word and stay equal). It prints, per class, the distinct (tier, field, got) values, so a reviewer judges the classes and not the entries.
// P3.1: a difference that no reserved-word pin explains is classified by tests/lib/classes.mjs (W watch-erase, P POINT after text, O OVER colour, I INK = PAPER: a detector on the case text or the oracle's
// data and the fields it may excuse); the generator REFUSES when none explains it. A screen-field difference of a pinned case that equals an entry already in the file keeps that entry (its P2.1/P2.3 reason).
// --check: writes nothing; exits 1 when what it would write differs from the files on disk (the code review's re-run).
// P3.1 code review finding 4: the generator reads NO previous output. The screen entries of the pinned P2.1/P2.3 cases come from tools/p31-carried.json (written once from HEAD 0ec661c, with its
// reasons); a carried entry whose `got` changed, or that no run met, REFUSES. So `--out fresh.json` (an empty start) and `--check` give the same entries.
// Test hooks (tests/t2/p31-excused-count.mjs): --baseline DIR (default out/baseline), --pins FILE (default tools/p23-reserved-cases.json) and --only ID[,ID] (run those cases only; the P2.1 and carried-entry completeness checks are skipped).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const LN = join(dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p) => new Uint8Array(readFileSync(resolve(LN, p)));
const txt = (p) => readFileSync(resolve(LN, p), 'utf8');

const { fullMachine } = await import('./machine.mjs');
const T3 = await import('../tests/lib/t3.mjs');
const { classify, classReason, CLASSES } = await import('../tests/lib/classes.mjs');
const { pinRule } = await import('../tests/t2/p23-reserved-pins.mjs');

// ---- one case on LeapNext, as unitRun does it: the build's symbols (exrom.sym first), msgNames by Leap's V2_MSG_* names, packages dropped ----
function makeLeapNextEnv() {
  const home = rd('out/build/leapnext-0.rom'), ex = rd('out/build/leapnext-1.rom'), banks = rd('out/build/leapnext-banks.bin');
  const S = T3.parseSyms(['out/build/home.sym', 'out/build/banks/3/bank.sym', 'out/build/banks/4/bank.sym'].map(txt)).S;
  const sym = T3.symLookup(S);
  const msgNames = new Map();
  for (const n of T3.parseSyms(T3.SYM_FILES.map(txt)).order) if (n.startsWith('V2_MSG_') && S.has(n)) msgNames.set(S.get(n), n.slice(7));
  if (S.has('V2_MSG_NOTYET')) msgNames.set(S.get('V2_MSG_NOTYET'), 'NOTYET');   // P2.3
  const glyphFile = T3.glyphPath(JSON.parse(txt('out/baseline/meta.json')).images.key);
  const env = T3.makeEnv({ read: rd, newMachine: () => fullMachine({ home, ex, banks }), glyphFile, symbols: { sym, msgNames } });
  env.bank5 = T3.parseSyms([txt('out/build/banks/5/bank.sym')]).S;   // P3.5 (code review L3): bank 5's pixel entries too
  env.bank4 = T3.parseSyms([txt('out/build/banks/4/bank.sym')]).S;   // P3.4: for the clash witness (class I)
  return env;
}

if (!isMainThread) {
  const env = makeLeapNextEnv();
  for (const k of workerData.cases) {
    let out;
    try { let w; out = { id: `${k.set}:${k.id}`, rec: T3.runCase(env, { ...k, packages: [] }, 'run', { onMachine: (m) => { w = T3.watchClash(m, env.bank4, env.bank5); } }), clash: w.clash }; } catch (e) { out = { id: `${k.set}:${k.id}`, error: String((e && e.stack) || e) }; }
    parentPort.postMessage(out);
  }
  process.exit(0);
}

// ---- --selftest (P3.1 code review finding 4): the generator on a one-case baseline in a temp dir: unplanted exits 0, a planted difference (rows[0]) exits 1 with "no class explains it" ----
if (process.argv.includes('--selftest')) {
  const ID = 'corpus:lit.int.0', tmp = mkdtempSync(join(tmpdir(), 'gen31-')), J = (f) => JSON.parse(readFileSync(resolve(LN, 'out/baseline', f), 'utf8'));
  const c = J('cases.json').filter((k) => `${k.set}:${k.id}` === ID), t3c = { [ID]: J('t3c.json')[ID] }, t3r = { [ID]: J('t3r.json')[ID] };
  const put = () => { writeFileSync(join(tmp, 'cases.json'), JSON.stringify(c)); writeFileSync(join(tmp, 't3c.json'), JSON.stringify(t3c)); writeFileSync(join(tmp, 't3r.json'), JSON.stringify(t3r)); };
  const go = () => spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--only', ID, '--baseline', tmp, '--out', join(tmp, 'x.json'), '--pins', join(tmp, 'p.json'), '--jobs', '1'], { encoding: 'utf8' });
  put(); const ok = go(); t3r[ID].rows = [...t3r[ID].rows]; t3r[ID].rows[0] = 'PLANTED'; put(); const pl = go();
  rmSync(tmp, { recursive: true, force: true });
  const good = ok.status === 0 && pl.status === 1 && /no class explains it/.test(pl.stderr);
  console.log(`generator selftest: unplanted exit ${ok.status} (want 0), planted exit ${pl.status} (want 1, "no class explains it": ${/no class explains it/.test(pl.stderr)}) -> ${good ? 'PASS' : 'FAIL'}`);
  process.exit(good ? 0 : 1);
}
// ---- main ----
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf(n); return i < 0 ? d : argv[i + 1]; };
const baseDir = opt('--baseline', 'out/baseline'), only = opt('--only', null)?.split(','), jobs = Number(opt('--jobs', 4)), outFile = opt('--out', 'expected_diffs.json'), pinsFile = opt('--pins', 'tools/p23-reserved-cases.json'), check = argv.includes('--check');
const p21 = new Set(JSON.parse(txt('tools/p21-package-cases.json')).ids);
const words = JSON.parse(txt('tools/names.json')).rows, partOf = new Map(words.map((r) => [r.name, r.part]));
// Cases the rule cannot decide from the text: id -> { ce, line, why }. Empty at P2.3 (the rule decided all of them).
const EXPLICIT = {};
const cases = JSON.parse(txt(baseDir + '/cases.json')).filter((k) => !only || only.includes(`${k.set}:${k.id}`));
const baseT3c = JSON.parse(txt(baseDir + '/t3c.json')), baseT3r = JSON.parse(txt(baseDir + '/t3r.json'));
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

const MSG = { 2: 'SYNTAX ERROR 2', 32: 'SYNTAX ERROR 32', 64: 'UNEXPECTED', 72: 'NOTYET' };
const OLDWORD = new Set(['ULAPLUS', 'LPRINT', 'LLIST']);
const mention = new RegExp('(?<![A-Za-z0-9_])(' + [...words.filter((r) => r.ny).map((r) => r.name), ...OLDWORD].join('|') + ')(?![A-Za-z0-9_])', 'i');
const problems = [], entries = [], classes = new Map(), ids = [], pins = {}, explicit = {}, staysEqual = [];
const carried = JSON.parse(txt('tools/p31-carried.json')).entries, carriedUsed = new Set();
const sameVal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const classCount = Object.fromEntries(CLASSES.map((c) => [c.id, 0]));
const isScreen = (f) => /^rows\[\d+\]$/.test(f) || ['pixels', 'attrs', 'attrs2', 'purity'].includes(f);
// P3.1: one exact entry for a (unit, field) that a class explains (or REFUSE).
function byClass(id, k, tier, d) {
  const cls = classify(k, baseT3r[id], d, tier, { clash: got.get(id)?.clash === true, id, rec: got.get(id)?.rec?.t3r });   // P3.4: the witness of the LeapNext run   // P3.3: t3c too (the classes of P3.3 name their tiers)
  if (!cls) { problems.push(`${id}: ${tier}:${d.field} differs (want ${JSON.stringify(d.want)?.slice(0, 40)}, got ${JSON.stringify(d.got)?.slice(0, 40)}) and no class explains it`); return; }
  entries.push({ unit: `${tier}:${id}`, field: d.field, want: d.want, got: d.got, reason: classReason(cls), part: cls === 'W' ? 'P6.2b' : cls === 'B' && baseT3r[id]?.ce === 64 ? 'P5.5' : cls === 'B' || cls === 'F' || cls === 'H' || cls === 'E' ? 'P3.3' : cls === 'L' ? 'P4.3' : cls === 'R' ? 'P4.4b' : cls === 'K' ? 'P5.2' : cls === 'S' ? 'P5.4' : cls === 'Y' || cls === 'X' || cls === 'Z' ? 'P6.5' : cls === 'V' ? 'P6.4' : cls === 'G' ? 'P7.2' : cls === 'J' ? 'P12.1' : cls === 'T' ? 'P12.5' : cls === 'U' ? 'P12.5b' : cls === 'M' ? 'night-A' : 'P3.1', class: cls });
  classCount[cls]++;
}
for (const k of cases) {
  const id = `${k.set}:${k.id}`, r = got.get(id);
  if (!r || r.error) { problems.push(`${id}: did not run: ${r?.error?.split('\n')[0]}`); continue; }
  const diffs = {};
  for (const [tier, base] of [['t3c', baseT3c], ['t3r', baseT3r]]) diffs[tier] = T3.compare(tier, k, base[id], r.rec[tier], `${tier}:${id}`, []).diffs;
  const differs = diffs.t3c.length + diffs.t3r.length > 0, ru = pinRule(k.lines, words), ex = EXPLICIT[id];
  if (ru?.refuse && !ex) { problems.push(`${id}: the pin rule refuses this program shape (${ru.refuse})`); continue; }
  const pin = ex ?? ru;
  if (!pin) {
    if (differs) { for (const tier of ['t3c', 't3r']) for (const d of diffs[tier]) byClass(id, k, tier, d); }
    else if (p21.has(id)) staysEqual.push(id);   // P6.3: the bytecode field is no longer compared, so a package case that runs equal on the compared fields has no entry (the six package words are built since P3.3, P3.5, P5.5)
    else if (mention.test(k.lines.join('\n'))) staysEqual.push(id);
    continue;
  }
  const c = r.rec.t3c, t = r.rec.t3r;
  if (!differs && pin.ce !== 72 && !p21.has(id) && c.ce === pin.ce && c.line === pin.line && t.ce === pin.ce && t.line === pin.line) { staysEqual.push(id); continue; }   // an old word (LPRINT...) that already errored the same way in the baseline
  for (const tier of ['t3c', 't3r']) if (!diffs[tier].length) problems.push(`${id}: the rule pins ce ${pin.ce} at line ${pin.line}, but ${tier} does NOT differ`);
  const want = { 't3c.stop': 'message', 't3c.ce': pin.ce, 't3c.line': pin.line, 't3r.status': 'OK', 't3r.ce': pin.ce, 't3r.ve': 0, 't3r.msg': MSG[pin.ce], 't3r.line': pin.line };
  const have = { 't3c.stop': c.stop, 't3c.ce': c.ce, 't3c.line': c.line, 't3r.status': t.status, 't3r.ce': t.ce, 't3r.ve': t.ve, 't3r.msg': t.msg, 't3r.line': t.line };
  for (const f of Object.keys(want)) if (want[f] !== have[f]) problems.push(`${id}: ${f} is ${JSON.stringify(have[f])}, the pin says ${JSON.stringify(want[f])}`);
  const word = pin.word ?? ex?.word, owner = partOf.get(word) ?? '';
  const part = p21.has(id) && pin.ce !== 72 ? 'P2.1' : 'P2.3';
  const reason = pin.ce === 72
    ? `reserved word ${word} (${owner}; OD17, P2.3): NOT YET, compile error 72, until ${owner} builds it; pinned by t2:p23-reserved-pins` + (p21.has(id) ? ' (a P2.1 package case: was ce ' + (listedP21(id)) + ')' : '')
    : 'package case (OD7, OD13, OD15): the package registry and the package words left in P2.1, so the word is an unknown identifier at compile time; pinned by t2:p23-reserved-pins';
  ids.push(id); pins[id] = { ce: pin.ce, line: pin.line, word, ...(ex ? {} : {}), part: owner || undefined, origin: p21.has(id) ? 'P2.1' : 'P2.3' };
  if (ex) explicit[id] = { why: ex.why };
  const pkg = (k.packages ?? []).join('+') || '(none)';
  for (const tier of ['t3c', 't3r']) for (const d of diffs[tier]) {
    if (tier === 't3r' && isScreen(d.field)) {   // P3.1: a screen field of a pinned case is the pin's only when the file already had exactly that entry
      const old = carried.find((e) => e.unit === `${tier}:${id}` && e.field === d.field);
      if (!old) { byClass(id, k, tier, d); continue; }
      carriedUsed.add(old);
      if (!sameVal(old.want, d.want) || !sameVal(old.got, d.got)) { problems.push(`${id}: the carried entry for ${d.field} no longer matches (want/got changed): the pin's screen differs from what P2.3 recorded`); continue; }
      entries.push({ ...old }); continue;
    }
    entries.push({ unit: `${tier}:${id}`, field: d.field, want: d.want, got: d.got, reason, part });
    const kind = /^rows\[/.test(d.field) ? 'rows' : d.field, key = `${word}/ce${pin.ce} | ${pkg} | ${tier} ${kind}`;
    const v = ['bytecode', 'attrs', 'attrs2', 'pixels'].includes(kind) ? '(hash/hex differs)' : JSON.stringify(d.got);
    if (!classes.has(key)) classes.set(key, new Map());
    classes.get(key).set(v, (classes.get(key).get(v) ?? 0) + 1);
  }
}
if (!only) for (const e of carried) if (!carriedUsed.has(e)) problems.push(`${e.unit} ${e.field}: a carried entry that no run met`);
if (!only) for (const id of p21) if (!cases.some((k) => `${k.set}:${k.id}` === id)) problems.push(`${id}: in the P2.1 list, not in cases.json`);
function listedP21(id) { return JSON.parse(txt('tools/p21-package-cases.json')).pins[id]?.ce; }

const byCe = (ce) => ids.filter((i) => pins[i].ce === ce).length;
console.log(`cases run: ${got.size}; pinned: ${ids.length} (ce 72 x${byCe(72)}, 2 x${byCe(2)}, 32 x${byCe(32)}, 64 x${byCe(64)}; P2.1 package cases ${ids.filter((i) => p21.has(i)).length}, new at P2.3 ${ids.filter((i) => !p21.has(i)).length}); mention a reserved word and stay equal: ${staysEqual.length}; entries: ${entries.length} (t3c ${entries.filter((e) => e.unit.startsWith('t3c:')).length}, t3r ${entries.filter((e) => e.unit.startsWith('t3r:')).length})`);
console.log('P3.1 classes (entries): ' + CLASSES.map((c) => `${c.id} ${c.name} ${classCount[c.id]}`).join(', ') + `; cases with a class entry: ${new Set(entries.filter((e) => e.class).map((e) => e.unit.slice(4))).size}`);
console.log('classes (word/ce | package | tier field -> distinct got values with counts):');
for (const [key, m] of [...classes].sort()) {
  const vals = [...m].sort((a, b) => b[1] - a[1]);
  console.log(`  ${key}: ` + vals.slice(0, 4).map(([v, n]) => `${v.length > 50 ? v.slice(0, 47) + '...' : v} x${n}`).join('; ') + (vals.length > 4 ? `; +${vals.length - 4} more` : ''));
}
console.log('cases new at P2.3 (outside the 57): ' + ids.filter((i) => !p21.has(i)).map((i) => `${i} (${pins[i].word} ce ${pins[i].ce} line ${pins[i].line})`).join(', '));
console.log('P2.1 cases that stay at their P2.1 error: ' + ids.filter((i) => p21.has(i) && pins[i].ce !== 72).map((i) => `${i} (${pins[i].word} ce ${pins[i].ce})`).join(', '));
console.log('mention a reserved word and stay equal: ' + staysEqual.join(', '));
if (problems.length) { console.error(`REFUSED: ${problems.length} problem(s)`); for (const p of problems.slice(0, argv.includes('--all-problems') ? Infinity : 25)) console.error('  ' + p); process.exit(1); }
const text = '[\n' + entries.map((e) => JSON.stringify(e)).join(',\n') + '\n]\n';
const pinsText = JSON.stringify({
  note: 'GENERATED by tools/gen-expected-diffs.mjs (P2.3): do not edit. The cases that expected_diffs.json excuses because a word is reserved (NOT YET, ce 72) or is a P2.1 package word (ce 2, 32, 64). ONE source of pins: it supersedes the pins of tools/p21-package-cases.json (kept for its ids only). pins[id] = { ce, line (0-based program line), word (the earliest error word), part (the part that builds it), origin (P2.1 or P2.3) }. The rule is `pinRule` in tests/t2/p23-reserved-pins.mjs (earliest error line); `explicit` lists the ids the rule cannot decide, each with a reason (none at P2.3). stays_equal: cases that mention a reserved word and are unchanged.',
  ids, pins, explicit, stays_equal: staysEqual,
}, null, 1) + '\n';
if (check) {
  const same = (f, t) => existsSync(resolve(LN, f)) && readFileSync(resolve(LN, f), 'utf8') === t;
  const ok = same(outFile, text) && same(pinsFile, pinsText);
  console.log(ok ? `${outFile} and ${pinsFile}: identical to what this run generates` : `${outFile} or ${pinsFile}: DIFFERS from what this run generates`);
  process.exit(ok ? 0 : 1);
}
writeFileSync(resolve(LN, outFile), text);
writeFileSync(resolve(LN, pinsFile), pinsText);
console.log(`wrote ${outFile}: ${entries.length} entries; ${pinsFile}: ${ids.length} ids`);
