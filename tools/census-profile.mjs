// P4.1: the dynamic part of the census (node tools/census.mjs --profile). Runs the T5 programs on the full machine at SPEED 1, once each, and counts
//   E. transfers between the units P4.3/P4.4 will place (slot 0, HOME chunk 1, EXROM, each command bank), compile phase and run phase apart;
//   F. far calls (fetches at FARCALL_FAR, the count PLAN 6.2 and --host use);
//   G. instructions per routine.
// It wraps m.stepInstruction of a fresh fullMachine (as tests/speed.mjs wraps bus.remap); it changes no machine, no ROM and no benchmark file. The control: every
// program's ticks and instruction count must equal the P3.7 reference (tests/t5/ref-p37.json), so the wrapper is proved tick-neutral by the numbers.
// Costs are ARITHMETIC on P2.2's measured gate costs [M P2.2]: near 189 T, far 419 T over a plain call, 0 for a direct call from slot 0 into the shown run bank (G9).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const LN = resolve(dirname(fileURLToPath(import.meta.url)), '..');   // not imported from census.mjs: that module imports this one

const P = (...a) => join(LN, ...a);
const sha = (b) => createHash('sha256').update(b).digest('hex');
const T_FRAME = 58688, NEAR = 189, FAR = 419;
const REG = ['slot0', 'chunk1', 'bank0', 'bank1', 'bank2', 'bank3', 'bank4', 'bank5', 'bank6', 'bank7', 'EXROM', 'ram'];
const SHARE_P43 = 0.5, SHARE_P44 = 1.3;   // owner ruling 2026-12-11 Q1 (points of the +3.01% loop-class limit)

function loadAll() {
  const rd = (p) => new Uint8Array(readFileSync(P(p)));
  return { home: rd('out/build/leapnext-0.rom'), ex: rd('out/build/leapnext-1.rom'), banks: rd('out/build/leapnext-banks.bin') };
}
function routineTable(model) {   // region -> sorted [[addr, name]] of top-level labels (locals folded into their parent)
  const t = new Map(REG.map((r) => [r, []]));
  const add = (reg, a, n) => t.get(reg).push([a, n]);
  for (const [id, lines] of model.lstByImage) {
    for (const l of lines) {
      if (l.skipped || l.label === null || l.label.startsWith('.') || ['EQU', 'DEFL', '=', 'DEFS', 'DS'].includes(l.mn)) continue;
      if (id === 'home') { if (l.addr < 0x2000) add('slot0', l.addr, l.label); else if (l.addr < 0x4000) add('chunk1', l.addr, l.label); }
      else if (id === 'exrom') { if (l.addr >= 0xC000 && l.addr < 0xE000) add('EXROM', l.addr, l.label); }
      else if (l.addr >= 0x2000 && l.addr < 0x4000) add(id, l.addr, l.label);
    }
  }
  // the RST and interrupt vector stubs sit in the low-ROM padding between labelled routines: name them (otherwise they read as the label before them)
  for (const a of [0x08, 0x10, 0x18, 0x20, 0x28, 0x30]) add('slot0', a, `RST $${a.toString(16).toUpperCase().padStart(2, '0')} stub`);
  add('slot0', 0x38, 'IM1 vector $0038'); add('slot0', 0x66, 'NMI vector $0066');
  for (const v of t.values()) v.sort((a, b) => a[0] - b[0]);
  return t;
}
const routineAt = (tab, reg, pc) => {
  const v = tab.get(reg) ?? [];
  let lo = 0, hi = v.length - 1, best = null;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (v[mid][0] <= pc) { best = v[mid]; lo = mid + 1; } else hi = mid - 1; }
  return best ? best[1] : `$${pc.toString(16).toUpperCase()}`;
};

