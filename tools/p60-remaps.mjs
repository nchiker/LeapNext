// P6.0 window spike: remaps per compile over the T5 programs, measured on the current build (out/build), no ROM change.
//   node tools/p60-remaps.mjs            writes out/p60/remaps.json and prints a table
// Method: each program is compiled on a fresh full machine through tests/t5/bench.mjs measure() (the same timed span as T5: V2_RUN_STORED to
// V2_COMPILE_RUN.compiled). Every bus.remap() in that span is counted (PLAN 6.2's unit), and every OUT is logged by low port byte
// ($10-$17 = slot registers 0-7, $32 etc. recorded as other). A remap is attributed to the last OUT port before it.
// The banked-source and bank-table figures are MODELLED from these measured facts in docs/parts/P6.0.md; this tool only measures.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from './machine.mjs';
import * as B from '../tests/t5/bench.mjs';

const MODEL = process.argv.includes('--model');   // no simulation: read out/p60/remaps.json and compute the modelled table (docs/parts/P6.0.md section 3)
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p) => new Uint8Array(readFileSync(join(ROOT, p)));
const S = M.syms(join(ROOT, 'out/build/home.sym'));
const build = { home: rd('out/build/leapnext-0.rom'), ex: rd('out/build/leapnext-1.rom'), banks: rd('out/build/leapnext-banks.bin') };
const dir = join(ROOT, 'tests/t5/programs');
const programs = readdirSync(dir).filter((n) => n.endsWith('.json')).sort().map((n) => JSON.parse(readFileSync(join(dir, n), 'utf8')));
const TPF = B.TICKS_PER_FRAME;
// Event counts (fetches at bank 3's own routines; the command bank last written to $2F is recorded with each hit so a hit in another bank at the same address can be told apart).
const B3 = M.syms(join(ROOT, 'out/build/banks/3/bank.sym'));
const EVENTS = ['SYM_FIND', 'SYM_ADD', 'LABEL_REF', 'LABEL_DEFINE', 'EMIT_BYTE', 'CHUNK_REFILL'];
// P12.5b: CHUNK_APPEND_ONE_RECORD is bank 2's (_X, banks/ln_compcold.inc): counted only while bank 2 is shown.
const APPEND_X = M.syms(join(ROOT, 'out/build/banks/2/bank.sym')).get('CHUNK_APPEND_ONE_RECORD_X');
const CORPUS = process.argv.includes('--corpus');   // also compile the exported corpus cases (out/baseline/cases.json, set 'corpus') up to the compile end only
const out = { build: JSON.parse(readFileSync(join(ROOT, 'out/build/build.json'), 'utf8')).build_id, ticksPerFrame: TPF, programs: {} };

