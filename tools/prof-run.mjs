// P6.2b stage B (D-W2 / review H2): the RUN-phase twin of tools/prof-compile.mjs (a copy with the phase test inverted): per-PC ticks of the run phase of a T5 program, and a two-build diff. Usage: node tools/prof-run.mjs --base <dirA> --new <dirB> --program sum
//   node tools/prof-compile.mjs [--build out/build] [--program compile-long|sum|<id>] [--top 40] [--out file]
//   node tools/prof-compile.mjs --base <dirA> --new <dirB> [--program ...] [--top 40] [--out file]
//   node tools/prof-compile.mjs --selftest
// A build dir holds leapnext-0.rom, leapnext-1.rom, leapnext-banks.bin, home.sym, home.lst, exrom.lst, banks/N/bank.lst (what tools/build.mjs writes).
// `--program sum` is compile-sum of the speed table: every oracle program's compile phase, added up.
// The wrapper on m.stepInstruction is the one of tools/census-profile.mjs (the compile phase is between the marks 'start' and 'compiled' of B.measure); it also
// reads the bus tick counter (tools/machine.mjs `ticks`; 8 ticks to a T-state) around each instruction, so a PC's cost is measured, not counted.
// Tick-neutral control (a STOP with exit 2 on any difference): the wrapped run's compile ticks, total instructions and run ticks equal an unwrapped B.measure on a
// fresh machine of the same build; the per-instruction ticks add up to the compile ticks; and where a tests/t5/ref-p*.json has the build's id, they equal its record.
// Read-only: nothing is written to the build dir (`--out` writes the report text where you say).
// The diff keys a PC as region : nearest label (.locals kept) + offset, so code that moved with its label is still the same line.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as M from './machine.mjs';
import * as B from '../tests/t5/bench.mjs';
import * as C from '../tests/t5/core.mjs';
import { parseLst } from './census.mjs';

const LN = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REG = ['slot0', 'chunk1', 'bank0', 'bank1', 'bank2', 'bank3', 'bank4', 'bank5', 'bank6', 'bank7', 'EXROM', 'ram'];
const hex = (n) => '$' + n.toString(16).toUpperCase().padStart(4, '0');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const stop = (msg) => { console.error('prof-compile: STOP: ' + msg); process.exit(2); };

// ---------------------------------------------------------------- the build and its names
export function loadBuild(dir) {
  dir = resolve(LN, dir);
  const rd = (p) => new Uint8Array(readFileSync(join(dir, p)));
  for (const f of ['leapnext-0.rom', 'leapnext-1.rom', 'leapnext-banks.bin', 'home.sym', 'home.lst']) if (!existsSync(join(dir, f))) stop(`${dir}/${f} is missing (node tools/build.mjs)`);
  const build = { dir, home: rd('leapnext-0.rom'), ex: rd('leapnext-1.rom'), banks: rd('leapnext-banks.bin') };
  build.id = sha(build.home).slice(0, 12);
  build.sym = M.syms(join(dir, 'home.sym'));
  // listings -> per region sorted [addr, parent, fine] and a text map
  const tab = new Map(REG.map((r) => [r, []])), text = new Map();
  const image = (id, lstPath) => {
    if (!existsSync(lstPath)) return;
    let parent = null;
    for (const l of parseLst(readFileSync(lstPath, 'utf8'))) {
      if (l.skipped) continue;
      const reg = id === 'home' ? (l.addr < 0x2000 ? 'slot0' : l.addr < 0x4000 ? 'chunk1' : null) : id === 'exrom' ? (l.addr >= 0xC000 && l.addr < 0xE000 ? 'EXROM' : null) : (l.addr >= 0x2000 && l.addr < 0x4000 ? id : null);
      if (!reg) continue;
      if (l.bytes.length && l.mn) text.set(`${reg}|${l.addr}`, `${l.mn} ${l.operand ?? ''}`.trim());
      if (l.label === null || ['EQU', 'DEFL', '=', 'DEFS', 'DS'].includes(l.mn)) continue;
      if (l.label.startsWith('.')) { tab.get(reg).push([l.addr, parent ?? '?', (parent ?? '?') + l.label]); continue; }
      parent = l.label; tab.get(reg).push([l.addr, parent, parent]);
    }
  };
  image('home', join(dir, 'home.lst')); image('exrom', join(dir, 'exrom.lst'));
  const bdir = join(dir, 'banks');
  if (existsSync(bdir)) for (const n of readdirSync(bdir)) image(`bank${n}`, join(bdir, n, 'bank.lst'));
  for (const a of [0x08, 0x10, 0x18, 0x20, 0x28, 0x30]) { const n = `RST $${a.toString(16).toUpperCase().padStart(2, '0')} stub`; tab.get('slot0').push([a, n, n]); }
  tab.get('slot0').push([0x38, 'IM1 vector $0038', 'IM1 vector $0038'], [0x66, 'NMI vector $0066', 'NMI vector $0066']);
  for (const v of tab.values()) v.sort((a, b) => a[0] - b[0]);
  build.tab = tab; build.text = text;
  return build;
}
function nameAt(build, reg, pc) {   // -> { parent, fine }
  const v = build.tab.get(reg) ?? [];
  let lo = 0, hi = v.length - 1, best = null;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (v[mid][0] <= pc) { best = v[mid]; lo = mid + 1; } else hi = mid - 1; }
  if (!best) { const n = hex(pc); return { parent: n, fine: n, off: 0 }; }
  return { parent: best[1], fine: best[2], off: pc - best[0] };
}