async function runOne(M, B, build, S, prog, GATE_SHOWN, FARCALL_FAR, speed) {
  const m = M.fullMachine({ ...build, speed }), st = m.cpu.state, ram = m.memory.ram;
  let count = false, phase = 0;
  const regionIdx = (pc) => (pc < 0x2000 ? 0 : pc < 0x4000 ? (ram[GATE_SHOWN] === 0xFF ? 1 : 2 + (ram[GATE_SHOWN] & 7)) : pc >= 0xC000 && pc < 0xE000 ? 10 : 11);
  const hot = [[], []], trans = new Map(), far = new Map(), instrN = [0, 0];
  for (const h of hot) for (let i = 0; i < REG.length; i++) h.push(null);
  const step0 = m.stepInstruction;
  m.stepInstruction = function profiled() {
    if (!count) { step0(); return; }
    const pc0 = st.pc, sp0 = st.sp, r0 = regionIdx(pc0);
    step0();
    const h = hot[phase][r0] ?? (hot[phase][r0] = new Uint32Array(65536));
    h[pc0]++; instrN[phase]++;
    const pc1 = st.pc, r1 = regionIdx(pc1);
    if (r0 === r1) return;
    const ds = st.sp - sp0;
    let kind = ds === -2 ? 'call' : ds === 2 ? 'ret' : 'jump';
    if (kind === 'call' && (pc1 === 0x38 || pc1 === 0x66)) kind = 'int';
    else if (kind === 'jump' && pc1 > pc0 && pc1 - pc0 <= 4 && r0 === 0 && r1 === 1) kind = 'fallthrough';
    if (r0 === 11 || r1 === 11) kind = 'gate-' + kind;   // the far-call gate's JP at GATE_JP lives in RAM: not an edge between units
    const key = `${phase}|${r0}|${r1}|${pc0}|${pc1}|${kind}`;
    trans.set(key, (trans.get(key) ?? 0) + 1);
  };
  m.bus.watchFetches([FARCALL_FAR], () => {
    if (!count) return;
    const ret = (st.h << 8) | st.l, rec = ret - 3, shown = ram[GATE_SHOWN];
    const byte = (a) => (a < 0x2000 ? build.home[a] : a < 0x4000 ? (shown === 0xFF ? build.home[a] : build.banks[(shown & 7) * 0x2000 + a - 0x2000]) : a >= 0xC000 && a < 0xE000 ? build.ex[a - 0xC000] : 0);
    const bank = byte(rec), target = byte(rec + 1) | (byte(rec + 2) << 8), site = rec - 3;
    const key = `${phase}|${site}|${bank}|${target}|${shown === 0xFF ? 'H' : shown}`;
    far.set(key, (far.get(key) ?? 0) + 1);
  });
  const r = B.measure(m, S, prog, { mark: (name) => { if (name === 'start') { count = true; phase = 0; } else if (name === 'compiled') phase = 1; else if (name === 'end') count = false; } });
  if (!r.ok) throw new Error(`${prog.id} at SPEED ${speed}: ${r.why}`);
  if (!B.findExact(r.rows, prog.expect)) throw new Error(`${prog.id}: the answer ${prog.expect} is not on the screen`);
  return { compile: r.compile, run: r.run, instr: r.instr, instrPhase: instrN, trans, far, hot };
}