for (const prog of MODEL ? [] : programs) {
  const m = M.fullMachine(build);
  let count = false, last = -1, remaps = 0, outs = 0, far = 0;
  M.watchFetches(m, [S.get('FARCALL_FAR')], () => { if (count) far++; });
  const ev = {}; let sel = -1, cur = -1;   // cur = the command bank last written to $2F after $27=$32 (the gate's own writes)
  M.watchOuts(m, (port, v) => { const p = port & 0xFF; if (p === 0x27) sel = v; else if (p === 0x2F && sel === 0x32) cur = v; });
  for (const n of EVENTS) { const a = B3.get(n); M.watchFetches(m, [a], () => { if (!count) return; const b = cur; ev[n] ??= {}; ev[n][b] = (ev[n][b] ?? 0) + 1; }); }
  M.watchFetches(m, [APPEND_X], () => { if (!count || cur !== 2) return; ev.CHUNK_APPEND_ONE_RECORD ??= {}; ev.CHUNK_APPEND_ONE_RECORD[cur] = (ev.CHUNK_APPEND_ONE_RECORD[cur] ?? 0) + 1; });
  const byPort = {}, remapByPort = {}, slotVals = { 2: [], 3: [], 4: [] };
  M.watchOuts(m, (port, v) => { if (!count) return; const p = port & 0xFF; outs++; last = p; byPort[p] = (byPort[p] ?? 0) + 1; if (p >= 0x12 && p <= 0x14) slotVals[p - 0x10].push(v); });
  const orig = m.bus.remap;
  m.bus.remap = function remapCounted(...a) { if (count) { remaps++; const k = last; remapByPort[k] = (remapByPort[k] ?? 0) + 1; } return orig.apply(this, a); };
  const r = B.measure(m, (n) => S.get(n), prog, { mark: (name) => { if (name === 'compiled') count = false; else if (name === 'start') { count = true; remaps = 0; outs = 0; } } });
  if (!r.ok) { console.error(prog.id, 'FAILED', r.why); continue; }
  const bytes = prog.lines.reduce((s, l) => s + l.length + 3, 0);   // putStore record: 2-byte length + text + CR
  const hex = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => ['$' + Number(k).toString(16), v]));
  out.programs[prog.id] = { oracle: prog.oracle !== false, class: prog.class, lines: prog.lines.length, bytes, compileTicks: r.compile, compileFrames: r.compile / TPF, remaps, outs, farCalls: far, events: ev,
    outsByPort: hex(byPort), remapsByPort: hex(remapByPort), windowOuts: { s2: slotVals[2].length, s3: slotVals[3].length, s4: slotVals[4].length },
    distinctBanks: { s2: [...new Set(slotVals[2])], s3: [...new Set(slotVals[3])], s4: [...new Set(slotVals[4])] } };
  const o = out.programs[prog.id];
  console.log('   events (command bank shown: count)', JSON.stringify(ev));
  console.log(`${prog.id.padEnd(18)} lines=${String(o.lines).padStart(3)} bytes=${String(bytes).padStart(5)} compile=${o.compileFrames.toFixed(2).padStart(7)}f remaps=${String(remaps).padStart(6)} far=${far} outs=${String(outs).padStart(6)} win(s2/s3/s4)=${o.windowOuts.s2}/${o.windowOuts.s3}/${o.windowOuts.s4} byPort=${JSON.stringify(o.remapsByPort)}`);
}
if (CORPUS && !MODEL) {
  const cases = JSON.parse(readFileSync(join(ROOT, 'out/baseline/cases.json'), 'utf8')).filter((c) => c.set === 'corpus' && c.lines.length);
  const rows = []; let failed = 0;
  for (const c of cases) {
    const m = M.fullMachine(build);
    let remaps = 0, far = 0, count = false;
    M.watchFetches(m, [S.get('FARCALL_FAR')], () => { if (count) far++; });
    const orig = m.bus.remap; m.bus.remap = function (...a) { if (count) remaps++; return orig.apply(this, a); };
    try {
      B.bootTo(m, (n) => S.get(n));
      B.putStore(m, (n) => S.get(n), c.lines);
      M.callRoutine(m, S.get('V2_RUN_STORED'), { retTo: S.get('V2_COMMAND_LOOP.loop') });
      const t0 = M.ticks(m); count = true;
      const r = M.runUntil(m, [S.get('V2_COMPILE_RUN.compiled'), S.get('V2_SHOW_MESSAGE'), S.get('V2_COMMAND_LOOP.loop'), S.get('IO_READ_KEY')], { maxInstr: 60_000_000, home: true });
      count = false;
      if (r.status !== 'HIT' || r.pc !== S.get('V2_COMPILE_RUN.compiled')) { failed++; continue; }
      rows.push({ id: c.id, lines: c.lines.length, bytes: c.lines.reduce((s, l) => s + l.length + 3, 0), ticks: M.ticks(m) - t0, remaps, far });
    } catch (e) { failed++; }
  }
  const tot = rows.reduce((a, r) => ({ ticks: a.ticks + r.ticks, remaps: a.remaps + r.remaps, lines: a.lines + r.lines }), { ticks: 0, remaps: 0, lines: 0 });
  out.corpus = { cases: cases.length, compiled: rows.length, notCompiled: failed, total: { ...tot, frames: tot.ticks / TPF, remapsPerFrame: tot.remaps / (tot.ticks / TPF) },
    maxRemapsPerFrame: Math.max(...rows.map((r) => r.remaps / (r.ticks / TPF))), rows };
  console.log(`corpus: ${rows.length}/${cases.length} compiled (${failed} stopped at a message or budget), remaps/frame total ${out.corpus.total.remapsPerFrame.toFixed(2)}, worst case ${out.corpus.maxRemapsPerFrame.toFixed(2)}`);
}
mkdirSync(join(ROOT, 'out/p60'), { recursive: true });
if (!MODEL) writeFileSync(join(ROOT, 'out/p60/remaps.json'), JSON.stringify(out, null, 1) + '\n');
else {
  // ---- the model (every constant below is an estimate, marked in the note) ----
  const meas = JSON.parse(readFileSync(join(ROOT, 'out/p60/remaps.json'), 'utf8'));
  const leap = JSON.parse(readFileSync(join(ROOT, 'out/speed/leap.json'), 'utf8')).records;
  const MISS = 99;                                   // T per mapper miss [PLAN 1.5 / P4.3 note 2.4, measured there]
  const REFILL_OVH = [102, 202];                     // T per source line beyond its 2 misses: save B, restore B, chain step (estimate; the P6 first-question range 300-400 T a line less 198)
  const ACC_OVH = 40;                                // T per table access beyond its 4 misses: shadow compare and save (estimate)
  const sum = (o) => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
  const rows = {}; let totLeap = 0;
  for (const prog of programs.filter((q) => q.oracle !== false)) {
    const m = meas.programs[prog.id], e = m.events;
    const lines = sum(e.CHUNK_APPEND_ONE_RECORD);   // records appended = source lines read
    const refills = sum(e.CHUNK_REFILL);
    const tableAcc = sum(e.SYM_FIND) + sum(e.SYM_ADD) + sum(e.LABEL_REF) + sum(e.LABEL_DEFINE);
    const openers = prog.lines.filter((l) => /^\s*(FOR\b|PROC\b|WHILE\b|REPEAT\b|IF\b.*\bTHEN\s*$)/i.test(l)).length;
    const stackAcc = 2 * openers;                    // one push and one pop a construct (estimate: the compile stack may be touched more often)
    const srcRemaps = 2 * lines;
    const tabRemapsNoLever = 4 * (tableAcc + stackAcc);   // map the pair, use, put the source/other window back: 2 slots x 2
    const t1 = [0, 1].map((i) => srcRemaps * MISS + lines * REFILL_OVH[i]);       // source only, [low, high]
    const t2 = tabRemapsNoLever * MISS + (tableAcc + stackAcc) * ACC_OVH;          // tables, no lever
    const L = leap[prog.id].compile, pt = L / 100;
    rows[prog.id] = { lines, bytes: m.bytes, remapsNow: m.remaps, frames: m.compileFrames, ticksNow: m.compileTicks, refillCalls: refills, tableAcc, stackAcc, srcRemaps, tabRemapsNoLever,
      remapsBanked: m.remaps + srcRemaps, remapsBankedTables: m.remaps + srcRemaps + tabRemapsNoLever,
      addT: { src: t1, tables: t2 }, pts: { src: t1.map((x) => x / pt), tables: t2 / pt }, leapCompile: L };
    const addTot = t1[1] + t2, fr = (m.compileTicks + addTot) / TPF;
    rows[prog.id].perFrame = { now: m.remaps / m.compileFrames, banked: (m.remaps + srcRemaps) / ((m.compileTicks + t1[1]) / TPF), bankedTables: (m.remaps + srcRemaps + tabRemapsNoLever) / fr };
    totLeap += L;
  }
  const ids = Object.keys(rows), tot = (f) => ids.reduce((a, id) => a + f(rows[id]), 0);
  const sumPts = { src: [0, 1].map((i) => tot((r) => r.addT.src[i]) / (totLeap / 100)), tables: tot((r) => r.addT.tables) / (totLeap / 100) };
  const mean = (k) => ids.reduce((a, id) => a + rows[id].perFrame[k], 0) / ids.length;
  const pooled = (k) => { const R = tot((r) => (k === 'now' ? r.remapsNow : k === 'banked' ? r.remapsBanked : r.remapsBankedTables)); const T = tot((r) => r.ticksNow + (k === 'now' ? 0 : r.addT.src[1] + (k === 'banked' ? 0 : r.addT.tables))); return R / (T / TPF); };
  const c = meas.corpus, ratioMax = Math.max(...ids.map((id) => (rows[id].tableAcc + rows[id].stackAcc) / rows[id].lines));
  const corp = { lines: c.total.lines, remapsNow: c.total.remaps, frames: c.total.frames,
    banked: (c.total.remaps + 2 * c.total.lines) / ((c.total.ticks + c.total.lines * (2 * MISS + REFILL_OVH[1])) / TPF),
    bankedTablesUpper: (c.total.remaps + 2 * c.total.lines + 4 * ratioMax * c.total.lines) / ((c.total.ticks + c.total.lines * (2 * MISS + REFILL_OVH[1]) + ratioMax * c.total.lines * (4 * MISS + ACC_OVH)) / TPF), ratioMax };
  const model = { constants: { MISS, REFILL_OVH, ACC_OVH, TPF }, rows, leapCompileSum: totLeap, sumPts,
    meanPerFrame: { now: mean('now'), banked: mean('banked'), bankedTables: mean('bankedTables') }, pooledPerFrame: { now: pooled('now'), banked: pooled('banked'), bankedTables: pooled('bankedTables') }, corpus: corp };
  writeFileSync(join(ROOT, 'out/p60/model.json'), JSON.stringify(model, null, 1) + '\n');
  console.log('| program | lines | bytes | frames | remaps now | /frame now | table+stack acc | remaps banked src | remaps +tables | /frame +tables | src pts (lo-hi) | tables pts |');
  for (const id of ids) { const r = rows[id]; console.log(`| ${id} | ${r.lines} | ${r.bytes} | ${r.frames.toFixed(2)} | ${r.remapsNow} | ${r.perFrame.now.toFixed(1)} | ${r.tableAcc}+${r.stackAcc} | ${r.remapsBanked} | ${r.remapsBankedTables} | ${r.perFrame.bankedTables.toFixed(1)} | ${r.pts.src[0].toFixed(3)}-${r.pts.src[1].toFixed(3)} | ${r.pts.tables.toFixed(3)} |`); }
  console.log(JSON.stringify({ sumPts, meanPerFrame: model.meanPerFrame, pooledPerFrame: model.pooledPerFrame, corpus: corp, compileLong: { src: rows['compile-long'].pts.src, tables: rows['compile-long'].pts.tables } }, null, 1));
}
