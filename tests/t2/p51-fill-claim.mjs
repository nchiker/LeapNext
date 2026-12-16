// P5.1 t2:p51-fill-claim (docs/parts/P5.1.md 1.5, 7; plan review M4, M5): FILL takes its scratch banks from the memory manager for the statement.
// (1) MODE 0-6: at FILL the statement holds 2 (modes 0-2), 3 (3-4) or 4 (5-6) banks, F-2 downward, marked taken; after the statement the manager's state is the boot's again.
// (2) MODE 0, 3, 5 with only scattered banks free, none of F-2..F-5: the same pixels and records, the stack in the first claimed bank, every band shown in slot 3 a claimed one, the claimed banks written and F-2..F-5 not.
// (3) Release: after BREAK in FILL; after an error in a following statement; a planted stale claim is cleared by an error (before the command loop is reached) and by the next command.
// (4) Every bank taken, the floor included: error 64, nothing drawn, the manager unchanged.
import { pathToFileURL } from 'node:url';
import { textKit, chipWide, chipState, peek, poke, typeKeys, runUntil, slotState, watchFetches, doorCounts, atHome, poisonAddedRam, bankBytes, LINK_NORMAL } from '../../tools/machine.mjs';
import { chain as srcChain } from '../../tools/srcstore.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [], B5 = ctx.syms('file:out/build/banks/5/bank.sym');
  const watch5 = (m, addrs, fn) => watchFetches(m, addrs, () => { if (doorCounts(m).command === 5) fn(); });
  const kit = () => {
    const m = ctx.machine('full', { images: 'build' }), SY = ctx.syms('build-exrom', 'build-home'), S = (x) => SY.get(x), K = textKit(m, S); K.boot();
    const iok = S('IO_READ_KEY');
    const type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 900_000_000 }); if (runUntil(m, [iok], { maxInstr: 900_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
    const program = (lines) => { type('NEW'); lines.forEach(type); type('INPUT a$'); };   // stored, then RUN by the caller
    const byte = (name, i = 0) => m.memory.ram[S(name) + i];
    // P6.1: the source reader's cursor cells (SRC_CUR_*, a cache of the iterator, not manager state) are masked: any command that reads the program moves them
    const state = () => { const mg = Array.from(peek(m, S('RAM_MGR'), S('RAM_MGR_SIZE'))), lo = S('SRC_CUR_BLK') - S('RAM_MGR'), hi = S('SRC_CUR_IDX') + 2 - S('RAM_MGR'); for (let i = lo; i < hi; i++) mg[i] = 0; return mg.concat(Array.from(peek(m, S('RAM_MAP'), S('RAM_MAP_SIZE')))).join(); };
    const isFree = (b) => !!(m.memory.ram[S('MGR_BITMAP') + (b >> 3)] & (1 << (b & 7)));
    const setFree = (list) => { const bits = new Array(28).fill(0); for (const b of list) bits[b >> 3] |= 1 << (b & 7); poke(m, S('MGR_BITMAP'), bits); poke(m, S('MGR_FREE_CNT'), [list.length]); };
    const saveMgr = () => { const old = Array.from(peek(m, S('RAM_MGR'), S('RAM_MGR_SIZE'))); return () => poke(m, S('RAM_MGR'), old); };
    return { m, S, SY, K, type, program, byte, state, isFree, setFree, saveMgr };
  };
  const grab = (m) => { const w = chipWide(m), { cols, rows, width, height } = w.shape, bits = [], recs = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const cl = w.cell(r, c); recs.push(`${cl.ink},${cl.paper},${cl.flags}`); bits.push(cl.bytes.join()); }
    return { all: bits.join(';') + '|' + recs.join(';'), width, height }; };
  const wide = (mode) => mode >= 3;
  const fixture = (mode) => [`MODE ${mode}`, 'INK 0', 'PAPER 7', 'CLS', ...(wide(mode) ? ['CIRCLE 300,200,100', 'CIRCLE 300,200,60'] : ['CIRCLE 120,90,60', 'CIRCLE 120,90,40']), 'INK 5'];
  const seed = (mode) => (wide(mode) ? 'FILL 300,200' : 'FILL 120,90');
  const banksOf = (mode) => (mode <= 2 ? 2 : mode <= 4 ? 3 : 4);
  // run the stored program; at FILL's entry in bank 5 take the claim, and watch what slots 2 and 3 show while FILL runs
  const runFill = (k) => {
    const got = { claim: null, free: null, s2: new Set(), s3: new Set(), fills: 0 };
    watch5(k.m, [B5.get('B5_FILL')], () => { got.fills++; const n = k.byte('MGR_STMT_N'); got.claim = [0, 1, 2, 3].slice(0, n).map((i) => k.byte('MGR_STMT', i)); got.free = got.claim.map((b) => k.isFree(b)); });
    watch5(k.m, [B5.get('F5_PAINT')], () => { const sl = slotState(k.m).slots; got.s2.add(sl[2]); got.s3.add(sl[3]); });   // painting: slot 2 = the stack bank
    watch5(k.m, [B5.get('F5_WRITEBACK')], () => { got.s3.add(slotState(k.m).slots[3]); });   // the write-back: slot 2 is the pool again, slot 3 still a band
    k.type('RUN');
    return got;
  };
  const picture = new Map();

  // ---------------- (1) every mode ----------------
  for (let mode = 0; mode <= 6; mode++) {
    const k = kit(), F = k.byte('WIN_FIT'); k.program([...fixture(mode), seed(mode)]);
    const before = k.state(), got = runFill(k), want = [2, 3, 4, 5].slice(0, banksOf(mode)).map((i) => F - i);
    if (got.fills !== 1 || got.claim?.join() !== want.join()) bad.push(`MODE ${mode}: ${got.fills} FILL(s), claim ${got.claim}, want ${want}`);
    if (got.free?.some(Boolean)) bad.push(`MODE ${mode}: a claimed bank is marked free during FILL`);
    if (k.state() !== before) bad.push(`MODE ${mode}: the manager's state differs after the statement`);
    if (chipState(k.m).link !== LINK_NORMAL) bad.push(`MODE ${mode}: $45 ${chipState(k.m).link}`);
    picture.set(mode, grab(k.m));
    const none = kit(); none.program(fixture(mode)); none.type('RUN');
    if (grab(none.m).all === picture.get(mode).all) bad.push(`MODE ${mode}: FILL changed nothing (vacuous)`);
  }
  notes.push('MODE 0-6: FILL claims 2/3/4 banks from F-2 down, releases them, the state is the boot\'s again');

  // ---------------- (2) scattered free banks ----------------
  for (const mode of [0, 3, 5]) {
    const k = kit(), F = k.byte('WIN_FIT'), n = banksOf(mode), scatter = [45, 33, 21, 9].slice(0, n);
    k.program([...fixture(mode), seed(mode)]);
    poisonAddedRam(k.m, 0xA5, [F - 1, F - 6, F - 7, F - 8, ...srcChain(k.m, k.S).banks]);   // all but the banks the running machine lives in (P6.1: and the program's source blocks)
    const restore = k.saveMgr(); k.setFree(scatter);
    const got = runFill(k), g = grab(k.m);
    if (got.claim?.join() !== scatter.join()) bad.push(`scattered MODE ${mode}: claim ${got.claim}, want ${scatter}`);
    if (g.all !== picture.get(mode).all) bad.push(`scattered MODE ${mode}: the picture differs from the one with F-2.. banks`);
    if ([...got.s2].join() !== String(scatter[0])) bad.push(`scattered MODE ${mode}: slot 2 showed ${[...got.s2]} during FILL, want ${scatter[0]}`);
    const bands = scatter.slice(1);
    if (![...got.s3].every((b) => bands.includes(b)) || got.s3.size === 0) bad.push(`scattered MODE ${mode}: slot 3 showed ${[...got.s3]}, want only ${bands}`);
    for (const b of scatter) if (bankBytes(k.m, b).every((v) => v === 0xA5)) bad.push(`scattered MODE ${mode}: claimed bank ${b} was never written`);
    for (let i = 2; i <= 5; i++) if (bankBytes(k.m, F - i).some((v) => v !== 0xA5)) bad.push(`scattered MODE ${mode}: bank F-${i} (not claimed) was written`);
    if (scatter.some((b) => !k.isFree(b)) || k.byte('MGR_STMT_N') !== 0 || k.byte('MGR_FREE_CNT') !== n) bad.push(`scattered MODE ${mode}: the claim was not released`);
    restore();
  }
  notes.push('MODE 0, 3, 5 with only scattered banks free: equal picture, stack and bands in the claimed banks, F-2..F-5 untouched');

  // ---------------- (3) the release points ----------------
  {
    // BREAK inside FILL
    const k = kit(); k.program([...fixture(2), seed(2)]);
    const before = k.state(); let pops = 0, fired = false, held = 0;
    watch5(k.m, [B5.get('F5_POP')], () => { if (++pops === 40 && !fired) { fired = true; held = k.byte('MGR_STMT_N'); k.m.memory.ram[k.S('VM_HALTED')] = 1; } });
    k.type('RUN');
    if (!fired || held !== 2) bad.push(`BREAK: fired ${fired}, ${held} banks held at the BREAK`);
    if (k.state() !== before) bad.push('BREAK: the manager\'s state differs after it');
  }
  {
    // an error in a following statement
    const k = kit(); k.program([...fixture(2), seed(2), 'b = 0', 'c = 1 / b']);
    const before = k.state(); let errors = 0;
    watchFetches(k.m, [k.S('VM_ERR_COMMON')], () => { if (atHome(k.m, k.S('VM_ERR_COMMON'))) errors++; });
    k.type('RUN');
    if (!errors) bad.push('error after FILL: no error was raised');
    if (k.state() !== before) bad.push('error after FILL: the manager\'s state differs');
  }
  const plant = (k, b) => { poke(k.m, k.S('MGR_STMT'), [b]); poke(k.m, k.S('MGR_STMT_N'), [1]); const at = k.S('MGR_BITMAP') + (b >> 3); poke(k.m, at, [k.m.memory.ram[at] & ~(1 << (b & 7))]); poke(k.m, k.S('MGR_FREE_CNT'), [k.byte('MGR_FREE_CNT') - 1]); };
  {
    // a planted stale claim, cleared by the error path before the command loop is reached
    const k = kit(); k.program(['b = 0', 'c = 1 / b']);
    const before = k.state(), loop = k.S('V2_COMMAND_LOOP.loop'); let planted = false, atLoop = null;
    watchFetches(k.m, [k.S('VM_ERR_COMMON')], () => { if (!planted && atHome(k.m, k.S('VM_ERR_COMMON'))) { planted = true; plant(k, 30); } });
    watchFetches(k.m, [loop], () => { if (planted && atLoop === null && atHome(k.m, loop)) atLoop = k.byte('MGR_STMT_N'); });
    k.type('RUN'); k.type('');
    if (!planted) bad.push('stale claim: no error was raised');
    if (atLoop !== 0) bad.push(`stale claim: ${atLoop} banks held when the command loop was reached after the error`);
    if (k.state() !== before) bad.push('stale claim after an error: the manager\'s state differs');
  }
  {
    // a planted stale claim, cleared by the next command (no error path)
    const k = kit(), before = k.state(); let errors = 0;
    watchFetches(k.m, [k.S('VM_ERR_COMMON')], () => { if (atHome(k.m, k.S('VM_ERR_COMMON'))) errors++; });
    plant(k, 30);
    if (k.state() === before) bad.push('plant: nothing planted');
    k.type('NEW');
    if (errors) bad.push('NEW raised an error: the case does not show the command loop');
    if (k.state() !== before) bad.push('stale claim after a command: still held');
  }
  notes.push('released after BREAK and an error; a planted stale claim is cleared by the error path and by the next command');

  // ---------------- (4) no bank at all ----------------
  {
    const k = kit(); k.program([...fixture(2), seed(2)]);
    const restore = k.saveMgr(); k.setFree([]);
    const before = k.state(), none = kit(); none.program(fixture(2)); none.type('RUN');
    let code = null, fills = 0;
    watch5(k.m, [B5.get('B5_FILL')], () => { fills++; });
    watchFetches(k.m, [k.S('VM_ERR_COMMON')], () => { if (atHome(k.m, k.S('VM_ERR_COMMON'))) code = k.m.cpu.state.a; });
    k.type('RUN');
    if (code !== 64) bad.push(`no bank free: error ${code}, want 64`);
    if (fills) bad.push('no bank free: bank 5\'s FILL was entered');
    if (k.state() !== before) bad.push('no bank free: the manager\'s state changed');
    const a = chipWide(k.m), b = chipWide(none.m); let diff = 0;
    for (let r = 0; r < a.shape.rows - 2; r++) for (let c = 0; c < a.shape.cols; c++) if (a.cell(r, c).bytes.join() !== b.cell(r, c).bytes.join()) diff++;
    if (diff) bad.push(`no bank free: ${diff} cells differ from the picture without FILL (above the message rows)`);
    restore();
  }
  notes.push('every bank taken: error 64, bank 5\'s FILL not entered, nothing drawn');
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p51-fill-claim');
