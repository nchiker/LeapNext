// P6.4 t1:p64-spill (docs/parts/P6.4.md section 8; plan review H1, L1, L2, L3, D-N1, D-N8): the spill engine (SPILL_OUT, SPILL_IN, SPILL_FREE, bank 0) against a JavaScript model, with RT_LIMIT planted so that H is a few hundred bytes
// (t2:p44b-layout's method). Called through the gate as HOME calls it (FARCALL, bank 0, the fixed SPILL_E_* entries).
// (1) Frame sequences of T_FOR / T_PARAM / T_CALL / T_WHEN (P12.3), random and in every order the compiler produces: the cut is the newest T_CALL whose end leaves S in [S_min, S_max] older bytes (S_max = H/2, S_min = S_max/4); the block's
//     header, the stub [0][0][$FE], the slide and VM_CSP equal the model byte for byte; BC and the machine-stack word the caller pushed are unchanged (H1); [RT_BOT, $DFFF] (the run tables and the operand stack) is unchanged (L3).
// (2) The boundaries (L2): S = S_max, S_max + 1 frame, S_min, S_min - 1 frame; a cut whose kept part is Fk alone.
// (3) Refusals change nothing (carry, and the whole of $A000-$DFFF, the cells and the manager equal): SPILL_MAX reached, S_max < 64, no cut, an unknown tag, an end past RT_BOT, the floor (no claim).
// (4) The refill: SPILL_IN puts the newest block back byte for byte, VM_IP = its real return, A = its bank, the bank is free; three nested blocks unwind in order (each stub's real return is in the next older header); SPILL_FREE
//     gives all back (the free count and the manager's owner check agree). SPILL_IN fails closed (error 7 through GATE_ERR) with SPILL_NB = 0 or with VM_CSP not at RT_BOT (L1).
import { pathToFileURL } from 'node:url';
import { mgrKit, peek, poke, w16, bankBytes } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const T_FOR = 1, T_CALL = 2, T_PARAM = 3, T_WHEN = 4, LEN = { 1: 12, 2: 4, 3: 9, 4: 4 };   // T_WHEN: P12.3
export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => { const v = SY.get(n); if (v === undefined) throw new Error(`no symbol ${n}`); return v; };
  const m = ctx.machine('full', { images: 'build' }), k = mgrKit(m, SY), st = m.cpu.state, { K } = k;
  const MAX = S('SPILL_MAX'), MAGIC = S('SPILL_MAGIC'), HDR = S('SPILL_HDR');
  const hex = (v) => '$' + v.toString(16).toUpperCase();
  const BOT = 0xDB00;
  const w = (a, v) => poke(m, a, [v & 255, (v >> 8) & 255]);
  let seed = 12345; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7FFFFFFF; return (seed >> 8) % n; };
  const mkFrame = (tag, i) => tag === T_FOR ? [1, 65 + (i & 15), ...Array.from({ length: 10 }, (_, j) => (i * 7 + j * 13) & 255)] : tag === T_CALL ? [2, 0x10 + (i & 15), 0x80 + (i & 7), 5 + (i % 3)] : tag === T_WHEN ? [4, i & 255, 0x80 + (i & 7), 5 + (i % 3)] : [3, ...Array.from({ length: 8 }, (_, j) => (i * 5 + j * 11 + 1) & 255)];
  // frames: newest first, as tags; the bytes are made once per frame object
  const mkStack = (tags) => tags.map((t, i) => ({ tag: t, bytes: mkFrame(t, i + rnd(200)) }));
  const flat = (frames) => frames.flatMap((f) => f.bytes);
  const entryOf = (name) => S({ spillout: 'SPILL_E_OUT', spillin: 'SPILL_E_IN', spillfree: 'SPILL_E_FREE' }[name]);
  const stub = [0x11, 0xEF, 0xBE, 0xD5, 0xCD, S('FARCALL') & 255, S('FARCALL') >> 8, 0, 0, 0, 0xD1, 0xC9];   // ld de,$BEEF / push de / call FARCALL / DB 0 / DW entry / pop de / ret
  const STUB = 0xF940;
  const gateErr = S('GATE_ERR'), SPIN = K.SPIN;
  const callSpill = (entry, regs = {}) => {
    const e = entryOf(entry);
    poke(m, STUB, stub); poke(m, STUB + 8, [e & 255, e >> 8]);
    let gotErr = null;
    const r = K.call(STUB, { b: 0x12, c: 0x34, ...regs }, { maxInstr: 5_000_000, each: (n, pc) => { if (pc === gateErr) { gotErr = st.a; st.pc = SPIN; } } });
    return { ...r, carry: (r.f & 1) === 1, err: gotErr, de: (r.d << 8) | r.e, bc: (r.b << 8) | r.c };
  };
  const ram = () => Array.from(peek(m, 0xA000, 0x4000));   // $A000-$DFFF
  const cells = () => [peek(m, S('SPILL_TOP')), peek(m, S('SPILL_NB')), peek(m, S('VM_CSP'), 2), peek(m, S('RT_BOT'), 2), peek(m, S('RT_LIMIT'), 2), peek(m, S('VM_IP'), 2)].map((a) => Array.from(a).join('/')).join(',');
  const everything = () => [ram().join(), cells(), k.snap()].join('|');
  // plant: H, the stack (newest first) ending exactly at BOT
  const plant = (H, frames, nb = 0) => {
    w(S('RT_BOT'), BOT); w(S('RT_LIMIT'), BOT - H);
    const bytes = flat(frames); const csp = BOT - bytes.length;
    poke(m, 0xA000, new Array(0x4000).fill(0xA5));   // known filler under and above
    poke(m, csp, bytes); w(S('VM_CSP'), csp);
    // the run tables and the operand stack above BOT: a pattern the spill must not touch (L3)
    poke(m, BOT, Array.from({ length: 0x500 }, (_, i) => (i * 3 + 7) & 255));
    poke(m, S('SPILL_NB'), [nb]);
    w(S('VM_IP'), 0);
    return { csp, bytes };
  };
  const model = (H, frames, nb = 0) => {   // -> null (refused) or { cut, kept (frames), older (frames), S }
    const Smax = H >> 1, Smin = Smax >> 2;
    if (nb >= MAX || Smax < 64) return null;
    let off = 0; const total = frames.reduce((a, f) => a + f.bytes.length, 0);
    for (let i = 0; i < frames.length; i++) {
      off += frames[i].bytes.length; const s = total - off;
      if (s > Smax) continue;
      if (s < Smin) return null;
      if (frames[i].tag === T_CALL) return { cut: i, kept: frames.slice(0, i + 1), older: frames.slice(i + 1), S: s };
    }
    return null;
  };
  let nSpill = 0, nRefuse = 0, nRefill = 0;
  // one spill checked against the model; returns the new real state { frames (kept, with the stub), blocks }
  const checkSpill = (tag, H, frames, nb, blocks, release = false) => {
    const { csp } = plant(H, frames, nb);
    if (nb) poke(m, S('SPILL_TOP'), [blocks.at(-1).bank]);
    const before = ram().slice(BOT - 0xA000).join();   // [BOT, $DFFF]
    const exp = model(H, frames, nb), snap = everything();
    const r = callSpill('spillout');
    if (r.bc !== 0x1234 || r.de !== 0xBEEF) bad.push(`${tag}: BC ${hex(r.bc)} DE ${hex(r.de)} after the call (want $1234 and the pushed $BEEF)`);
    if (ram().slice(BOT - 0xA000).join() !== before) bad.push(`${tag}: [RT_BOT, $DFFF] changed (L3)`);
    if (!exp) {
      nRefuse++;
      if (!r.carry) bad.push(`${tag}: a refusal expected, carry clear`);
      if (everything() !== snap) bad.push(`${tag}: a refusal changed memory, a cell or the manager`);
      return null;
    }
    nSpill++;
    if (r.carry) { bad.push(`${tag}: refused, the model cuts at frame ${exp.cut} (S ${exp.S})`); return null; }
    const keptBytes = flat(exp.kept).slice(), fk = exp.kept.at(-1).bytes;
    const stubbed = [...keptBytes.slice(0, keptBytes.length - 3), 0, 0, MAGIC];
    const csp2 = w16(m, S('VM_CSP')), want = BOT - stubbed.length;
    if (csp2 !== want) bad.push(`${tag}: VM_CSP ${hex(csp2)}, model ${hex(want)}`);
    const got = Array.from(peek(m, csp2, stubbed.length));
    if (got.join() !== stubbed.join()) bad.push(`${tag}: the kept part (with the stub) differs from the model`);
    const bank = peek(m, S('SPILL_TOP'))[0], nb2 = peek(m, S('SPILL_NB'))[0];
    if (nb2 !== nb + 1) bad.push(`${tag}: SPILL_NB ${nb2}, want ${nb + 1}`);
    const bb = bankBytes(m, bank), older = flat(exp.older), hdr = [nb ? blocks.at(-1).bank : peek(m, S('SPILL_TOP'))[0] === bank ? bb[0] : bb[0], exp.S & 255, exp.S >> 8, fk[1], fk[2], fk[3]];
    if (nb && bb[0] !== blocks.at(-1).bank) bad.push(`${tag}: prev ${bb[0]}, want ${blocks.at(-1).bank}`);
    if (bb[1] + 256 * bb[2] !== exp.S || [bb[3], bb[4], bb[5]].join() !== [fk[1], fk[2], fk[3]].join()) bad.push(`${tag}: header ${Array.from(bb.subarray(0, 6)).join()} want len ${exp.S} return ${fk.slice(1).join()}`);
    if (Array.from(bb.subarray(HDR, HDR + older.length)).join() !== older.join()) bad.push(`${tag}: the block's frames differ from the model`);
    const why = k.rebuild(); if (why.length) bad.push(`${tag}: manager: ${why[0]}`);
    if (release) { callSpill('spillfree'); const why2 = k.rebuild(); if (why2.length) bad.push(`${tag}: after SPILL_FREE: ${why2[0].slice(0, 120)}`); }
    return { frames: exp.kept.map((f, i) => (i === exp.kept.length - 1 ? { tag: T_CALL, bytes: [2, 0, 0, MAGIC], real: fk } : f)), bank, S: exp.S, older: exp.older, real: fk };
  };

  // (1) random sequences
  for (let t = 0; t < 60; t++) {
    const n = 8 + rnd(60), tags = Array.from({ length: n }, () => [T_FOR, T_CALL, T_CALL, T_PARAM, T_PARAM, T_WHEN][rnd(6)]);
    const H = [256, 400, 512, 800][rnd(4)];
    const frames = mkStack(tags); let used = 0, fit = 0; for (const f of frames) { if (used + f.bytes.length > H) break; used += f.bytes.length; fit++; }
    checkSpill(`random ${t}`, H, frames.slice(0, Math.max(fit, 1)), 0, [], true);
  }
  // (2) the boundaries, H = 512: S_max 256, S_min 64. The cut T_CALL is preceded (newer) by a PARAM and a FOR; the older part is exactly S bytes.
  const fillers = (s) => { const out = []; let r = s; while (r >= 9 && r % 4 !== 0) { out.push(T_PARAM); r -= 9; } while (r >= 4) { out.push(T_CALL); r -= 4; } if (r) throw new Error(`cannot make ${s}`); return out; };
  for (const [label, s] of [['S = S_max', 256], ['S_max - 3 (a 4 B frame less)', 252], ['S = S_min', 64], ['S = S_min + 1 frame', 68]]) {
    const frames = mkStack([T_PARAM, T_FOR, T_CALL, ...fillers(s)]);
    const x = checkSpill(`boundary ${label}`, 512, frames, 0, [], true);
    if (!x || x.S !== s) bad.push(`boundary ${label}: cut S ${x?.S}, want ${s}`);
  }
  // S_max + 1 frame: the cut frame leaves S_max + 4: skipped, the next older T_CALL (S_max) is taken
  { const x = checkSpill('S_max + 1 frame', 512, mkStack([T_PARAM, T_CALL, T_CALL, ...fillers(256)]), 0, [], true); if (!x || x.S !== 256) bad.push(`S_max + 1 frame: cut S ${x?.S}, want 256`); }
  // S_min - 1 frame (60): the only T_CALLs leave less than S_min: refused
  { const x = checkSpill('S_min - 1 frame', 512, mkStack([T_PARAM, T_CALL, ...fillers(60)]), 0, []); if (x) bad.push('S_min - 1 frame: a cut was made'); }
  // a cut whose kept part is Fk alone: the newest frame is a T_CALL leaving S in range
  { const x = checkSpill('kept = Fk alone', 512, mkStack([T_CALL, ...fillers(256)]), 0, [], true); if (!x || x.frames.length !== 1) bad.push(`kept = Fk alone: ${x?.frames.length} kept`); }
  // (3) refusals (each compared whole)
  checkSpill('SPILL_MAX reached', 512, mkStack([T_CALL, T_PARAM, T_CALL, ...fillers(200)]), MAX, Array.from({ length: MAX }, (_, i) => ({ bank: 40 + i })));
  checkSpill('S_max < 64', 100, mkStack([T_CALL, T_PARAM, T_CALL, T_PARAM, T_CALL, T_PARAM, T_CALL]), 0, []);
  checkSpill('no T_CALL', 512, mkStack(Array(20).fill(T_FOR)), 0, []);
  checkSpill('only PARAM and FOR frames in the range', 512, mkStack([T_CALL, ...Array(30).fill(T_PARAM)]), 0, [], true);
  // an unknown tag and an end past RT_BOT: the stack bytes are corrupted after planting (fail closed)
  { const frames = mkStack([T_FOR, T_FOR, T_FOR, T_FOR, T_FOR, T_FOR, T_FOR, T_FOR]); const { csp } = plant(512, frames); poke(m, csp + 24, [9]); const snap = everything(); const r = callSpill('spillout');
    if (!r.carry || everything() !== snap) bad.push('an unknown tag was not refused with nothing changed'); nRefuse++; }
  { const frames = mkStack([T_FOR, T_FOR, T_FOR, T_FOR, T_FOR]); const { csp } = plant(512, frames); w(S('VM_CSP'), csp + 5); const snap = everything(); const r = callSpill('spillout');   // frames now end 5 B past RT_BOT
    if (!r.carry || everything() !== snap) bad.push('an end past RT_BOT was not refused with nothing changed'); nRefuse++; }

  // (4) three nested blocks, then the refills in order; compare the stack byte for byte with the model at every step
  const H = 512, bankList = [];
  let live = mkStack([T_PARAM, T_CALL, T_PARAM, T_FOR, T_CALL, ...fillers(256)]);   // the first spill
  const blocks = [], saved = [];
  for (let level = 0; level < 3; level++) {
    const x = checkSpill(`chain spill ${level}`, H, live, blocks.length, blocks);
    if (!x) { bad.push(`chain spill ${level} refused`); break; }
    blocks.push({ bank: x.bank, S: x.S, older: x.older, real: x.real }); saved.push(x.frames); bankList.push(x.bank);
    // the program goes on: new frames on top of the kept part (a callee), enough that the next spill has an older part again
    const grow = mkStack([T_PARAM, T_FOR, T_CALL, T_PARAM, T_CALL, T_PARAM, T_FOR, T_CALL, ...fillers(100)]);
    live = [...grow, ...x.frames];
    let tot = flat(live).length; while (tot > H) { live.shift(); tot = flat(live).length; }
  }
  if (new Set(bankList).size !== bankList.length) bad.push(`blocks share a bank: ${bankList.join(',')}`);
  const whyChain = k.rebuild(); if (whyChain.length) bad.push(`three blocks held: ${whyChain[0]}`);
  const freeHeld = peek(m, S('MGR_FREE_CNT'))[0];
  for (let level = blocks.length - 1; level >= 0; level--) {
    const b = blocks[level];
    // the stub returned: VM_CSP = RT_BOT, then SPILL_IN
    w(S('VM_CSP'), BOT); w(S('VM_IP'), 0);
    const r = callSpill('spillin');
    nRefill++;
    const older = flat(b.older), csp = w16(m, S('VM_CSP'));
    if (csp !== BOT - older.length) bad.push(`refill ${level}: VM_CSP ${hex(csp)}, want ${hex(BOT - older.length)}`);
    if (Array.from(peek(m, csp, older.length)).join() !== older.join()) bad.push(`refill ${level}: the stack differs from the block's frames`);
    if (r.a !== b.real[3] || w16(m, S('VM_IP')) !== (b.real[1] | (b.real[2] << 8))) bad.push(`refill ${level}: A ${r.a}, VM_IP ${hex(w16(m, S('VM_IP')))}, want bank ${b.real[3]} address ${hex(b.real[1] | (b.real[2] << 8))}`);
    if (peek(m, S('SPILL_NB'))[0] !== level) bad.push(`refill ${level}: SPILL_NB ${peek(m, S('SPILL_NB'))[0]}`);
    if (level > 0 && peek(m, S('SPILL_TOP'))[0] !== blocks[level - 1].bank) bad.push(`refill ${level}: SPILL_TOP ${peek(m, S('SPILL_TOP'))[0]}, want ${blocks[level - 1].bank}`);
    if (!k.freeSet().has(b.bank)) bad.push(`refill ${level}: bank ${b.bank} is not free again`);
    // the oldest frame of what came back is the stub of the next older block (or the true bottom): its real return is that block's header
    if (level > 0) { const oldest = Array.from(peek(m, BOT - 4, 4)); if (oldest.join() !== [2, 0, 0, MAGIC].join()) bad.push(`refill ${level}: the oldest frame is ${oldest.join()}, not a stub`); }
    const why = k.rebuild(); if (why.length) bad.push(`after refill ${level}: ${why[0]}`);
  }
  if (peek(m, S('MGR_FREE_CNT'))[0] !== freeHeld + 3) bad.push(`three refills freed ${peek(m, S('MGR_FREE_CNT'))[0] - freeHeld} banks, want 3`);
  // SPILL_FREE: three blocks again, then the exit hook's call gives them all back
  { const f0 = peek(m, S('MGR_FREE_CNT'))[0]; let live2 = mkStack([T_PARAM, T_CALL, T_PARAM, T_FOR, T_CALL, ...fillers(256)]); const bl = [];
    for (let level = 0; level < 3; level++) { const x = checkSpill(`free setup ${level}`, H, live2, bl.length, bl); if (!x) break; bl.push({ bank: x.bank }); live2 = [...mkStack([T_PARAM, T_FOR, T_CALL, T_PARAM, T_CALL, T_PARAM, T_FOR, T_CALL, ...fillers(100)]), ...x.frames]; let tot = flat(live2).length; while (tot > H) { live2.shift(); tot = flat(live2).length; } }
    const r = callSpill('spillfree');
    if (peek(m, S('SPILL_NB'))[0] !== 0 || peek(m, S('MGR_FREE_CNT'))[0] !== f0) bad.push(`SPILL_FREE: SPILL_NB ${peek(m, S('SPILL_NB'))[0]}, free ${peek(m, S('MGR_FREE_CNT'))[0]} (want 0 and ${f0})`);
    const why = k.rebuild(); if (why.length) bad.push(`after SPILL_FREE: ${why[0]}`); void r; }
  // (L1) SPILL_IN fails closed: on its own machine, because the call is stopped at GATE_ERR with bank 0 still shown (the end-of-unit invariant would see it)
  { const m3 = ctx.machine('full', { images: 'build', invariant: { off: 'the call is stopped at GATE_ERR (error 7) with bank 0 shown' } }), k3 = mgrKit(m3, SY), st3 = m3.cpu.state, w3 = (a, v) => poke(m3, a, [v & 255, (v >> 8) & 255]);
    const e = S('SPILL_E_IN'), tryIn = () => { poke(m3, STUB, stub); poke(m3, STUB + 8, [e & 255, e >> 8]); let err = null; k3.K.call(STUB, {}, { maxInstr: 1_000_000, each: (n, pc) => { if (pc === gateErr) { err = st3.a; st3.pc = k3.K.SPIN; } } }); return err; };
    w3(S('RT_BOT'), BOT); w3(S('VM_CSP'), BOT); w3(S('VM_IP'), 0x4444); poke(m3, S('SPILL_NB'), [0]);
    let err = tryIn();
    if (err !== 7 || w16(m3, S('VM_IP')) !== 0x4444) bad.push(`SPILL_IN with SPILL_NB = 0: error ${err}, VM_IP ${hex(w16(m3, S('VM_IP')))} (want 7 and untouched)`);
    poke(m3, S('SPILL_NB'), [1]); poke(m3, S('SPILL_TOP'), [40]); w3(S('VM_CSP'), BOT - 40); err = tryIn();
    if (err !== 7) bad.push(`SPILL_IN with VM_CSP not at RT_BOT: error ${err}, want 7`); }

  // (3, the floor) a claim refused: the manager is drained to its floor, then a spill refuses with nothing changed
  { const m2 = ctx.machine('full', { images: 'build' }), k2 = mgrKit(m2, SY); const st2 = m2.cpu.state; void st2;
    for (let i = 0; i < 200; i++) if (k2.code().carry) break;
    const snapM = k2.snap();
    const w2 = (a, v) => poke(m2, a, [v & 255, (v >> 8) & 255]), frames = mkStack([T_PARAM, T_FOR, T_CALL, T_CALL, ...fillers(256)]), bytes = flat(frames);
    w2(S('RT_BOT'), BOT); w2(S('RT_LIMIT'), BOT - 512); poke(m2, BOT - bytes.length, bytes); w2(S('VM_CSP'), BOT - bytes.length);
    const e = S('SPILL_E_OUT'); poke(m2, STUB, stub); poke(m2, STUB + 8, [e & 255, e >> 8]);
    const before = Array.from(peek(m2, 0xA000, 0x4000)).join(), r = k2.K.call(STUB, { b: 0x12, c: 0x34 });
    if ((r.f & 1) !== 1 || k2.snap() !== snapM || Array.from(peek(m2, 0xA000, 0x4000)).join() !== before || (r.b << 8 | r.c) !== 0x1234) bad.push('a spill at the floor was not refused with nothing changed (or BC was lost)');
    nRefuse++; }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `${nSpill} spills equal the model byte for byte (random, boundaries S_max/S_min, kept = Fk alone, three nested blocks), BC and the pushed word kept, [RT_BOT,$DFFF] untouched; ${nRefuse} refusals change nothing (SPILL_MAX, S_max < 64, no cut, unknown tag, end past RT_BOT, the floor); ${nRefill} refills return the block, the real return and the bank in order; SPILL_FREE gives all back; SPILL_IN fails closed with error 7` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p64-spill');