// ---------------------------------------------------------------- one run
function runWrapped(build, prog) {
  const m = M.fullMachine({ home: build.home, ex: build.ex, banks: build.banks, speed: 1 }), st = m.cpu.state, ram = m.memory.ram;
  const S = (n) => build.sym.get(n), GATE_SHOWN = S('GATE_SHOWN');
  const regionIdx = (pc) => (pc < 0x2000 ? 0 : pc < 0x4000 ? (ram[GATE_SHOWN] === 0xFF ? 1 : 2 + (ram[GATE_SHOWN] & 7)) : pc >= 0xC000 && pc < 0xE000 ? 10 : 11);
  const hotN = REG.map(() => null), hotT = REG.map(() => null);
  let count = false, phase = 0, instrAll = 0, instrC = 0, ticksC = 0;
  const step0 = m.stepInstruction;
  m.stepInstruction = function profiled() {
    if (!count) { step0(); return; }
    const pc0 = st.pc, r0 = regionIdx(pc0), t0 = M.ticks(m);
    step0();
    const dt = M.ticks(m) - t0;
    instrAll++;
    if (phase !== 1) return;
    (hotN[r0] ?? (hotN[r0] = new Uint32Array(65536)))[pc0]++;
    (hotT[r0] ?? (hotT[r0] = new Float64Array(65536)))[pc0] += dt;
    instrC++; ticksC += dt;
  };
  const r = B.measure(m, S, prog, { mark: (name) => { if (name === 'start') { count = true; phase = 0; } else if (name === 'compiled') phase = 1; else if (name === 'end') count = false; } });
  if (!r.ok) stop(`${prog.id}: ${r.why}`);
  return { compile: r.compile, run: r.run, instr: r.instr, instrAll, instrC, ticksC, hotN, hotT };
}
function runPlain(build, prog) {
  const m = M.fullMachine({ home: build.home, ex: build.ex, banks: build.banks, speed: 1 });
  const r = B.measure(m, (n) => build.sym.get(n), prog);
  if (!r.ok) stop(`${prog.id} (unwrapped): ${r.why}`);
  return r;
}
function refFor(build) {   // the reference files whose build id is this build's
  const out = [];
  const dir = join(LN, 'tests/t5');
  for (const f of readdirSync(dir)) if (/^ref-p.*\.json$/.test(f)) { const j = JSON.parse(readFileSync(join(dir, f), 'utf8')); if (j.build === build.id) out.push({ file: `tests/t5/${f}`, records: j.records }); }
  return out;
}

