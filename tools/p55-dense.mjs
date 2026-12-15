// P5.5: the dense accuracy sweep of the bank-1 number functions, on the bit-exact model (tools/p55-model.mjs). The Z80 equals the model in all
// 5 bytes (tests/lib/p55.mjs accuracyUnit checks that on a sample and on the pinned inputs below), so this sweep is evidence for the Z80.
//   node tools/p55-dense.mjs --band FN EXP [LO HI]   exhaustive: every positive float of one binade (exponent byte EXP; 128 = [0.5,1)), or only mantissa LO..HI-1 (32-bit, default 2^31..2^32-1),
//        on 8 workers with a progress line per ~2^26 floats; exit 1 if any is over 1e-9 or an error is raised where the host is in range. FN: EXP LN ASN ACS ATN.
//   node tools/p55-dense.mjs [--n 12000000] [--write]    --write: record the worst inputs in tests/lib/p55-worst.json (pinned by the T2 unit)
// Per function at least N points: uniform and log-uniform draws over the reduced ranges, plus every float within +/-2^16 ulp of each branch point.
// Tolerance: relative error against the host's double (on the argument actually held, as float5) at most 1e-9; exact zeros where the result is a root.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as M from './p55-model.mjs';

const LIMIT = 1e-9;
let seed = 0;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const u = () => rnd() + rnd() / 4294967296;
const U = (a, b) => () => a + (b - a) * u();
const LU = (a, b) => () => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * u());
const sg = (g) => () => (rnd() < 0.5 ? -1 : 1) * g();
const F = (v) => M.fromDouble(v);
const ulps = (v, j) => { const t = F(v); return M.fromDouble(M.toDouble(t) + j * 2 ** (t[1] - 128 - 32)); };   // j ulps from v
// the segments: [function index, label, generator of float triples, count (relative weight)]
const segs = (n) => {
  const S = [];
  const add = (idx, label, g, w) => S.push({ idx, label, n: Math.round(n * w), g });
  add(34, 'x -88.7..88', () => F(U(-88.7, 88.0)()), 0.4);
  add(34, 'x -1..1', () => F(U(-1, 1)()), 0.2);
  add(34, 'tiny', () => F(sg(LU(1e-12, 1e-2))()), 0.2);
  add(34, 'wide', () => F(sg(U(0, 128))()), 0.2);
  add(35, 'wide', () => [0, 1 + Math.floor(rnd() * 255), 2147483648 + Math.floor(rnd() * 2147483648)], 0.35);
  add(35, 'm 0.707..1.414', () => F(U(0.7071, 1.4143)()), 0.35);
  add(35, 'near 1', () => F(1 + sg(LU(1e-9, 1e-1))()), 0.15);
  add(35, 'x 0.5..4', () => F(U(0.5, 4)()), 0.15);
  add(36, '0..1', () => F(U(0, 1)()), 0.4);
  add(36, '-1..0', () => F(U(-1, 0)()), 0.05);
  add(36, 'near 1', () => F(1 - LU(1e-9, 0.3)()), 0.25);
  add(36, 'tiny', () => F(sg(LU(1e-30, 1e-3))()), 0.15);
  add(36, '0.4..0.8', () => F(U(0.4, 0.8)()), 0.15);
  add(37, '-1..1', () => F(U(-1, 1)()), 0.5);
  add(37, 'near 1', () => F(1 - LU(1e-9, 0.3)()), 0.15);
  add(37, 'near -1', () => F(-1 + LU(1e-9, 0.3)()), 0.15);
  add(37, 'tiny', () => F(sg(LU(1e-30, 1e-3))()), 0.2);
  add(38, '0..1', () => F(U(0, 1)()), 0.3);
  add(38, 'wide', () => F(sg(LU(1e-38, 1.7e38))()), 0.3);
  add(38, '1..8', () => F(U(1, 8)()), 0.15);
  add(38, '0.3..0.6', () => F(U(0.3, 0.6)()), 0.15);
  add(38, 'tiny', () => F(sg(LU(1e-38, 1e-4))()), 0.1);
  return S;
};
// the branch points: every float within +/-2^16 ulp (65,536 each side; every 4th beyond 2^10 ulp to stay quick), per function
const L2 = Math.LN2;
const branches = {
  34: [0, 0.5 * L2, -0.5 * L2, 1.5 * L2, -1.5 * L2, 10.5 * L2, -10.5 * L2, 63.5 * L2, -63.5 * L2, 126.5 * L2, 87.5 * L2, -127.5 * L2, 1, -1, 88.0297, -88.72],
  35: [1, 0.5, 2, 0.70703125, 1.4140625, 4, 0.25, 1 + 2 ** -10],
  36: [0.6015625, 0.5, 2 ** -18, 1, 0.25, 0.7071067811865476, 0.7, 0.75, 0.8],
  37: [0, 0.6015625, 0.5, -0.5, 1, -1, 0.25],
  38: [0.4140625, 1 / 0.4140625, 1, 2, 0.5, 2.414213562373095, 0.25],
};
function* branchPoints(idx) {
  for (const b of branches[idx]) {
    for (let j = -65536; j <= 65536; j += Math.abs(j) < 1024 ? 1 : 3) { try { yield ulps(b, j); } catch { /* range */ } }
    if (idx === 36 || idx === 37 || idx === 38) for (let j = -65536; j <= 65536; j += Math.abs(j) < 1024 ? 1 : 3) { try { yield M.neg(ulps(b, j)); } catch { /* range */ } }
  }
}
function work(idx, label, count, seedIn) {
  seed = seedIn;
  const g = label === 'branch' ? branchPoints(idx) : segs(workerData.n).find((s) => s.idx === idx && s.label === label).g;
  let worst = 0, wx = null, bad = 0, n = 0, errs = 0; const top = [];
  const note = (x, e) => { top.push([e, x]); if (top.length > 400) { top.sort((a, b) => b[0] - a[0]); top.length = 40; } };
  for (let i = 0; label === 'branch' || i < count; i++) {
    let x;
    if (label === 'branch') { const r = g.next(); if (r.done) break; x = r.value; } else x = g();
    if (x[1] === 0 || x[1] > 255) continue;
    const got = M.runT(idx, x); n++;
    if (got === null) {                                             // an error: only where the host's value is out of range
      errs++; const xv = M.toDouble(x), want = M.REF[idx](xv);
      const ok = idx === 34 ? want >= 1.7e38 * 0.999999 : (idx === 35 ? xv <= 0 : Math.abs(xv) > 1);
      if (!ok) bad++;
      continue;
    }
    if (idx === 34 && got[1] === 0 && M.REF[34](M.toDouble(x)) < 2 ** -128 * 1.000001) continue;   // underflow gives 0 (the calculator's rule)
    const e = M.relErr(idx, x, got);
    if (e > worst) { worst = e; wx = x; }
    if (e > LIMIT) bad++;
    if (e > 5e-10) note(x, e);
  }
  top.sort((a, b) => b[0] - a[0]);
  return { idx, label, n, worst, wx, bad, errs, top: top.slice(0, 40) };
}
function bandWork(idx, e, lo, hi, id) {      // every mantissa lo..hi-1 of one positive binade
  let worst = 0, wx = null, bad = 0, n = 0, errs = 0, last = 0;
  for (let m = lo; m < hi; m++) {
    const x = [0, e, m]; const got = M.runT(idx, x); n++;
    if (got === null) { errs++; const xv = M.toDouble(x), want = M.REF[idx](xv); const ok = idx === 34 ? want >= 1.7e38 * 0.999999 : (idx === 35 ? xv <= 0 : Math.abs(xv) > 1); if (!ok) bad++; continue; }
    if (idx === 34 && got[1] === 0 && M.REF[34](M.toDouble(x)) < 2 ** -128 * 1.000001) continue;
    const r = M.relErr(idx, x, got);
    if (r > worst) { worst = r; wx = x; }
    if (r > LIMIT) bad++;
    if (n - last >= 4194304) { last = n; parentPort.postMessage({ progress: true, id, n, worst, bad }); }
  }
  return { band: true, id, n, worst, wx, bad, errs };
}
if (!isMainThread && workerData.band) { const b = workerData.band; parentPort.postMessage(bandWork(b.idx, b.e, b.lo, b.hi, b.id)); }
else if (!isMainThread) { parentPort.postMessage(work(workerData.idx, workerData.label, workerData.count, workerData.seed)); }
else if (process.argv.includes('--band')) {
  const i = process.argv.indexOf('--band'), fn = process.argv[i + 1], e = +process.argv[i + 2];
  const idx = +Object.keys(M.NAMES).find((k) => M.NAMES[k] === fn);
  if (!idx) { console.error('FN must be one of EXP LN ASN ACS ATN'); process.exit(2); }
  const lo = process.argv[i + 3] && !process.argv[i + 3].startsWith('--') ? +process.argv[i + 3] : 2 ** 31, hi = process.argv[i + 4] && !process.argv[i + 4].startsWith('--') ? +process.argv[i + 4] : 2 ** 32;
  const W = 8, step = Math.ceil((hi - lo) / W), total = hi - lo, prog = new Array(W).fill(0), t0 = Date.now(); let done = 0, worst = 0, wx = null, bad = 0, n = 0, errs = 0, shown = 0;
  console.log(`${fn} exponent byte ${e}: ${total} floats on ${W} workers`);
  for (let k = 0; k < W; k++) {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { band: { idx, e, lo: lo + k * step, hi: Math.min(hi, lo + (k + 1) * step), id: k } } });
    w.on('message', (r) => {
      if (r.progress) { prog[r.id] = r.n; const s = prog.reduce((a, b) => a + b, 0); if (s - shown >= 2 ** 26) { shown = s; console.log(`progress ${(100 * s / total).toFixed(1)}% ${s} floats, ${Math.round((Date.now() - t0) / 1000)} s`); } return; }
      n += r.n; bad += r.bad; errs += r.errs; if (r.worst > worst) { worst = r.worst; wx = r.wx; }
    });
    w.on('error', (er) => { console.error(er); process.exit(2); });
    w.on('exit', () => { if (++done === W) { console.log(`${fn} binade e=${e}: floats ${n} (expected ${total}), worst ${worst.toExponential(4)} at ${wx ? M.toDouble(wx) : '-'}, errors ${errs}, over 1e-9: ${bad}, ${Math.round((Date.now() - t0) / 1000)} s`); process.exit(bad || n !== total ? 1 : 0); } });
  }
}
else {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const N = +arg('--n', 12000000), jobs = [];
  for (const s of segs(N)) jobs.push({ idx: s.idx, label: s.label, count: s.n });
  for (const idx of [34, 35, 36, 37, 38]) jobs.push({ idx, label: 'branch', count: 0 });
  const results = []; let next = 0, running = 0;
  const start = () => {
    while (running < 8 && next < jobs.length) {
      const j = jobs[next++]; running++;
      const w = new Worker(fileURLToPath(import.meta.url), { workerData: { ...j, n: N, seed: 100003 * (next + 7) } });
      w.on('message', (r) => results.push(r)); w.on('error', (e) => { console.error(e); process.exit(2); });
      w.on('exit', () => { running--; if (next < jobs.length) start(); else if (running === 0) finish(); });
    }
  };
  const hexb = (x) => M.pack(x).map((b) => b.toString(16).padStart(2, '0')).join('');
  function finish() {
    const pin = {}; let fail = false;
    for (const idx of [34, 35, 36, 37, 38]) {
      const rs = results.filter((r) => r.idx === idx); const all = rs.flatMap((r) => r.top).sort((a, b) => b[0] - a[0]);
      const n = rs.reduce((a, r) => a + r.n, 0), bad = rs.reduce((a, r) => a + r.bad, 0), w = Math.max(...rs.map((r) => r.worst));
      const wr = rs.find((r) => r.worst === w);
      console.log(M.NAMES[idx].padEnd(4), 'points', String(n).padStart(9), 'worst', w.toExponential(3), 'at', M.toDouble(wr.wx), `(${wr.label})`, 'over 1e-9:', bad);
      for (const r of rs) console.log('    ', r.label.padEnd(14), 'n', String(r.n).padStart(9), 'worst', r.worst.toExponential(3), r.errs ? `errors ${r.errs}` : '');
      if (bad || w > LIMIT) fail = true;
      const seen = new Set(); pin[M.NAMES[idx]] = { points: n, worst: w, top: [] };
      for (const [e, x] of all) { const h = hexb(x); if (seen.has(h)) continue; seen.add(h); pin[M.NAMES[idx]].top.push({ x: h, rel: e }); if (pin[M.NAMES[idx]].top.length >= 12) break; }
    }
    if (process.argv.includes('--write')) {
      try { const old = JSON.parse(readFileSync(fileURLToPath(new URL('../tests/lib/p55-worst.json', import.meta.url)), 'utf8')); for (const k of Object.keys(pin)) if (old.pins[k]?.found) pin[k].found = old.pins[k].found; } catch { /* no earlier file */ }   // keep the inputs found by the code review and the exhaustive bands
      writeFileSync(fileURLToPath(new URL('../tests/lib/p55-worst.json', import.meta.url)), JSON.stringify({ limit: LIMIT, th: M.ASN_TH, pins: pin }, null, 1) + '\n'); console.log('wrote tests/lib/p55-worst.json'); }
    process.exit(fail ? 1 : 0);
  }
  start();
}
