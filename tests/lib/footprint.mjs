// P0.3: byte-footprint capture (child side) and packing. Installs hooks on one machine, before its first instruction.
// Recorded: every byte the CPU fetched or read from a ROM image (HOME, EXROM, command banks), as (image key, offset).
import { sha256 } from './inputs.mjs';
import { fenceUnit, fenceUnitFault } from './fence.mjs';

const RAM = 0, IMAGE = 1, COPY = 2, OPEN = 3;
const CHUNK = 8192, MOST_FIRST_BANKS = 224;   // register $18 reports at most 224 [R mapper.js read()]: the copy bank is `min(bankCount, 224) - 1` [P1.1 review finding 8]
// The bank NUMBER of new RAM bank `n` (an index from 0) [R mapper.js:25]; mem.slots holds numbers, not indexes [P0.3 code review F5e].
const ramBank = (n) => (n < 0xE0 ? n : ((1 + Math.floor((n - 0xE0) / 255)) << 8) | ((n - 0xE0) % 255));

export function createRecorder() {
  return {
    images: new Map(),   // key -> { role, sha, length, src, bytes }
    fp: new Map(),       // key -> Uint8Array(length), 1 = touched
    flags: new Set(),
    inputs: [],
    errors: [],
    machines: [],        // { id, m, f, r, counts }: the machines not yet released
    made: 0,             // machines ever built
    imagesLoaded: false, declared: false,   // ctx.images called; ctx.noMachine called
    ring: new Uint32Array(64), ringPos: 0,   // last 64 M1 fetch addresses, over every machine and every kind of run
  };
}

// An image passed to a machine: one key per distinct (role, source file, bytes): `home`, then `home#1` ... Equal bytes from two files
// are two keys, so each file is checked by `decide` and `--why` [P0.3 code review F1]. Bytes with no source file (not from ctx) key by hash.
export function addImage(rec, role, bytes) {
  const sha = sha256(bytes), src = bytes.src ?? null, from = bytes.from ?? null;
  let n = 0;
  for (const [key, img] of rec.images) {
    if (img.role !== role) continue;
    if (img.sha === sha && img.src === src && img.from === from) return key;
    n++;
  }
  const key = n === 0 ? role : `${role}#${n}`;
  rec.images.set(key, { role, sha, length: bytes.length, src, from, bytes });
  rec.fp.set(key, new Uint8Array(bytes.length));
  return key;
}