// Profile a build over a program list (control included) -> { build, programs: [ids], compile, instr, routines: Map, pcs: Map, control: [lines] }
export function profile(build, progs) {
  const refs = refFor(build), control = [];
  const res = { build, ids: progs.map((p) => p.id), compile: 0, instr: 0, routines: new Map(), pcs: new Map(), control };
  for (const prog of progs) {
    const w = runWrapped(build, prog), p = runPlain(build, prog);
    const bad = [];
    if (w.compile !== p.compile) bad.push(`compile ticks ${w.compile} vs unwrapped ${p.compile}`);
    if (w.run !== p.run) bad.push(`run ticks ${w.run} vs unwrapped ${p.run}`);
    if (w.instrAll !== p.instr) bad.push(`instructions ${w.instrAll} vs unwrapped ${p.instr}`);
    if (w.ticksC !== w.run) bad.push(`per-instruction ticks add up to ${w.ticksC}, compile ticks are ${w.compile}`);
    for (const rf of refs) { const rec = rf.records[prog.id]; if (rec && (rec.run !== w.run || rec.instr !== w.instrAll)) bad.push(`${rf.file}: compile/instr ${rec.compile}/${rec.instr} vs ${w.compile}/${w.instrAll}`); }
    if (bad.length) stop(`control failed for ${prog.id} on build ${build.id}: ${bad.join('; ')}`);
    control.push(`${prog.id}: compile ${w.compile} ticks, ${w.instrC} compile instr (${w.instrAll} total) = unwrapped; ticks add up${refs.length ? `; = ${refs.map((r) => r.file).join(', ')}` : '; no ref file has this build id'}`);
    res.compile += w.run; res.instr += w.instrC;
    w.hotN.forEach((arr, ri) => {
      if (!arr) return;
      for (let pc = 0; pc < 65536; pc++) {
        if (!arr[pc]) continue;
        const reg = REG[ri], nm = nameAt(build, reg, pc), n = arr[pc], t = w.hotT[ri][pc];
        const rk = `${reg}|${nm.parent}`, pk = `${reg}|${nm.fine}+${nm.off}`;
        const re = res.routines.get(rk) ?? { reg, name: nm.parent, n: 0, t: 0 }; re.n += n; re.t += t; res.routines.set(rk, re);
        const pe = res.pcs.get(pk) ?? { reg, name: `${nm.fine}+${nm.off}`, pc, src: build.text.get(`${reg}|${pc}`) ?? '', n: 0, t: 0 }; pe.n += n; pe.t += t; res.pcs.set(pk, pe);
      }
    });
  }
  if (res.instr === 0) stop('no compile instruction was counted');
  return res;
}

// ---------------------------------------------------------------- reports
const pad = (s, w) => String(s).padEnd(w), num = (n) => String(n).padStart(11), sgn = (n) => (n > 0 ? '+' : '') + n;
export function reportOne(p, top) {
  const L = [`Build ${p.build.id} (${p.build.dir}); programs: ${p.ids.join(', ')}; run phase only, SPEED 1.`, `Total: ${p.compile} ticks, ${p.instr} instructions.`, 'Control: ' + p.control.join(' | '), ''];
  const rt = [...p.routines.values()].sort((a, b) => b.t - a.t);
  L.push(`Routines (top ${top} of ${rt.length}, by ticks; .locals folded)`, `${pad('region', 8)} ${pad('routine', 34)} ${num('instr')} ${num('ticks')}  % ticks`);
  for (const r of rt.slice(0, top)) L.push(`${pad(r.reg, 8)} ${pad(r.name, 34)} ${num(r.n)} ${num(r.t)}  ${(r.t / p.compile * 100).toFixed(2)}`);
  const pt = [...p.pcs.values()].sort((a, b) => b.t - a.t);
  L.push('', `PCs (top ${top} of ${pt.length}, by ticks)`, `${pad('region', 8)} ${pad('label+off', 40)} ${pad('addr', 6)} ${pad('instruction', 24)} ${num('instr')} ${num('ticks')}`);
  for (const r of pt.slice(0, top)) L.push(`${pad(r.reg, 8)} ${pad(r.name, 40)} ${pad(hex(r.pc), 6)} ${pad(r.src, 24)} ${num(r.n)} ${num(r.t)}`);
  return L.join('\n');
}
// diff of two profiles -> { text, total: {dt, dn}, routineSum, pcSum, rows }
export function diff(a, b, top) {
  const dt = b.compile - a.compile, dn = b.instr - a.instr;
  const comb = (ma, mb) => {
    const out = new Map();
    for (const [k, e] of ma) out.set(k, { ...e, dn: -e.n, dt: -e.t, src: undefined, srcA: e.src });
    for (const [k, e] of mb) { const o = out.get(k); if (o) { o.dn += e.n; o.dt += e.t; o.src = e.src; } else out.set(k, { ...e, dn: e.n, dt: e.t }); }
    return [...out.values()].filter((e) => e.dn !== 0 || e.dt !== 0).sort((x, y) => Math.abs(y.dt) - Math.abs(x.dt) || Math.abs(y.dn) - Math.abs(x.dn));
  };
  const rows = comb(a.routines, b.routines), pcs = comb(a.pcs, b.pcs);
  const sum = (v, k) => v.reduce((s, e) => s + e[k], 0);
  const rTop = rows.slice(0, top), pTop = pcs.slice(0, top);
  const L = [`Diff: base ${a.build.id} (${a.build.dir}) -> new ${b.build.id} (${b.build.dir}); programs: ${b.ids.join(', ')}; run phase only.`,
    `Base: ${a.compile} ticks, ${a.instr} instr.  New: ${b.compile} ticks, ${b.instr} instr.  TOTAL DELTA: ${sgn(dt)} ticks, ${sgn(dn)} instr.`,
    'Control base: ' + a.control.join(' | '), 'Control new:  ' + b.control.join(' | '), ''];
  L.push(`Routines by |delta ticks| (top ${top} of ${rows.length} changed; .locals folded; a routine absent from one build counts as 0 there)`, `${pad('region', 8)} ${pad('routine', 34)} ${num('d-instr')} ${num('d-ticks')}`);
  for (const r of rTop) L.push(`${pad(r.reg, 8)} ${pad(r.name, 34)} ${num(sgn(r.dn))} ${num(sgn(r.dt))}`);
  L.push(`listed: ${sgn(sum(rTop, 'dn'))} instr, ${sgn(sum(rTop, 'dt'))} ticks; total ${sgn(dt)}; unexplained remainder ${sgn(dt - sum(rTop, 'dt'))} ticks (all ${rows.length} routines add up to ${sgn(sum(rows, 'dt'))})`);
  L.push('', `PCs by |delta ticks| (top ${top} of ${pcs.length} changed; key = label+offset)`, `${pad('region', 8)} ${pad('label+off', 40)} ${pad('instruction (new)', 24)} ${num('d-instr')} ${num('d-ticks')}`);
  for (const r of pTop) L.push(`${pad(r.reg, 8)} ${pad(r.name, 40)} ${pad(r.src ?? `(base) ${r.srcA ?? ''}`, 24)} ${num(sgn(r.dn))} ${num(sgn(r.dt))}`);
  L.push(`listed: ${sgn(sum(pTop, 'dn'))} instr, ${sgn(sum(pTop, 'dt'))} ticks; total ${sgn(dt)}; unexplained remainder ${sgn(dt - sum(pTop, 'dt'))} ticks (all ${pcs.length} PCs add up to ${sgn(sum(pcs, 'dt'))})`);
  return { text: L.join('\n'), dt, dn, routines: rows, pcs, rSum: sum(rTop, 'dt'), pSum: sum(pTop, 'dt') };
}

