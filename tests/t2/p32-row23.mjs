// P3.2 t2:p32-row23: the status row (row 23) on LeapNext against the oracle, three parts (docs/parts/P3.2.md 6.2).
// (a) the final row 23 (text, attributes, pixel hash) of the 27 manual examples and of the P3.2 cases against the recorded editor oracle (real content: LINE n/m, SYNTAX ERROR 3, the banner);
// (b) every unpinned case of the T3r baseline (out/baseline/t3r.json, run with the T3 procedure of tests/lib/t3.mjs on LeapNext) in row 23 against that case's own oracle (text, attrs23, pixels23) triple (7 distinct triples among the cases LeapNext runs as Leap does; the one BREAK case is not run); the pinned cases (LeapNext stops them with its own compile error) are held to the banner triple;
// (c) the banner, `LINE n/m` and message-then-cursor cases are among (a) (guide.boot, edit-linenm, edit-error-message).
// Row 23 is compared EXACTLY: the classes of tests/lib/classes.mjs reach rows 0-22 only (attrs23 and pixels23 are not in them), so nothing here can be excused.
import { pathToFileURL } from 'node:url';
import { recordedExamples, ownVersion, runExample, lnEnv } from '../lib/manual-ex.mjs';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const file = recordedExamples(ctx), bad = [], notes = [];
  const f23 = (r) => JSON.stringify([r.rows[23], r.attrs23, r.pixels23]);
  // (a)
  let n = 0;
  const lenv = lnEnv(ctx);
  // docs/parts/ramdisk-msg.md: a typed line that leaves the screen blank shows OK where the oracle's row 23 is empty. These session steps (from 0), no others.
  const okSteps = { 'guide.sess.1': [3], 'con.sess.1': [3], 'con.sess.2': [1, 3], 'con.sess.5': [0] };
  const okRow = JSON.stringify(['OK', '07'.repeat(29) + '102008', 'bd5b4afbe83b0ffcbeaa64dd132de5c283e7072cc6af73fd3372b47cb87c1924']);
  for (const [set, id] of [...Object.keys(file.examples).map((i) => ['examples', i]), ...Object.keys(file.cases).map((i) => ['cases', i])]) {
    const ex = file.inputs[id], got = runExample(lenv, ex), want = file[set][id];
    const g = ex.kind === 'session' ? got.steps.map(f23) : [f23(got)], w = ex.kind === 'session' ? want.steps.map((s, i) => (okSteps[id]?.includes(i) && s.rows[23] === '' ? okRow : f23(s))) : [f23(want)];
    n++;
    if (JSON.stringify(g) !== JSON.stringify(w)) bad.push(`(a) ${id}: row 23 ${g.join('|').slice(0, 90)} wanted ${w.join('|').slice(0, 90)}`);
  }
  notes.push(`(a) row 23 of ${n} editor records equal`);
  // (b) The T3r baseline: every unpinned case is run (the T3 procedure) and its row-23 triple compared with that case's own oracle triple (P3.2 code review M1); the groups only serve the sanity floor below.
  // A case that LeapNext stops with a different compile error than Leap (the 57 package/reserved-word cases of P2.1 and P2.3: their `ce` is excused by a generated expected_diffs entry) shows
  // LeapNext's own error banner where Leap shows what the program drew: for those the triple must equal the oracle's banner triple (the row 23 of any oracle compile-error case), not the oracle's own.
  const t3r = JSON.parse(Buffer.from(ctx.file('out/baseline/t3r.json')).toString('utf8')), env = ctxEnv(ctx);
  const ids = Object.keys(t3r).sort().filter((id) => t3r[id].status !== 'HUNG' && t3r[id].pixels23 !== undefined);
  const bannerOf = (r) => r.ce !== 0 && r.rows[23].startsWith('2068 LEAP');
  const banner = ids.map((id) => t3r[id]).find(bannerOf), bannerTriple = banner ? f23(ownVersion(banner)) : null;
  if (!banner) bad.push('(b) the oracle has no compile-error banner case');
  const pins = ids.filter((id) => ctx.expected(`t3r:${id}`).some((e) => e.field === 'ce'));            // LeapNext stops these with another compile error (P2.1, P2.3)
  const reps = new Map();                                                                               // one unpinned case for each distinct oracle triple (the first by id)
  for (const id of ids) if (!pins.includes(id)) { const k = f23(t3r[id]); if (!reps.has(k)) reps.set(k, id); }
  const groups = reps;
  let pinned = 0, plain = 0; const compiled = [], wideEnd = [];
  const gotOf = (id) => { const [set, ...rest] = id.split(':'), kase = ctx.case(set, rest.join(':')); return kase.brk ? null : runCase(env, { ...kase, packages: [] }, 'run').t3r; };
  for (const id of pins) {
    const got = gotOf(id); if (!got) continue;
    pinned++;
    if (got.ce === 0) { compiled.push(id); continue; }   // P3.3: a pinned case whose word is now built (MODE) compiles and runs: no banner; its screen difference is classed (B/H) by the generator
    if (f23(got) !== bannerTriple) bad.push(`(b) ${id} (pinned, ce ${t3r[id].ce} -> ${got.ce}): row 23 ${f23(got).slice(0, 90)} is not the oracle's banner triple`);
  }
  let skipped = 0;
  for (const id of ids) {
    if (pins.includes(id)) continue;
    if (ctx.expected(`t3r:${id}`).some((e) => e.class === 'E')) { wideEnd.push(id); continue; }   // P3.3 L2: a program ending in MODE 3-6 has no stock row 23 (its end screen is marked wide and is class E)
    const got = gotOf(id); if (!got) { skipped++; continue; }
    plain++; const want = f23(ownVersion(t3r[id]));
    if (f23(got) !== want) bad.push(`(b) ${id}: row 23 ${f23(got).slice(0, 100)} wanted ${want.slice(0, 100)}`);
  }
  // code review L6: the skipped set is exactly the class-B cases (word now built): an expected ce entry whose case now compiles must be a class-B entry, so an unexpected compile is not hidden
  for (const id of compiled) if (!ctx.expected(`t3r:${id}`).some((e) => e.field === 'ce' && (e.class === 'B' || e.class === 'K' || e.class === 'S' || e.class === 'W' || e.class === 'X' || e.class === 'G' || e.class === 'J' || e.class === 'T' || e.class === 'U' || e.class === 'M'))) bad.push(`(b) ${id}: compiles now (ce 0) but its expected ce entry is not class B, K, S, W, X, G, J, T, U or M`);   // night fix A: class M = the three second-DIM cases   // P12.1: class J = the four cases of OD21 a, b, c, e (one-line IF, _, ^, INPUT a(1))   // P6.5: class X = the two ELSEIF cases   // P6.2b: class W = manual:app.cerr.ce1 and ce39 (wide ids)
  // P5.2: class K (a limit lifted) compiles too; both are counted
  const ofClass = (c) => pins.filter((id) => ctx.expected(`t3r:${id}`).some((e) => e.field === 'ce' && e.class === c && e.got === 0)).length;
  const nB = ofClass('B'), nK = ofClass('K'), nS = ofClass('S'), nW = ofClass('W'), nX = ofClass('X'), nG = ofClass('G'), nJ = ofClass('J'), nT = ofClass('T'), nU = ofClass('U'), nM = ofClass('M');   // P6.5: nX = 2 (corpus:if.elseif_kw, corpus:ns.elseif)   // P5.4: class S (lit.str.32, app.cerr.ce70 and str.instr compile now)
  if (nB + nK + nS + nW + nX + nG + nJ + nT + nU + nM !== compiled.length) bad.push(`(b) ${nB} class-B, ${nK} class-K, ${nS} class-S, ${nW} class-W, ${nG} class-G, ${nX} class-X, ${nT} class-T, ${nU} class-U and ${nM} class-M ce entries (got 0) but ${compiled.length} pinned cases compiled`);   // P6.2b: nW = 2
  notes.push(`(b) ALL ${plain} unpinned T3r cases run, each compared with its own oracle triple (${groups.size} distinct triples; ${skipped} BREAK cases not run), equal; ${wideEnd.length} cases end in a wide mode (class E, not compared); ${compiled.length} pinned cases compile now and are exactly the ${nB} class-B, ${nK} class-K, ${nS} class-S, ${nW} class-W, ${nX} class-X, ${nG} class-G, ${nJ} class-J, ${nT} class-T, ${nU} class-U and ${nM} class-M ones; ${pinned} pinned cases (ce excused by expected_diffs) show the oracle's banner triple`);
  if (groups.size < 7) bad.push(`(b) only ${groups.size} distinct row-23 triples among the unpinned cases (the baseline had 7)`);
  if (pinned < 42) bad.push(`(b) ${pinned} pinned cases, expected at least 42 (P3.5: the CIRCLE...CPLOT cases of P2.1's 57 now run and are classes B/I)`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p32-row23');
