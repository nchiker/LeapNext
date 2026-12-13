// P3.5 t2:p35-fill-edges (code review M1, M2, M3, L1): the paths t2:p35-fill does not reach, each written to kill a mutant the review left alive.
// (1) The seed limit: a planted bad value in F5_CAP ($F5B6: 0, 2049, 2304, 6144, 32768, 65535) gives the whole bank ($6000), 1-2048 give $4000 + 4 * n; at every seed push the stack pointer is below the limit
//     and the limit is never above $6000 (a stack limit off by one, or an unclamped cap, shows at once); with the limit lowered to 1-3 the stack really fills (the overflow path is taken), the picture is still the model's.
// (2) The sweep's last cell row: a region whose only reseed lies in cell row 23 (a sweep that ends one row early leaves it unfilled).
// (3) BREAK during the snapshot (modes 2 and 5): nothing drawn, no cell record changed, slots 2 and 3 stock, $45 = 0 (the `$45`, slot 2 and slot 3 restores of that exit).
// (4) BREAK latency: the longest time between two BREAK polls of a fill with the seed limit 3 (comb and dots; the sweep has a poll per cell, M1) and the write-back after a BREAK, in T-states.
// (5) Boxes whose low corner is the largest coordinate (255 / 191, wide 511 / 383): BLOCK, FRAME, INVERT keep exactly the pixels they should (B5_AXIS).
// (6) The scratch-bank guard (L1; P5.1: the banks are a claim): the manager's free count forced below the claim (0 and 1 in mode 0, 3 in mode 5): MGR_E_FILL refuses (carry set) without entering bank 5's FILL; B5_E_FILL entered
// with no claim held refuses too; nothing claimed, slots and $45 untouched.
import { pathToFileURL } from 'node:url';
import { LINK_NORMAL, textKit, chipWide, chipState, peek, poke, typeKeys, runUntil, slotState, watchFetches, ticks, doorCounts } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

// P4.4: bank H and bank 3 now hold code at the addresses watched below, so a fetch counts only while bank 5 is the bank shown.
const watch5 = (m, addrs, fn) => watchFetches(m, addrs, () => { if (doorCounts(m).command === 5) fn(); });
const CAP = 62902;   // F5_CAP $F5B6
const MAX_GAP = 1_000_000;   // T between two BREAK polls: about 17 frames (0.3 s) at SPEED 1; measured 0.31-0.60 M T now; before the per-cell poll 6.3 M T in mode 2 (13.6 M T in mode 5)