// ---------------------------------------------------------------- main
const programsFor = (id) => {
  const all = C.readPrograms();
  if (id === 'sum') return all.filter((p) => p.oracle !== false);
  const p = all.find((x) => x.id === id);
  if (!p) stop(`no program ${id}`);
  return [p];
};
async function main(argv) {
  const has = (f) => argv.includes(f), opt = (f, d) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : d; };
  if (has('--selftest')) {
    const progs = programsFor(opt('--program', 'compile-long'));
    const b = loadBuild('out/build'), a = profile(b, progs), c = profile(b, progs);
    const d = diff(a, c, 10);
    const bad = [];
    if (d.dt !== 0 || d.dn !== 0 || d.routines.length || d.pcs.length) bad.push(`the diff of a build against itself is not all zero (${d.dt} ticks, ${d.routines.length} routines, ${d.pcs.length} PCs)`);
    const sumT = [...a.routines.values()].reduce((s, e) => s + e.t, 0), sumP = [...a.pcs.values()].reduce((s, e) => s + e.t, 0);
    if (sumT !== a.compile || sumP !== a.compile) bad.push(`routine/PC ticks ${sumT}/${sumP} are not the compile ticks ${a.compile}`);
    // a planted difference must show: drop 1,000 ticks from one routine of a copy and the remainder must read -1000 with the routine on top
    const e = [...c.routines.values()][0]; e.t -= 1000; c.compile -= 1000;
    const d2 = diff(a, c, 5);
    if (d2.dt !== -1000 || d2.rSum !== -1000 || d2.routines[0].name !== e.name) bad.push('the planted -1000 tick difference was not found in its routine');
    if (bad.length) { console.error('prof-compile selftest FAIL: ' + bad.join('; ')); return 1; }
    console.log(`prof-compile selftest PASS: control on ${progs.map((p) => p.id).join(',')} (${a.compile} compile ticks, ${a.instr} instr), self-diff all zero, planted difference found`);
    return 0;
  }
  const top = Number(opt('--top', '40')), progs = programsFor(opt('--program', 'compile-long'));
  let text;
  if (opt('--base') || opt('--new')) {
    if (!opt('--base') || !opt('--new')) stop('--base and --new go together');
    text = diff(profile(loadBuild(opt('--base')), progs), profile(loadBuild(opt('--new')), progs), top).text;
  } else text = reportOne(profile(loadBuild(opt('--build', 'out/build')), progs), top);
  console.log(text);
  if (opt('--out')) writeFileSync(resolve(opt('--out')), text + '\n');
  return 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(await main(process.argv.slice(2)));