// imgs: { home, ex, banks } as { key, bytes } or undefined. opts: { copyLoop: {start, end} | null, forceCopyBank, invariant (P1.1: the end-of-unit invariant is on), fence (false: no phase fence, for a deliberately broken control machine) }.
export function installHooks(rec, m, imgs, opts = {}) {
  const bus = m.bus, cb = bus.cpuBus, map = bus.map, st = m.cpu.state;
  const mem = m.added?.memory ?? null, dma = m.added?.dma ?? null;
  const copyBank = mem ? Math.min(mem.bankCount, MOST_FIRST_BANKS) - 1 : -1;
  const copyNum = copyBank >= 0 ? ramBank(copyBank) : -1;
  const copyLoop = opts.copyLoop ?? null;
  // From the moment a copy loop is declared the copy-bank rules are unconditional: the shim reads the copy bank before slot 0 shows it
  // (the $12 window) and after slot 0 is changed back, so the slot-0 condition would miss both [F5a].
  const copyRules = copyLoop !== null || opts.forceCopyBank === true;
  const homeFp = imgs.home ? rec.fp.get(imgs.home.key) : null;

  // Buffers that are RAM, never recorded.
  const ram = new Set([m.memory.ram.buffer]);
  for (const b of [mem?.ram, mem?.system, m.added?.video?.ram]) if (b) ram.add(b.buffer);
  const bufInfo = new Map(); // buffer -> { role, key } | 'unknown'
  const unknownSeen = new Set();

  function ofBuffer(buf) {
    if (bufInfo.has(buf)) return bufInfo.get(buf);
    let found = 'unknown';
    const whole = new Uint8Array(buf);
    for (const role of ['home', 'ex', 'banks']) {
      const img = imgs[role];
      if (img && img.bytes.length === whole.length && Buffer.compare(whole, img.bytes) === 0) { found = { role, key: img.key }; break; }
    }
    bufInfo.set(buf, found);
    return found;
  }
  function classify(view) {
    if (view === bus.open) return { kind: OPEN };
    if (view === bus.sink || ram.has(view.buffer)) {
      if (mem && view.buffer === mem.ram.buffer && view.byteOffset === copyBank * CHUNK) return { kind: COPY };
      return { kind: RAM };
    }
    const b = ofBuffer(view.buffer);
    if (b === 'unknown') {
      if (!unknownSeen.has(view.buffer)) {
        unknownSeen.add(view.buffer);
        rec.errors.push(`unidentified memory buffer mapped (${view.buffer.byteLength} bytes, view offset ${view.byteOffset}); a patched copy of a stock chunk means a stock door fired`);
      }
      return { kind: RAM };
    }
    return { kind: IMAGE, role: b.role, key: b.key, fp: rec.fp.get(b.key), base: view.byteOffset, fence: opts.fence === false ? null : fenceUnit(rec.images.get(b.key)) };
  }

  // The copy-loop exclusion [F5c, F5d]: a data read of HOME chunk 0 is left out only when the loop is the one running: pc in range, the
  // address is HL, and DE writes into the copy bank at the same offset. A shim bug (wrong bank, wrong offset) or an interrupt vector read
  // taken with pc still on the LDIR does not qualify.
  const inCopy = (addr) => {
    // The core advances pc at fetch, so the data read of an instruction in [start, end) happens with pc in (start, end]: the LDIR's own read at
    // start+2. pc === start is the instruction BEFORE the loop (or an interrupted LDIR's vector read after stepBack) [final fix pass N3].
    if (!mem || st.pc <= copyLoop.start || st.pc > copyLoop.end) return false;
    if (addr !== ((st.h << 8) | st.l)) return false;
    const de = (st.d << 8) | st.e, w = map.write[de >>> 13];
    return w.buffer === mem.ram.buffer && w.byteOffset === copyBank * CHUNK && (de & 0x1FFF) === (addr & 0x1FFF);
  };

  const cv = new Array(8).fill(null), ci = new Array(8).fill(null);
  let mismatches = 0, fenced = 0;
  function note(addr, value, isFetch) {
    const c = addr >>> 13, view = map.read[c];
    let inf;
    if (view === cv[c]) inf = ci[c]; else { inf = classify(view); cv[c] = view; ci[c] = inf; }
    const off = addr & 0x1FFF;
    if (inf.kind === IMAGE) {
      if (!isFetch && copyLoop !== null && inf.role === 'home' && inf.base === 0 && inCopy(addr)) return;
      if (view[off] !== value && mismatches++ < 4) rec.errors.push(`footprint attribution: addr $${addr.toString(16)} read $${value.toString(16)}, view holds $${view[off].toString(16)}`);
      inf.fp[inf.base + off] = 1;
      if (isFetch && c === 1 && inf.fence !== null) { const fault = fenceUnitFault(inf.fence, inf.base + off, addr); if (fault && fenced++ < 4) rec.errors.push(fault); }   // c === 1: $2000-$3FFF
    } else if (inf.kind === COPY) {
      // The RAM copy of HOME chunk 0, seen in any chunk, is HOME at `off`: always once a copy loop is declared, else only while slot 0 shows it.
      if (homeFp !== null && (copyRules || mem.slots[0] === copyNum)) homeFp[off] = 1;
    } else if (inf.kind === OPEN) {
      if (c === 1 && mem && mem.command !== null) rec.flags.add('beyond-banks');
    }
  }

  const counts = { fetch: 0, read: 0, f55: 0 };
  const origFetch = cb.fetch, origRead = cb.read;
  // Both arguments are forwarded, as HW's slot counter does [R z80.js:60].
  const f = (addr, ir) => { const v = origFetch(addr, ir); counts.fetch++; rec.ring[rec.ringPos++ & 63] = addr; note(addr, v, true); return v; };
  const r = (addr) => { const v = origRead(addr); counts.read++; note(addr, v, false); return v; };
  cb.fetch = f; cb.read = r;
  // The $0055 fetch count (P1.1 review finding 7): a second watcher on a fetch address the doors already watch, on a machine that has doors. The
  // fetch wrapper above is not touched.
  if (m.added?.doors) bus.watchFetches([0x0055], () => { counts.f55++; });
  rec.machines.push({ id: rec.made++, m, f, r, counts, inv: opts.invariant === true, gate: opts.gate ?? null, win: opts.win ?? null, appBank: opts.appBank ?? null });
  // P5.2 (note section 8): the pool-shown invariant. An array access leaves a data pair in slots 2-3; whatever reads the program or the symbol table must see the pool pair.
  // At each fetch of the listed pool readers (address, the command bank that must be shown for an address above slot 0) the two slots equal WIN_POOL_LO/HI, once the windows are up (WIN_FIT != 0).
  const pool = opts.pool ?? null;
  if (pool && mem) {
    let hits = 0;
    for (const [name, addr, command, csReader] of pool.at) bus.watchFetches([addr], () => {
      if ((addr >= 0x2000 && mem.command !== command) || m.memory.ram[pool.fit] === 0) return;
      const lo = m.memory.ram[pool.lo], hi = m.memory.ram[pool.hi];
      // P6.2: a compile-space reader (SYM_FIND) may also see slot 2 on a held compile bank (RAM_MAP[$FE - i], i < MGR_CSP_N); slot 3 is the pool's in every case
      const csBank = csReader && m.memory.ram[pool.csn] > 0 && Array.from({ length: m.memory.ram[pool.csn] }, (_, i) => m.memory.ram[pool.map + m.memory.ram[pool.csb] - i]).includes(mem.slots[2]);
      if ((mem.slots[3] !== hi || (mem.slots[2] !== lo && !csBank)) && hits++ < 4) rec.errors.push(`pool-shown invariant: at ${name} slots 2,3 show ${mem.slots[2]},${mem.slots[3]}, the pool pair is ${lo},${hi}`);
    });
  }
  // bankDump(m, copyBank) reads the added RAM directly [R tools/machine.mjs bankDump]: with the copy rules on, that is a look at all of HOME chunk 0 [F5b].
  m.onBankDump = (bank) => { if (copyRules && bank === copyBank && homeFp) homeFp.fill(1, 0, CHUNK); };

  // DMA rule: DMA reads of added RAM do not go through cpuBus [R dma.js:43-44], so a read of the copy bank would escape the footprint.
  if (dma && mem) {
    const d = new Uint8Array(16); let idx = 0;
    const wr = dma.write, rd = dma.read, rs = dma.reset;
    const check = () => {
      if (!(copyRules || mem.slots[0] === copyNum) || d[0] !== 1) return;
      const src = d[1] | (d[2] << 8) | (d[3] << 16), len = d[8] | (d[9] << 8) | (d[10] << 16), lo = copyBank * CHUNK;
      if (len > 0 && src < lo + CHUNK && src + len > lo) {
        const msg = 'DMA read of the copy bank';
        rec.errors.push(msg);
        throw new Error(msg);
      }
    };
    dma.write = (reg, value, tick) => {
      if (reg === 0xF2) idx = value & 15;
      else if (reg === 0xF3) { if (idx < 12) d[idx] = value; idx = (idx + 1) & 15; }
      else if (reg === 0xF1 && value === 1) check();
      return wr.call(dma, reg, value, tick);
    };
    dma.read = (reg, tick) => { if (reg === 0xF3) idx = (idx + 1) & 15; return rd.call(dma, reg, tick); };
    dma.reset = (...a) => { d.fill(0); idx = 0; return rs.apply(dma, a); };
  }
}