export async function profileMain({ argv, staticReport, writeDoc }) {
  const has = (f) => argv.includes(f), opt = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined; };
  const M = await import('./machine.mjs'), B = await import('../tests/t5/bench.mjs'), C = await import('../tests/t5/core.mjs');
  const programs = C.readPrograms();
  // P4.4-2: the control compares with the newest per-part reference (tests/speed.mjs --make-ref <part>, listed in tests/t5/refs.json), since a later ROM's ticks differ from P3.7's by design
  const newest = existsSync(P('tests/t5/refs.json')) ? JSON.parse(readFileSync(P('tests/t5/refs.json'), 'utf8')).at(-1) : 'P3.7';
  const refName = `tests/t5/ref-p${newest.slice(1).replace('.', '')}.json`;
  const ref = existsSync(P(refName)) ? JSON.parse(readFileSync(P(refName), 'utf8')) : null;
  const f = (p) => (existsSync(P(p)) ? sha(readFileSync(P(p))) : 'none');
  const key = sha(JSON.stringify({ build: ['out/build/leapnext-0.rom', 'out/build/leapnext-1.rom', 'out/build/leapnext-banks.bin'].map(f), programs: programs.map((p) => [p.id, p.sha]), tool: f('tools/census-profile.mjs'), census: f('tools/census.mjs'), bench: f('tests/t5/bench.mjs'), node: process.version }));
  const cacheFile = 'out/census/profile.json';
  let rec = existsSync(P(cacheFile)) ? JSON.parse(readFileSync(P(cacheFile), 'utf8')) : null;
  if (rec && rec.key === key && !has('--force')) console.log(`census --profile: SKIP (same key, ${cacheFile})`);
  else {
    if (has('--force') && !opt('--reason')) { console.error('census --profile: --force needs --reason "text"'); return 2; }
    if (!ref) { console.error(`census --profile: ${refName} is missing (node tests/speed.mjs --make-ref first): the tick-neutral control needs it`); return 2; }
    const build = loadAll();
    const sy = M.syms(P('out/build/home.sym')), sh = M.syms(P('out/build/home.sym'));
    const S = (n) => sy.get(n);
    const { model } = staticReport();
    const tab = routineTable(model);
    const out = { key, refName, build: sha(build.home).slice(0, 12), date: new Date().toISOString().slice(0, 10), node: process.version, note: 'ticks, counts and ranks are emulated and equal on every computer; costs are arithmetic on P2.2\'s gate costs. Not tried on a Pi 400.', programs: {} };
    const t0 = Date.now();
    for (const p of programs) {
      const r = await runOne(M, B, build, S, p, sh.get('GATE_SHOWN'), sh.get('FARCALL_FAR'), 1);
      const rf = ref.records?.[p.id];
      if (!rf || rf.compile !== r.compile || rf.run !== r.run || rf.instr !== r.instr) { console.error(`census --profile: STOP: ${p.id} ticks ${r.compile}/${r.run}/${r.instr} differ from ${refName} ${rf?.compile}/${rf?.run}/${rf?.instr}: the wrapper changed timing or the build is not the reference's`); return 2; }
      // aggregate
      const edges = {}, regs = {};
      for (const [k, n] of r.trans) {
        const [ph, r0, r1, pc0, pc1, kind] = k.split('|'), a = Number(r0), b = Number(r1);
        const ek = `${ph}|${REG[a]}|${REG[b]}|${routineAt(tab, REG[a], Number(pc0))}|${routineAt(tab, REG[b], Number(pc1))}|${kind}`;
        edges[ek] = (edges[ek] ?? 0) + n;
        const pk = `${ph}|${[REG[a], REG[b]].sort().join('<>')}|${kind}`;
        regs[pk] = (regs[pk] ?? 0) + n;
      }
      const farOut = {};
      for (const [k, n] of r.far) { const [ph, site, bank, target, shown] = k.split('|'); farOut[`${ph}|${site}|${bank}|${target}|${shown}`] = n; }
      const hotOut = [];
      for (let ph = 0; ph < 2; ph++) {
        const sum = {};
        r.hot[ph].forEach((arr, ri) => { if (!arr) return; for (let pc = 0; pc < 65536; pc++) if (arr[pc]) { const nm = `${REG[ri]}|${routineAt(tab, REG[ri], pc)}`; sum[nm] = (sum[nm] ?? 0) + arr[pc]; } });
        hotOut.push(sum);
      }
      out.programs[p.id] = { id: p.id, class: p.class, oracle: p.oracle !== false, compile: r.compile, run: r.run, instr: r.instr, instrPhase: r.instrPhase, edges, pairs: regs, far: farOut, hot: hotOut };
      console.log(`census profile ${p.id}: ${(r.run / C.TICKS_PER_FRAME).toFixed(2)} frames, ${Object.keys(edges).length} edges, ${r.far.size} far sites [${((Date.now() - t0) / 1000).toFixed(0)} s]`);
    }
    mkdirSync(P('out/census'), { recursive: true });
    writeFileSync(P(cacheFile), JSON.stringify(out));
    rec = out;
  }
  const body = renderProfile(rec, C.TICKS_PER_FRAME);
  const { model, md } = staticReport();
  writeDoc('static', md);
  writeDoc('profile', body);
  console.log(`census --profile: docs/CENSUS.md written (static ${md.split('\n').length} lines, profile ${body.split('\n').length} lines)`);
  return 0;
}