export default async function run(ctx) {
  const bad = [], notes = [];
  const B5 = ctx.syms('file:out/build/banks/5/bank.sym');
  const img = () => ctx.machine('full', { images: 'build' });
  const kit = (m) => {
    const SY = ctx.syms('build-exrom', 'build-home'), S = (x) => SY.get(x), K = textKit(m, S); K.boot();
    const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 600_000_000 }); if (runUntil(m, [iok], { maxInstr: 900_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
    const program = (lines) => { type('NEW'); lines.forEach((l) => type(l)); type('INPUT a$'); type('RUN'); };
    const ready = (lines) => { type('NEW'); lines.forEach((l) => type(l)); type('INPUT a$'); };
    const go = () => { typeKeys(m, SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 900_000_000 }); runUntil(m, [iok], { maxInstr: 900_000_000 }); };
    return { m, S, SY, K, type, program, ready, go, iok };
  };
  const grab = (m) => { const w = chipWide(m), { cols, rows, width, height } = w.shape, bits = new Uint8Array(width * height), recs = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const cl = w.cell(r, c); recs.push(`${cl.ink},${cl.paper},${cl.flags}`); for (let k = 0; k < 8; k++) for (let x = 0; x < 8; x++) bits[(r * 8 + k) * width + c * 8 + x] = (cl.bytes[k] >> (7 - x)) & 1; }
    return { bits, recs, width, height, cols, rows }; };
  const flood = (g, sx, sy) => { const { bits, width, height } = g, out = Uint8Array.from(bits), seen = new Uint8Array(width * height), T = bits[sy * width + sx], st = [[sx, sy]], region = [];
    while (st.length) { const [x, y] = st.pop(); if (x < 0 || y < 0 || x >= width || y >= height) continue; const i = y * width + x; if (seen[i] || bits[i] !== T) continue; seen[i] = 1; region.push(i); st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
    if (T === 0) for (const i of region) out[i] = 1;
    return { out, region, T, seen }; };
  const sl0 = (m) => slotState(m).slots.join();
  const w16 = (m, a) => m.memory.ram[a] | (m.memory.ram[a + 1] << 8);

  // ---------------- (1) the seed limit, and a planted bad F5_CAP ----------------
  {
    const A = kit(img()), pre = ['MODE 2', 'INK 0', 'PAPER 7', 'CLS', 'LINE 90,90 TO 110,90', 'LINE 110,90 TO 110,110', 'LINE 110,110 TO 90,110', 'LINE 90,90 TO 90,110'];
    const vals = [0, 2049, 2304, 6144, 32768, 65535, 2048, 1, 2, 3];
    const fills = vals.flatMap((v) => [`POKE ${CAP},${v & 255}`, `POKE ${CAP + 1},${v >> 8}`, 'FILL 100,100']);
    const B = kit(img()); B.ready([...pre, 'INK 5', ...fills]);
    const SP = B.S('F5_SP'), LIM = B.S('F5_LIM'), lims = []; let pushes = 0, full = 0, atLimit = 0, maxEnd = 0;
    watch5(B.m, [B5.get('B5_FILL.lim')], () => { const st = B.m.cpu.state; lims.push((st.d << 8) | st.e); });
    watch5(B.m, [B5.get('F5_PUSH.room')], () => { const sp = w16(B.m, SP), lim = w16(B.m, LIM); pushes++; if (sp >= lim) atLimit++; if (lim > 0x6000 || sp < 0x4000) atLimit++; maxEnd = Math.max(maxEnd, sp + 4); if (sp + 4 === lim) full++; });
    B.go();
    const want = vals.map((v) => (v >= 1 && v <= 2048 ? 0x4000 + 4 * v : 0x6000));
    if (lims.join() !== want.join()) bad.push(`F5_CAP limits ${lims.map((x) => x.toString(16)).join(',')}, want ${want.map((x) => x.toString(16)).join(',')}`);
    if (atLimit) bad.push(`${atLimit} seed pushes with the stack pointer at or past the limit, or a limit above $6000`);
    if (maxEnd > 0x6000) bad.push(`a seed written up to $${maxEnd.toString(16)}`);
    if (!full) bad.push('the stack never filled to its limit in this run (the overflow path was not taken)');
    const g1 = grab(B.m); A.program(pre); const g0 = grab(A.m), mod = flood(g0, 100, 100);
    let diff = 0; for (let i = 0; i < g1.bits.length; i++) if (g1.bits[i] !== mod.out[i]) diff++;
    if (diff) bad.push(`the planted-cap fills: ${diff} pixel bits differ from the model`);
    if (chipState(B.m).link !== LINK_NORMAL || sl0(B.m) !== sl0(A.m)) bad.push(`planted cap: $45 ${chipState(B.m).link}, slots ${sl0(B.m)} (were ${sl0(A.m)})`);
    if (B.m.cpu.state.pc === undefined) bad.push('no state');
    notes.push(`a planted F5_CAP (${vals.slice(0, 6).join(', ')}) gives the whole bank, 1-2048 and the limits 1-3 give $4000 + 4 n; ${pushes} seed pushes, none at or past the limit, ${full} of them filled the stack exactly, the picture equals the model`);
  }

  // ---------------- (2) the last cell row holds the only reseed ----------------
  {
    const pre = ['MODE 2', 'INK 0', 'PAPER 7', 'CLS', 'LINE 0,179 TO 255,179'];
    const A = kit(img()); A.program(pre); const g0 = grab(A.m), mod = flood(g0, 100, 188);
    const B = kit(img()); B.program([...pre, 'INK 5', `POKE ${CAP},1`, `POKE ${CAP + 1},0`, 'FILL 100,188']); const g1 = grab(B.m);
    let diff = 0; for (let i = 0; i < g1.bits.length; i++) if (g1.bits[i] !== mod.out[i]) diff++;
    if (diff) bad.push(`the last-row fill: ${diff} pixel bits differ from the model (region ${mod.region.length})`);
    notes.push(`a region under a wall (rows 180-191, ${mod.region.length} pixels) filled with one seed: the reseed is in cell row 23, the picture equals the model`);
  }

  // ---------------- (3) BREAK during the snapshot ----------------
  for (const mode of [2, 5]) {
    const pre = [`MODE ${mode}`, 'INK 0', 'PAPER 7', 'CLS', 'INK 5'];
    const A = kit(img()); A.program(pre); const g0 = grab(A.m);
    const B = kit(img()); B.ready([...pre, 'FILL 5,5']);
    let rows = 0, fired = false, entered = 0;
    watch5(B.m, [B5.get('F5_SNAP.row')], () => { entered++; if (++rows === 5 && !fired) { fired = true; B.m.memory.ram[B.S('VM_HALTED')] = 1; } });
    B.go();
    const g1 = grab(B.m); let diff = 0; for (let i = 0; i < g1.bits.length; i++) if (g1.bits[i] !== g0.bits[i]) diff++;
    const recs = g1.recs.filter((r, i) => r !== g0.recs[i]).length, st = chipState(B.m);
    if (!fired) bad.push(`snapshot BREAK mode ${mode}: the snapshot did not reach its 5th row`);
    if (entered > 5) bad.push(`snapshot BREAK mode ${mode}: ${entered} snapshot rows (the poll did not stop it at the 5th)`);
    if (diff || recs) bad.push(`snapshot BREAK mode ${mode}: ${diff} pixels and ${recs} cell records changed (nothing may be drawn)`);
    if (st.link !== LINK_NORMAL) bad.push(`snapshot BREAK mode ${mode}: $45 is ${st.link}`);
    if (sl0(B.m) !== sl0(A.m)) bad.push(`snapshot BREAK mode ${mode}: slots ${sl0(B.m)} (were ${sl0(A.m)})`);
  }
  notes.push('BREAK at the 5th snapshot row (modes 2 and 5): the snapshot stops there, nothing drawn, no record changed, slots 2-3 stock, $45 = 0');

  // ---------------- (4) BREAK latency ----------------
  for (const [name, mode, lines, seed] of [['comb', 2, ['FOR x = 4 TO 250 STEP 4', 'LINE x,0 TO x,170', 'NEXT x'], [2, 100]], ['dots', 2, ['FOR y = 0 TO 60 STEP 2', 'FOR x = 0 TO 254 STEP 2', 'PLOT x,y', 'NEXT x', 'NEXT y'], [1, 1]], ['mode 5 comb', 5, ['FOR x = 8 TO 500 STEP 8', 'LINE x,0 TO x,150', 'NEXT x'], [2, 100]]]) {
    const pre = [`MODE ${mode}`, 'INK 0', 'PAPER 7', 'CLS', ...lines];
    const B = kit(img()); B.ready([...pre, 'INK 5', `POKE ${CAP},3`, `POKE ${CAP + 1},0`, `FILL ${seed[0]},${seed[1]}`]);
    let last = null, gap = 0, wb0 = null, wbT = null, on = false, polls = 0;
    const T = () => ticks(B.m) / 8, poll = () => { if (!on) return; const t = T(); polls++; if (last !== null) gap = Math.max(gap, t - last); last = t; };
    watch5(B.m, [B5.get('F5_SNAP.row')], () => { if (!on) { on = true; } poll(); });
    watch5(B.m, [B5.get('F5_POP'), B5.get('F5_SWEEP.nr')], poll);
    watch5(B.m, [B5.get('F5_WRITEBACK')], () => { wb0 = T(); on = false; });
    watch5(B.m, [B5.get('F5_UNMAP3')], () => { if (wb0 !== null && wbT === null) wbT = T() - wb0; });
    B.go();
    if (!polls || wbT === null) { bad.push(`${name}: no BREAK-poll events seen`); continue; }
    if (gap > MAX_GAP) bad.push(`${name}: the longest gap between BREAK polls is ${Math.round(gap)} T (limit ${MAX_GAP})`);
    notes.push(`${name} (seed limit 3, ${polls} polls): longest gap between BREAK polls ${Math.round(gap).toLocaleString('en')} T, write-back ${Math.round(wbT).toLocaleString('en')} T [M, simulator; not tried on a Pi 400]`);
  }

  // ---------------- (5) boxes whose low corner is the largest coordinate ----------------
  for (const [mode, W, H] of [[2, 256, 192], [5, 512, 384]]) {
    for (const [name, stmt, want] of [
      ['BLOCK corner', `BLOCK ${W - 1},${H - 1},${W - 1},${H - 1}`, (x, y) => x === W - 1 && y === H - 1],
      ['FRAME right column', `FRAME ${W - 1},0,${W - 1},${H - 1}`, (x) => x === W - 1],
      ['INVERT bottom row', `INVERT 0,${H - 1},${W - 1},${H - 1}`, (x, y) => y === H - 1],
      ['BLOCK, corners reversed', `BLOCK ${W - 1},${H - 1},${W - 3},${H - 3}`, (x, y) => x >= W - 3 && y >= H - 3],
    ]) {
      const B = kit(img()); B.program([`MODE ${mode}`, 'INK 0', 'PAPER 7', 'CLS', stmt]);
      const g = grab(B.m); let wrong = 0, set = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = g.bits[y * g.width + x]; if (v) set++; if (v !== (want(x, y) ? 1 : 0)) wrong++; }
      if (wrong) bad.push(`mode ${mode} ${stmt}: ${wrong} pixels wrong (${set} set)`);
    }
  }
  notes.push('BLOCK / FRAME / INVERT with the low corner at 255 / 191 (and 511 / 383) and a reversed corner pair: exactly the box, nothing else, modes 2 and 5');

  // ---------------- (6) the scratch-bank guard ----------------
  {
    const B = kit(img()), m = B.m, STUB = 0xF940, SY = B.SY;
    const far = (bank, at) => [0xCD, B.S('FARCALL') & 255, B.S('FARCALL') >> 8, bank, at & 255, at >> 8, 0xC9];
    poke(m, B.S('S5_A0'), [10, 0, 10, 0]);
    const s0 = sl0(m), res = [], cnt = B.S('MGR_FREE_CNT'), mode = B.S('TXT_MODE'), count0 = m.memory.ram[cnt], mode0 = m.memory.ram[mode];
    let entered = 0;
    watch5(m, [B5.get('B5_FILL')], () => { entered++; });
    const refusal = (tag, stub) => {
      poke(m, STUB, stub);
      const r = B.K.call(STUB, { a: 0x39, b: 0 }, { iff: 1 });
      res.push(`${tag}:${(r.f & 1) ? 'refused' : 'RAN'}`);
      if (!(r.f & 1)) bad.push(`guard: ${tag} did not refuse FILL`);
      if (m.memory.ram[B.S('MGR_STMT_N')] !== 0) bad.push(`guard: ${tag}: a claim is held after the refusal`);
      if (sl0(m) !== s0 || chipState(m).link !== LINK_NORMAL) bad.push(`guard: ${tag}: slots ${sl0(m)} / $45 ${chipState(m).link} changed`);
    };
    for (const [free, chip] of [[0, mode0], [1, mode0], [3, 5]]) {
      poke(m, cnt, [free]); poke(m, mode, [chip]);
      refusal(`${free} free, chip mode ${chip}`, far(0, SY.get('MGR_E_FILL')));
    }
    poke(m, cnt, [count0]); poke(m, mode, [mode0]);
    if (entered) bad.push(`guard: bank 5's FILL was entered ${entered} time(s) with the claim refused`);
    refusal('no claim held', far(5, B.S('B5_E_FILL')));
    if (entered !== 1) bad.push(`guard: B5_FILL entered ${entered} times by the direct call (the watch is vacuous)`);
    // P5.1 code review L1: a claim smaller than the mode needs (3 banks in chip mode 5, which needs 4) is refused too
    poke(m, mode, [5]); poke(m, B.S('MGR_STMT_N'), [3]); poke(m, STUB, far(5, B.S('B5_E_FILL')));
    const short = B.K.call(STUB, { a: 0x39, b: 0 }, { iff: 1 });
    if (!(short.f & 1) || sl0(m) !== s0 || chipState(m).link !== LINK_NORMAL) bad.push(`guard: a 3-bank claim in chip mode 5: carry ${short.f & 1}, slots ${sl0(m)}, $45 ${chipState(m).link}`);
    res.push(`3-bank claim in mode 5:${(short.f & 1) ? 'refused' : 'RAN'}`);
    poke(m, B.S('MGR_STMT_N'), [0]); poke(m, mode, [mode0]);
    notes.push(`the guard: ${res.join(', ')}, nothing mapped`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 5).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p35-fill-edges');