// A unit that builds a machine per boundary (the t4 sel-isr units) releases each one when it is done with it: the end-of-unit checks of that machine
// run now (its problems go to rec.errors) and the recorder drops it, so its memory can be collected. The footprint (rec.fp) is per image and stays.
// The machine must not be run or read after this.
export function releaseMachine(rec, m) {
  const i = rec.machines.findIndex((e) => e.m === m);
  if (i < 0) throw new Error('release: not a machine of this unit, or released already');
  const one = rec.machines.splice(i, 1);
  rec.errors.push(...hookProblems(rec, one), ...invariantProblems(rec, one));
}

// At the end of a unit (or at a release): the hooks are still ours and were used.
export function hookProblems(rec, list = rec.machines) {
  const out = [];
  list.forEach(({ id: i, m, f, r, counts }) => {
    if (m.bus.cpuBus.fetch !== f || m.bus.cpuBus.read !== r) out.push(`machine ${i}: footprint hooks were displaced`);
    if (counts.fetch === 0 || counts.read === 0) out.push(`machine ${i}: footprint hooks saw no ${counts.fetch === 0 ? 'fetch' : 'read'} (the machine never ran?)`);
  });
  return out;
}

// P1.1: the slot-0 invariant at the end of a unit (PLAN 1.3, 7.1), for each machine that has it on. Reads the parts directly (no port traffic, no footprint).
// -> [{ check, text }]; check is one of slot0, protect, startups, vectors, entries, errors, command.
export function invariantFaults(rec, list = rec.machines) {
  const out = [];
  list.forEach(({ id: i, m, inv, gate, win, appBank, counts }) => {
    if (!inv) return;
    const mem = m.added.memory, d = m.added.doors, c = m.added.commands;
    const want = ramBank(Math.min(mem.bankCount, MOST_FIRST_BANKS) - 1), got = mem.slots[0];
    const add = (check, text) => out.push({ check, text: `machine ${i}: invariant: ${text}` });
    if (got !== want) add('slot0', `slot 0 shows $${got.toString(16)}, not the RAM copy $${want.toString(16)}`);
    if ((mem.read(0x19) & 1) === 0) add('protect', 'slot 0 is not write-protected ($19 bit 0 clear)');
    if (d && d.seen.startups !== 0) add('startups', `doors.seen.startups = ${d.seen.startups}`);
    if (d && d.seen.vectors !== 0) add('vectors', `doors.seen.vectors = ${d.seen.vectors}`);
    if (c && c.seen.entries.some((n) => n !== 0)) add('entries', `commands.seen.entries = [${c.seen.entries.join(',')}]`);
    if (c && c.seen.errors !== 0) add('errors', `commands.seen.errors = ${c.seen.errors}`);
    // P4.1 (owner ruling 2026-12-11): the $0055 fetch count is a hard check, 0 in every unit since P1.1 (the count exists only on a machine with doors, line 124)
    if (d && counts.f55 !== 0) add('fetch55', `a fetch at $0055 (count ${counts.f55}): the door at $0055 saw an instruction fetch`);
    // The app build waits for its keys inside its own bank 7 (docs/parts/APP.md): a unit may end there, with the gate's shadow saying so.
    const inApp = appBank !== null && mem.command === appBank;
    if (mem.command !== null && !inApp) add('command', `a command bank (${mem.command}) is shown over slot 1`);
    // P2.3 (P2.2 code review L5): the gate's RAM cells (addresses from the build's home.sym). No unit ends inside a far call, so at the end they are $C3 and $FF.
    if (win && m.memory.ram[win.fit] !== 0) {   // P4.3: shadow-agree (the shadows are slot-7 cells: stock RAM)
      for (let k = 0; k < 3; k++) { const sh = m.memory.ram[win.sh + k], reg = mem.slots[2 + k]; if (sh !== reg) add('winshadow', `window shadow ${k + 2} is $${sh.toString(16)} but the slot register shows $${reg.toString(16)}`); }
    }
    if (gate) {
      const jp = m.memory.ram[gate.jp], shown = m.memory.ram[gate.shown];
      if (jp !== 0xC3) add('gatejp', `GATE_JP is $${jp.toString(16)}, not $C3`);
      if (shown !== (inApp ? appBank : 0xFF)) add('gateshown', `GATE_SHOWN is $${shown.toString(16)}, not $${(inApp ? appBank : 0xFF).toString(16)}`);
    }
  });
  return out;
}
// The problems for ctxProblems, and one log line per machine with the counts (the $0055 fetch count included).
export function invariantProblems(rec, list = rec.machines) {
  list.forEach((entry) => {
    const { id: i, m, counts, inv } = entry;
    if (!inv || entry.logged) return; // one log line per machine, even if this runs twice
    entry.logged = true;
    const mem = m.added.memory, d = m.added.doors, c = m.added.commands;
    rec.logLines?.push(`invariant: machine ${i}: slot0=${mem.slots[0]} protect=${mem.read(0x19)} startups=${d?.seen.startups} vectors=${d?.seen.vectors} entries=${c ? c.seen.entries.reduce((a, b) => a + b, 0) : 0} errors=${c?.seen.errors} fetch55=${counts.f55}`);
  });
  return invariantFaults(rec, list).map((f) => f.text);
}

// Run-length packing: [[start, end), ...].
export function pack(arr) {
  const out = [];
  for (let i = 0; i < arr.length;) {
    if (!arr[i]) { i++; continue; }
    let j = i; while (j < arr.length && arr[j]) j++;
    out.push([i, j]); i = j;
  }
  return out;
}
export const footprintBytes = (runs) => runs.reduce((n, [s, e]) => n + (e - s), 0);