// ---- rendering: the ranking, the placement table, the hot routines [owner ruling 2026-12-11 item 1; plan review H4, M5]
export function renderProfile(rec, TPF) {
  const L = [];
  const progs = Object.values(rec.programs);
  const budget = progs.filter((p) => p.oracle);
  const phaseOf = (p) => (p.class === 'compile' ? '0' : '1');
  const frames = (p) => (phaseOf(p) === '0' ? p.compile : p.run) / TPF;
  const pct = (x) => x.toFixed(2);
  // per program: HOME<->EXROM transfers of the measured phase (the prototype's figure) and far calls per frame
  const homeEx = (p) => { let n = 0; for (const [k, v] of Object.entries(p.pairs)) { const [ph, pair, kind] = k.split('|'); if (ph === phaseOf(p) && !kind.startsWith('gate') && /^(EXROM<>chunk1|EXROM<>slot0)$/.test(pair)) n += v; } return n; };
  const farRun = (p) => Object.entries(p.far).filter(([k]) => k.startsWith('1|')).reduce((s, [, v]) => s + v, 0);
  L.push(`Build \`${rec.build}\`, ${rec.date}, Node ${rec.node}; SPEED 1; ${progs.length} programs (${budget.length} budget, ${progs.length - budget.length} information, run once each). ${rec.note}`);
  L.push(`The wrapper is tick-neutral: every program\'s compile ticks, run ticks and instruction count equal the per-part reference (\`${rec.refName}\`) [M, control]. The information programs are profiled at SPEED 1 only here (SPEED 8 is in docs/SPEED.md "Information programs"). Typed sessions (editor, LIST) are not profiled; T6 covers them.`);
  L.push('');
  L.push('### E-F. Per program');
  L.push('');
  L.push('Measured phase: run (compile for `compile-long`). "HOME<->EXROM transfers" counts every region change between slot 0 or chunk 1 and EXROM in that phase, both directions, calls, returns, jumps and interrupts (the prototype\'s figure); round trips = transfers / 2. Far calls = fetches at `FARCALL_FAR`.');
  L.push('');
  L.push('| program | class | frames | instructions | HOME<->EXROM transfers | round trips | rt/frame | +% if all near (189 T) | +% if all far (419 T) | far calls/frame |');
  L.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const p of progs) {
    const fr = frames(p), tr = homeEx(p), rt = tr / 2;
    L.push(`| \`${p.id}\` | ${p.class} | ${pct(fr)} | ${p.instrPhase[Number(phaseOf(p))]} | ${tr} | ${rt} | ${pct(rt / fr)} | ${pct(rt * NEAR / (fr * T_FRAME) * 100)} | ${pct(rt * FAR / (fr * T_FRAME) * 100)} | ${pct(farRun(p) / (p.run / TPF))} |`);
  }
  const meanFar = budget.reduce((s, p) => s + farRun(p) / (p.run / TPF), 0) / budget.length;
  L.push('');
  L.push(`Far calls per frame, mean over the ${budget.length} budget programs (run phase): **${pct(meanFar)}** [M] (\`--host\` records 0.21 for the same build). These are the upper bounds of section "Cost model": a real P4.4 gate is not charged for every transfer.`);
  L.push('');
  // pairs
  const unitPairs = new Map();
  for (const p of budget) for (const [k, v] of Object.entries(p.pairs)) {
    const [ph, pair, kind] = k.split('|');
    if (ph !== phaseOf(p) || kind.startsWith('gate') || kind === 'ret' || kind === 'fallthrough' || kind === 'int') continue;   // entries only: a call or a jump into the other unit (the interrupt is slot 0's, always visible)
    const e = unitPairs.get(pair) ?? { per: new Map() };
    e.per.set(p.id, (e.per.get(p.id) ?? 0) + v); unitPairs.set(pair, e);
  }
  L.push('### Cost model [C]');
  L.push('Three rates per edge between two units (plan review H4): **direct** 0 T added (a call from slot 0 into the run bank that is shown, G9: slot 0 is always visible); **near** +189 T (the gate with the target bank already shown) and **far** +419 T (the gate with a switch) [D PLAN 1.6, M P2.2]. A call between two slot-1 units (HOME chunk 1, EXROM, a command bank) cannot be direct, and **a call between slot 0 and a slot-1 unit is direct only while that unit is the one shown** (owner ruling B: slot 0 plus ONE slot-1 unit): every slot-1 unit that has slot-0 traffic and is not the shown one pays the gate (section "Slot-1 sharing"). Cost % = entries x rate / (frames x 58,688 T). The numbers below are **upper bounds** (every entry charged); EXROM -> slot 0 calls stay plain calls after P4.4 (slot 0 is always visible).');
  L.push('');
  L.push(`### Placement table: entries into the other unit (calls and jumps) by pair of units, with the keep-together flag`);
  L.push(`Threshold: a pair whose cost at 189 T (near) exceeds **${SHARE_P43} point** (P4.3's share) is flagged \`>P4.3\`; over **${SHARE_P44} points** (P4.4's share) \`>P4.4\` [owner ruling 2026-12-11 Q1]; a flagged pair between two slot-1 units may not be split without a recorded owner ruling (ruling B). A pair that touches slot 0 is direct (0 added) **only if the other unit is the shown slot-1 unit**; it is not flagged here but in "Slot-1 sharing" below [review H-1].`);
  L.push('');
  L.push('| pair | direct? (slot 0 pairs: only if that unit is shown) | max entries/frame (program) | mean over 12 | max +% near | max +% far | flag |');
  L.push('|---|---|---|---|---|---|---|');
  const pairRows = [];
  for (const [pair, e] of unitPairs) {
    let max = 0, maxId = '', sum = 0, maxNear = 0, maxFar = 0;
    for (const p of budget) {
      const n = e.per.get(p.id) ?? 0, fr = frames(p), r = n / fr;
      sum += r; if (r > max) { max = r; maxId = p.id; }
      maxNear = Math.max(maxNear, n * NEAR / (fr * T_FRAME) * 100); maxFar = Math.max(maxFar, n * FAR / (fr * T_FRAME) * 100);
    }
    const direct = pair.split('<>').includes('slot0');
    pairRows.push({ pair, direct, max, maxId, mean: sum / budget.length, maxNear, maxFar });
  }
  pairRows.sort((a, b) => b.maxNear - a.maxNear);
  for (const r of pairRows) L.push(`| ${r.pair} | ${r.direct ? 'if shown (G9)' : 'no'} | ${pct(r.max)} (\`${r.maxId}\`) | ${pct(r.mean)} | ${pct(r.maxNear)} | ${pct(r.maxFar)} | ${r.direct ? 'see Slot-1 sharing' : r.maxNear > SHARE_P44 ? '>P4.4' : r.maxNear > SHARE_P43 ? '>P4.3' : ''} |`);
  L.push('');
  L.push('Entries a frame, by pair and program (under 0.005 omitted):');
  L.push('');
  L.push(`| pair | ${budget.map((p) => '`' + p.id + '`').join(' | ')} |`);
  L.push(`|---|${budget.map(() => '---').join('|')}|`);
  for (const r of pairRows) L.push(`| ${r.pair} | ${budget.map((p) => { const v = (unitPairs.get(r.pair).per.get(p.id) ?? 0) / frames(p); return v >= 0.005 ? pct(v) : '-'; }).join(' | ')} |`);
  L.push('');
  // [review H-1] slot-1 sharing: after P4.4 one slot-1 unit is shown at a time; every other slot-1 unit with slot-0 traffic pays the gate
  L.push('### Slot-1 sharing (owner ruling B; plan review H-1)');
  L.push('After P4.4 only one slot-1 unit (HOME chunk 1, the float core / EXROM, or a run bank) is shown at a time. A slot-0 call into a unit that is **not** shown is a gate call. So two slot-1 units that both have slot-0 traffic must **share one unit after P4.4** (or P4.4 needs a recorded owner ruling), because whichever is not shown pays its entries. For each pair of such units and each program, the cost is that of the **smaller** of the two entry rates (the unit with less traffic is the one left hidden), at 189 T (near) and 419 T (far). Entries are calls and jumps between slot 0 and the unit **in both directions** (the pair count of the table above), so these are **upper bounds**: calls from the hidden unit cannot happen, calls of slot 0 into it are the cost.');
  L.push('');
  const s1 = new Map();   // unit -> Map(program -> entries a frame)
  for (const [pair, e] of unitPairs) { const sides = pair.split('<>'); if (!sides.includes('slot0')) continue; const u = sides.find((x) => x !== 'slot0'); if (!u) continue; s1.set(u, new Map(budget.map((p) => [p.id, (e.per.get(p.id) ?? 0) / frames(p)]))); }
  const us = [...s1.keys()].sort(), shareRows = [];
  for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) {
    let best = { m: 0, id: '', a: 0, b: 0 };
    for (const p of budget) { const a = s1.get(us[i]).get(p.id), b = s1.get(us[j]).get(p.id), m = Math.min(a, b); if (m > best.m) best = { m, id: p.id, a, b }; }
    shareRows.push({ pair: `${us[i]} + ${us[j]}`, ...best, near: best.m * NEAR / T_FRAME * 100, far: best.m * FAR / T_FRAME * 100 });
  }
  shareRows.sort((a, b) => b.near - a.near);
  L.push('| two slot-1 units with slot-0 traffic | worst program | entries/frame into each | smaller (the cost) | +% near | +% far | flag |');
  L.push('|---|---|---|---|---|---|---|');
  for (const r of shareRows) L.push(`| ${r.pair} | ${r.id ? '`' + r.id + '`' : '-'} | ${pct(r.a)} / ${pct(r.b)} | ${pct(r.m)} | ${pct(r.near)} | ${pct(r.far)} | ${r.near > SHARE_P44 ? '>P4.4: must share one slot-1 unit, or owner ruling' : r.near > SHARE_P43 ? '>P4.3' : ''} |`);
  L.push('');
  L.push(`Entries a frame between slot 0 and each slot-1 unit, by program (both directions; under 0.005 omitted): `);
  L.push('');
  L.push(`| unit | ${budget.map((p) => '`' + p.id + '`').join(' | ')} |`);
  L.push(`|---|${budget.map(() => '---').join('|')}|`);
  for (const u of us) L.push(`| ${u} | ${budget.map((p) => { const v = s1.get(u).get(p.id); return v >= 0.005 ? pct(v) : '-'; }).join(' | ')} |`);
  L.push('');
  // ranked edges
  L.push('### Ranked cross-unit calls (site routine -> target routine), by the larger of the two costs');
  L.push('Entries only (calls and jumps; not returns, interrupts or calls to `FARCALL` itself), measured phase, ranked by max cost at 419 T over the 12 budget programs. Top 30.');
  L.push('');
  L.push('| rank | from unit : routine | to unit : routine | kind | max entries/frame (program) | mean over 12 | max +% near | max +% far | slot 0 end (direct only if the other unit is shown)? |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  const edgeMap = new Map();
  for (const p of budget) for (const [k, v] of Object.entries(p.edges)) {
    const [ph, ra, rb, na, nb, kind] = k.split('|');
    if (ph !== phaseOf(p) || kind === 'ret' || kind.startsWith('gate') || kind === 'fallthrough' || kind === 'int' || nb === 'FARCALL') continue;   // a call to FARCALL is the gate itself: it is section F
    const ek = `${ra}|${na}|${rb}|${nb}|${kind}`, e = edgeMap.get(ek) ?? { ra, na, rb, nb, kind, per: new Map() };
    e.per.set(p.id, (e.per.get(p.id) ?? 0) + v); edgeMap.set(ek, e);
  }
  const edgeRows = [];
  for (const e of edgeMap.values()) {
    let max = 0, maxId = '', sum = 0, maxFar = 0, maxNear = 0;
    for (const p of budget) { const n = e.per.get(p.id) ?? 0, fr = frames(p), r = n / fr; sum += r; if (r > max) { max = r; maxId = p.id; } maxNear = Math.max(maxNear, n * NEAR / (fr * T_FRAME) * 100); maxFar = Math.max(maxFar, n * FAR / (fr * T_FRAME) * 100); }
    edgeRows.push({ ...e, max, maxId, mean: sum / budget.length, maxNear, maxFar, direct: e.ra === 'slot0' || e.rb === 'slot0' });   // direct only if the slot-1 end is the shown unit (see Slot-1 sharing)
  }
  edgeRows.sort((a, b) => b.maxFar - a.maxFar);
  edgeRows.slice(0, 30).forEach((e, i) => L.push(`| ${i + 1} | ${e.ra}: \`${e.na}\` | ${e.rb}: \`${e.nb}\` | ${e.kind} | ${pct(e.max)} (\`${e.maxId}\`) | ${pct(e.mean)} | ${pct(e.maxNear)} | ${pct(e.maxFar)} | ${e.direct ? 'if shown' : 'no'} |`));
  const nonDirect = edgeRows.filter((e) => !e.direct);
  L.push('');
  L.push(`Edges: ${edgeRows.length} distinct cross-unit entry edges over the 12 budget programs; ${nonDirect.length} of them are between two slot-1 units (not direct). Top non-direct edges:`);
  L.push('');
  L.push('| rank | from | to | max entries/frame (program) | max +% near | max +% far |');
  L.push('|---|---|---|---|---|---|');
  nonDirect.slice(0, 15).forEach((e, i) => L.push(`| ${i + 1} | ${e.ra}: \`${e.na}\` | ${e.rb}: \`${e.nb}\` | ${pct(e.max)} (\`${e.maxId}\`) | ${pct(e.maxNear)} | ${pct(e.maxFar)} |`));
  L.push('');
  // far calls
  L.push('### F. Far calls with a bank switch (run phase), by site, over all programs');
  L.push('');
  const farAgg = new Map();
  for (const p of progs) for (const [k, v] of Object.entries(p.far)) { const [ph, site, bank, target, shown] = k.split('|'); if (ph !== '1') continue; const fk = `${site}|${bank}|${target}`; const e = farAgg.get(fk) ?? { site: Number(site), bank, target: Number(target), per: {} }; e.per[p.id] = (e.per[p.id] ?? 0) + v; farAgg.set(fk, e); }
  L.push('| site | bank | target | busiest program: calls/frame | programs that make it |');
  L.push('|---|---|---|---|---|');
  const farRows = [...farAgg.values()].map((e) => { let max = 0, id = ''; for (const [pid, n] of Object.entries(e.per)) { const r = n / (rec.programs[pid].run / TPF); if (r > max) { max = r; id = pid; } } return { ...e, max, id, n: Object.keys(e.per).length }; }).sort((a, b) => b.max - a.max);
  for (const e of farRows.slice(0, 15)) L.push(`| $${e.site.toString(16).toUpperCase().padStart(4, '0')} | ${e.bank} | $${e.target.toString(16).toUpperCase().padStart(4, '0')} | ${pct(e.max)} (\`${e.id}\`) | ${e.n} |`);
  L.push(`${farRows.length} distinct (site, bank, target) far-call edges in all.`);
  L.push('');
  // hot routines
  L.push('### G. Hot routines (instruction share of the measured phase)');
  L.push('Top-level label of the listing with its `.local` labels folded in, per unit. The mean is over the 12 budget programs; the columns show the four programs the note names.');
  L.push('');
  const share = new Map();
  for (const p of budget) { const tot = p.instrPhase[Number(phaseOf(p))], h = p.hot[Number(phaseOf(p))]; for (const [nm, n] of Object.entries(h)) { const e = share.get(nm) ?? { per: {} }; e.per[p.id] = n / tot * 100; share.set(nm, e); } }
  const show = ['int-for', 'float-arith', 'proc-fib', 'str-concat'].filter((id) => rec.programs[id]);
  L.push(`| unit : routine | mean % over ${budget.length} | ${show.map((s) => `\`${s}\` %`).join(' | ')} |`);
  L.push(`|---|---|${show.map(() => '---').join('|')}|`);
  const hotRows = [...share].map(([nm, e]) => ({ nm, mean: Object.values(e.per).reduce((s, x) => s + x, 0) / budget.length, per: e.per })).sort((a, b) => b.mean - a.mean).slice(0, 25);
  for (const r of hotRows) { const [u, n] = r.nm.split('|'); L.push(`| ${u}: \`${n}\` | ${pct(r.mean)} | ${show.map((s) => pct(r.per[s] ?? 0)).join(' | ')} |`); }
  // where do the hot routines live: share of instructions by unit
  L.push('');
  L.push('Share of the measured phase\'s instructions by unit (mean over the 12; the placement question of P4.3/P4.4):');
  L.push('');
  const unitShare = new Map();
  for (const p of budget) { const tot = p.instrPhase[Number(phaseOf(p))], h = p.hot[Number(phaseOf(p))]; for (const [nm, n] of Object.entries(h)) { const u = nm.split('|')[0]; unitShare.set(u, (unitShare.get(u) ?? 0) + n / tot * 100 / budget.length); } }
  L.push('| unit | mean % of instructions |');
  L.push('|---|---|');
  for (const [u, v] of [...unitShare].sort((a, b) => b[1] - a[1])) L.push(`| ${u} | ${pct(v)} |`);
  return L.join('\n');
}
