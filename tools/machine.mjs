// P0.2: the single library through which every LeapNext tool and test builds and drives a machine.
// Imports only vendor/hw-core/core/*.js and vendor/hw-core/tests/lib.mjs (pinned by tools/pin.mjs); changes neither.
import { putSource, storeBytes, chain as srcChain, record as srcRecord } from './srcstore.mjs';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

// vendor/ is made by tools/pin.mjs; say so instead of a raw ENOENT (P0.2b).
for (const d of ['roms', 'core']) {
  if (!existsSync(new URL(`../vendor/hw-core/${d}`, import.meta.url))) throw new Error('vendor/ is missing: run node tools/pin.mjs');
}
const { machineFor, bootsStockRom } = await import('../vendor/hw-core/core/config.js');
const { createMemoryDisk, createSlowDisk, createFailingDisk, PENDING } = await import('../vendor/hw-core/core/storage-part.js');
const { leapText, screenText: stockScreenText } = await import('../vendor/hw-core/tests/lib.mjs');

const roms = (n) => new Uint8Array(readFileSync(new URL(`../vendor/hw-core/roms/${n}`, import.meta.url)));
export const ROMS = {
  stock: { home: roms('ts2068-0.rom'), ex: roms('ts2068-1.rom') },
  commands: roms('commands.bin'),
  leap: { home: roms('leap-0.rom'), ex: roms('leap-1.rom') },
};

const RING = 1 << 16; // trace ring size (power of two)
const rings = new WeakMap(); // machine -> { pcs: Int32Array, n: number } (n = instructions stepped by stepInstruction)

// stepInstruction wrapper: records the PC before each instruction (the trace) and counts instructions.
function traced(m) {
  const ring = { pcs: new Int32Array(RING), n: 0 };
  rings.set(m, ring);
  const step = m.stepInstruction.bind(m), st = m.cpu.state;
  m.stepInstruction = () => { ring.pcs[ring.n++ & (RING - 1)] = st.pc; step(); };
  return m;
}

export function fullSlots({ speed = 1, memory = 'plus-512k' } = {}) {
  return { rom: 'stock-commands', speed, contention: 'measured', memory, video: 'scld2', sound: 'ay-8912', extras: 'none' };
}

// The full machine: SCLD 2, added RAM, command ROM `banks` (a multiple of 8,192 bytes), storage and network parts.
export function fullMachine({ home, ex, banks, memory = 'plus-512k', speed = 1, disk = createMemoryDisk(), net = null } = {}) {
  if (!banks || !banks.length) throw new Error('fullMachine: banks (the command ROM) is required');
  const m = machineFor(fullSlots({ speed, memory }), { home, ex, commands: banks }, { storageHost: disk, netHost: net });
  return traced(m);
}

// The oracle machine: no new parts, so no doors (HW core/config.js:128-130).
export function plainMachine({ home, ex } = {}) {
  const slots = { rom: 'stock', speed: 1, contention: 'measured', memory: 'stock-48k', video: 'scld', sound: 'ay-8912', extras: 'none' };
  return traced(machineFor(slots, { home, ex }));
}

// Does the stock ROM still reach its start-up screen on the full machine fitted with commands.bin? (HW's boot check)
export function bootsStock(slots = fullSlots()) {
  return bootsStockRom(slots, { ...ROMS.stock, commands: ROMS.commands });
}

// sjasmplus .sym files -> Map name -> address. Rule of LP qharness.load_syms: `NAME: EQU 0x...`, first one wins.
export function syms(...paths) {
  const out = new Map();
  for (const p of paths) {
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      const t = line.trim().split(/\s+/);
      if (t.length >= 3 && t[1] === 'EQU') {
        const name = t[0].replace(/:+$/, '');
        if (!out.has(name)) out.set(name, parseInt(t[2], 16));
      }
    }
  }
  return out;
}

// Steps instructions until pc is in pcSet (checked after each instruction, so at least one is stepped) or the budget is spent.
// home (P4.4-2): the addresses are HOME chunk-1 labels (the shell's), and a command bank over slot 1 holds other code at the same addresses: a hit there counts only while no bank is shown.
export const homeShown = (m) => !m.added?.memory || m.added.memory.command === null || m.added.memory.command === undefined;
export const atHome = (m, pc) => pc < 0x2000 || pc > 0x3FFF || homeShown(m);
export function runUntil(m, pcSet, { maxInstr = 80_000_000, home = false } = {}) {
  const set = pcSet instanceof Set ? pcSet : new Set(pcSet), st = m.cpu.state;
  let instr = 0;
  while (instr < maxInstr) {
    m.stepInstruction(); instr++;
    if (set.has(st.pc) && (!home || atHome(m, st.pc))) return { pc: st.pc, instr, status: 'HIT' };
  }
  return { pc: st.pc, instr, status: 'BUDGET' };
}
export function runFrames(m, n) { for (let i = 0; i < n; i++) m.runFrame(); }

function stockRange(addr, n) {
  if (!(addr >= 0x4000 && n >= 0 && addr + n <= 0x10000)) throw new Error(`address range $${addr.toString(16)}+${n} is outside stock RAM $4000-$FFFF`);
}
// P4.3: poke/peek/w16 follow the CPU's view for a chunk that shows an added-memory bank (slots 2-7 not $FF), and use stock RAM for every other chunk
// (the oracle machine, which has no added memory, and a stock slot, take the old path unchanged). A bank that is not fitted reads $FF and ignores writes.
const winOf = (m, c) => { const mem = m.added?.memory; return mem && c >= 2 && mem.slots[c] !== 0xFF ? m.bus.map.read[c] : null; };
function span(m, addr, n, fn) {   // fn(view, offset, count, done) for each run inside one 8K chunk
  let done = 0;
  while (done < n) {
    const a = addr + done, c = a >> 13, off = a & 0x1FFF, k = Math.min(n - done, 0x2000 - off);
    fn(winOf(m, c), a, off, k, done); done += k;
  }
}
export function poke(m, addr, bytes) {
  bytes = Uint8Array.from(bytes); stockRange(addr, bytes.length);
  span(m, addr, bytes.length, (view, a, off, k, done) => {
    if (view === null) m.memory.ram.set(bytes.subarray(done, done + k), a);
    else if (view !== m.bus.open && view !== m.bus.sink) view.set(bytes.subarray(done, done + k), off);
  });
}
export function peek(m, addr, n = 1) {
  stockRange(addr, n);
  const out = new Uint8Array(n);
  span(m, addr, n, (view, a, off, k, done) => { out.set(view === null ? m.memory.ram.subarray(a, a + k) : view.subarray(off, off + k), done); });
  return out;
}
export function w16(m, addr) { const b = peek(m, addr, 2); return b[0] | (b[1] << 8); }
// P4.5: stock RAM whatever the windows show: what PEEK, POKE, USR and ... CODE use at $4000-$9FFF (PLAN 1.7).
export function stockPeek(m, addr, n = 1) { stockRange(addr, n); return m.memory.ram.slice(addr, addr + n); }
export function stockPoke(m, addr, bytes) { bytes = Uint8Array.from(bytes); stockRange(addr, bytes.length); m.memory.ram.set(bytes, addr); }

// P4.3: show a bank in a slot as the mapper's own register write does (slot register $10+n; $FF = stock). For tests that need a window without running the ROM.
export function showSlot(m, slot, bank) { m.added.memory.write(0x10 + slot, bank); }

// What the CPU sees (through the mapper and the bus), n bytes from addr. Costs bus time: use at checkpoints or at the end of a unit.
export function readMapped(m, addr, n = 1) {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = m.bus.cpuBus.read((addr + i) & 0xFFFF);
  return out;
}

// Sets (down = true) or clears (down = false) keys in the keyboard matrix; 0 bit = down. keys: [[row, bit], ...];
// CAPS SHIFT = [0, 0], SPACE = [7, 0].
export function pressKeys(m, keys, down) {
  for (const [row, bit] of keys) {
    if (down) m.keyboard.matrix[row] &= ~(1 << bit) & 0xFF; else m.keyboard.matrix[row] |= 1 << bit;
  }
}

// As LP qharness.call_routine: the return address goes at retSlot, SP = retSlot, PC = addr.
export function callRoutine(m, addr, { retSlot = 0xFF00, retTo } = {}) {
  if (retTo === undefined) throw new Error('callRoutine needs retTo');
  poke(m, retSlot, [retTo & 255, retTo >> 8]);
  const s = m.cpu.state;
  s.sp = retSlot; s.pc = addr; s.halted = 0;
}

// For each code: run to IO_READ_KEY if not already there, write KBD_LASTK = code and KBD_KEYHIT = 1, then step until the PC
// has left IO_READ_KEY with KBD_KEYHIT = 0. An interrupt taken at the stop returns to IO_READ_KEY with the key still unread;
// that is not a new wait. Leap's own ROM on the plain machine only. Matrix typing on the full machine comes later (P3.2).
export function typeKeys(m, sym, codes, { maxInstr = 60_000_000 } = {}) {
  const iok = sym.get('IO_READ_KEY'), last = sym.get('KBD_LASTK'), hit = sym.get('KBD_KEYHIT'), st = m.cpu.state, ram = m.memory.ram;
  if (iok === undefined || last === undefined || hit === undefined) throw new Error('typeKeys: IO_READ_KEY, KBD_LASTK or KBD_KEYHIT missing from the symbols');
  for (const code of codes) {
    if (st.pc !== iok && runUntil(m, [iok], { maxInstr }).status !== 'HIT') throw new Error('typeKeys: no key wait reached');
    poke(m, last, [code]); poke(m, hit, [1]);
    let n = 0;
    do {
      if (++n > maxInstr) throw new Error('typeKeys: the key was not taken within the budget');
      m.stepInstruction();
    } while (st.pc === iok || ram[hit] !== 0);
  }
}

// Leap's symbols: exrom.sym first, then test_basic.sym (as LP's harness does); dir is a build directory.
export const leapSyms = (dir) => syms(dir + '/exrom.sym', dir + '/test_basic.sym');

export const screenText = (m) => leapText(m, ROMS.leap.home);
// P3.1: the chip picture. The text driver draws on the SCLD 2 chip (mode 2), not in stock memory, so the screen is read from the chip's picture RAM and cell records,
// and given back in the stock layout (the 6,912 bytes of $4000-$5AFF: bitmap, then attributes), so that every reader of a stock screen (leapScreen, splitBitmap,
// screenFields, the glyph matcher) reads it unchanged. A pixel is SET when it is not its cell's paper colour (the rule of question $81, "set = not paper"; BRIGHT
// shades colours 0-7 to 8-15); the attribute byte is ink | paper << 3 | BRIGHT (flags bit 2) << 4 | FLASH (flags bit 3) << 4. First it draws the watch's pending marks
// (video.freeAt: a flush without a stall), because the simulator draws marked cells once a frame or before the next command. `purity` (a property of the image) counts the
// pixels of rows 0-22 whose colour is neither the cell record's ink nor its paper (the compared field of PLAN 3.1's colour rule). A machine without SCLD 2 in mode 2
// (the oracle's plain machine, or a full machine before the first CLS) gives its stock memory as it is.
// P4.7a: the editor runs in mode 4 (64 x 24). Mode 4 is read as a 32 x 24 picture, and only when nothing would be dropped: columns 32-63 of rows 0-22 are blank paper (colour 7), and of row 23
// columns 29-60 are blank bar (ink 7 on 0) when the row is a bar (column 0 has paper 0), else blank paper; row 23 is columns 0-28 followed by 61-63. Anything else throws, as every other wide mode does (use chipWide).
export function chipPicture(m) {
  const v = m.added?.video, img = new Uint8Array(6912);
  if (v && m.added?.startup && v.mode === 4) return chipNarrow4(m, v);
  // P3.3: mode 1 (256x192 in 16 colours, 4-bit pixels, 128 bytes a line [D SCLD2_REGISTERS.md]) is read exactly too; modes 3-6 have no stock layout and give the stock memory as before (chipWide reads them).
  // P3.6 (plan review L9): the stock memory is never the picture of a full machine in a wide mode; a read of it there would be the user's stale RAM, so it is an error (chipWide reads modes 3-6; t3.mjs snap marks them).
  if (v && m.added?.startup && v.mode >= 3) throw new Error(`chipPicture: chip mode ${v.mode} has no stock layout (the stock memory is not the picture): use chipWide`);
  if (!v || (v.mode !== 2 && v.mode !== 1)) { img.set(m.memory.ram.subarray(0x4000, 0x5B00)); return img; }
  v.freeAt(m.bus.ticks);
  const base = v.drawn * 196608, vram = v.ram, mask = v.mode === 1 ? 15 : 255;
  const px = v.mode === 1 ? (y, x) => { const b = vram[base + y * 128 + (x >> 1)]; return x & 1 ? b & 15 : b >> 4; } : (y, x) => vram[base + y * 256 + x];
  let purity = 0;
  for (let row = 0; row < 24; row++) {
    for (let col = 0; col < 32; col++) {
      const r = v.record(row * 32 + col), bright = (r.flags & 4) !== 0;
      const ink = (bright && r.ink < 8 ? r.ink + 8 : r.ink) & mask, paper = (bright && r.paper < 8 ? r.paper + 8 : r.paper) & mask;
      img[6144 + row * 32 + col] = (r.ink & 7) | ((r.paper & 7) << 3) | ((r.flags & 4) << 4) | ((r.flags & 8) << 4);
      for (let k = 0; k < 8; k++) {
        const y = row * 8 + k, at = ((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col;
        let byte = 0;
        for (let b = 0; b < 8; b++) {
          const c = px(y, col * 8 + b);
          if (c !== paper) byte |= 0x80 >> b;
          if (row < 23 && c !== paper && c !== ink) purity++;
        }
        img[at] = byte;
      }
    }
  }
  Object.defineProperty(img, 'purity', { value: purity });
  return img;
}
function chipNarrow4(m, v, first = 0) {
  const img = new Uint8Array(6912);
  if (first) img.fill(0xFF);                         // row 23 only: the rest is marked as unreadable
  v.freeAt(m.bus.ticks);
  const base = v.drawn * 196608, vram = v.ram;
  let purity = 0;
  const colours = (r) => { const bright = (r.flags & 4) !== 0; return [bright && r.ink < 8 ? r.ink + 8 : r.ink, bright && r.paper < 8 ? r.paper + 8 : r.paper]; };
  const pattern = (row, col, paper) => Array.from({ length: 8 }, (_, k) => { let b = 0; for (let x = 0; x < 8; x++) if (vram[base + (row * 8 + k) * 512 + col * 8 + x] !== paper) b |= 0x80 >> x; return b; });
  const blank = (row, col, ink, paper) => { const r = v.record(row * 64 + col); if ((ink !== null && r.ink !== ink) || r.paper !== paper || r.flags !== 0 || pattern(row, col, paper).some((b) => b)) throw new Error(`chipPicture: mode 4, row ${row} column ${col} is not blank: the screen has no 32-column reading (use chipWide)`); };
  for (let row = first; row < 24; row++) {
    if (row < 23) for (let col = 32; col < 64; col++) blank(row, col, null, 7);
    // P4.7c (owner, 2026-12-13): the status row's columns 53-60 hold "COL n", and from P4.10 (owner, 2026-12-14) columns 51-60 hold "LINE n" after a compile error (ink 7 on the bar); on a blank row 23 they are blank as before.
    else { const bar = v.record(row * 64).paper === 0; for (let col = 29; col <= 60; col++) { if (bar && col >= 51) { const r = v.record(row * 64 + col); if (r.ink !== 7 || r.paper !== 0 || r.flags !== 0) throw new Error(`chipPicture: mode 4, row 23 column ${col} is not the bar`); } else blank(row, col, bar ? 7 : null, bar ? 0 : 7); } }
    for (let col = 0; col < 32; col++) {
      const at4 = row === 23 && col >= 29 ? col + 32 : col, r = v.record(row * 64 + at4), [ink, paper] = colours(r);
      // P4.7c (owner, 2026-12-13): the editor and LIST colour keywords, strings and REM text (inks 1-3 on white, rows 0-22); Leap shows them black, so their attribute reads as ink 0 here.
      // t2:p47c-screen and wideUnit pin the inks themselves.
      const shown = row < 23 && r.paper === 7 && r.flags === 0 && r.ink >= 1 && r.ink <= 3 ? 0 : r.ink;
      img[6144 + row * 32 + col] = (shown & 7) | ((r.paper & 7) << 3) | ((r.flags & 4) << 4) | ((r.flags & 8) << 4);
      for (let k = 0; k < 8; k++) {
        const y = row * 8 + k, at = ((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col;
        let byte = 0;
        for (let b = 0; b < 8; b++) {
          const c = vram[base + y * 512 + at4 * 8 + b];
          if (c !== paper) byte |= 0x80 >> b;
          if (row < 23 && c !== paper && c !== ink) purity++;
        }
        img[at] = byte;
      }
    }
  }
  Object.defineProperty(img, 'purity', { value: purity });
  return img;
}
// P4.7a: the editor's whole 64 x 24 screen (mode 4) as text: 24 rows, columns 0-63, trailing blanks cut. Each half is read as a 32-column stock picture by the same glyph matcher as chipText.
export function editorText(m) {
  const v = m.added.video; v.freeAt(m.bus.ticks);
  if (v.mode !== 4) throw new Error(`editorText: chip mode ${v.mode}, the editor is in mode 4`);
  const base = v.drawn * 196608, vram = v.ram;
  const half = (from) => {
    const ram = new Uint8Array(0x10000);
    for (let row = 0; row < 24; row++) for (let col = 0; col < 32; col++) {
      const r = v.record(row * 64 + from + col), paper = (r.flags & 4) && r.paper < 8 ? r.paper + 8 : r.paper;
      ram[0x5800 + row * 32 + col] = (r.ink & 7) | ((r.paper & 7) << 3) | ((r.flags & 4) << 4) | ((r.flags & 8) << 4);
      for (let k = 0; k < 8; k++) { const y = row * 8 + k; let b = 0; for (let x = 0; x < 8; x++) if (vram[base + y * 512 + (from + col) * 8 + x] !== paper) b |= 0x80 >> x; ram[0x4000 + (((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col)] = b; }
    }
    return leapText({ memory: { ram } }, ROMS.leap.home);
  };
  const a = half(0), b = half(32);
  return a.map((t, i) => (t.padEnd(32) + b[i]).trimEnd());
}
// P4.7a: a mode-4 screen with text beyond column 31: row 23 alone as chipPicture reads it (the status row and messages), every other byte $FF.
export const chipPictureRow23 = (m) => chipNarrow4(m, m.added.video, 23);
// P4.7a: the screen's text as it is: the editor's 64 columns in mode 4, else chipText.
// P8.2: the chip's video object after the pending marks are flushed (a unit may not read m.bus itself): ram, record(i), colour(n), mode, drawn, windowBase.
export const chipSettled = (m) => { const v = m.added.video; v.freeAt(m.bus.ticks); return v; };
export const screenRows = (m) => (m.added?.video?.mode === 4 ? editorText(m) : chipText(m));
// P3.3: the chip's picture in any mode, for units that compute their own expectations (the wide modes have no oracle; PLAN review finding 21). cell(row, col) gives the eight pattern bytes
// ("set" = not the cell's paper, as chipPicture), the cell's record (ink, paper, flags) and the ink pixel colours found; pixel(x, y) the palette index; shape = { cols, rows, width, height, colours }.
export function chipWide(m) {
  const v = m.added.video; v.freeAt(m.bus.ticks);
  const mode = v.mode, wide = mode >= 3, tall = mode >= 5, colours = mode % 2 === 1 ? 16 : 256, mask = colours - 1;
  const width = wide ? 512 : 256, height = tall ? 384 : 192, cols = width / 8, rows = height / 8, base = v.drawn * 196608, vram = v.ram;
  const pixel = (x, y) => (colours === 256 ? vram[base + y * width + x] : (vram[base + y * (width >> 1) + (x >> 1)] >> (x & 1 ? 0 : 4)) & 15);
  const cell = (row, col) => {
    const r = v.record(row * cols + col), bright = (r.flags & 4) !== 0, paper = (bright && r.paper < 8 ? r.paper | 8 : r.paper) & mask;
    const bytes = [], seen = new Set();
    for (let k = 0; k < 8; k++) { let b = 0; for (let x = 0; x < 8; x++) { const c = pixel(col * 8 + x, row * 8 + k); if (c !== paper) { b |= 0x80 >> x; seen.add(c); } } bytes.push(b); }
    return { bytes, ...r, paperPx: paper, inkPx: [...seen] };
  };
  return { mode, shape: { cols, rows, width, height, colours }, pixel, cell };
}
// True for the full machine (the boot shim's device is on it; the oracle's plain machine has none): its text is on the chip.
export const chipMachine = (m) => !!m.added?.startup;
// The text of the screen on a full machine (the chip's), as screenText gives it for stock memory: 24 rows, trailing blanks cut.
export function chipText(m) {
  const ram = new Uint8Array(0x10000);
  ram.set(chipPicture(m), 0x4000);
  return leapText({ memory: { ram } }, ROMS.leap.home);
}

// The last n PCs stepped through stepInstruction (oldest first).
export function trace(m, n) {
  const r = rings.get(m), count = Math.min(n, r.n, RING), out = [];
  for (let i = r.n - count; i < r.n; i++) out.push(r.pcs[i & (RING - 1)]);
  return out;
}
export const instructions = (m) => rings.get(m).n;
// P4.1: counts the bus remaps (every slot-register or `$32` write that changes what the CPU sees runs a full bus.remap(), PLAN 6.2) from now on. Units may not touch `m.bus`, so
// they take the counter from here: `const rc = remapCounter(m); ... rc.n`. It changes no behaviour and no tick (tests/speed.mjs wraps the same method for --host).
export function remapCounter(m) {
  const c = { n: 0 }, orig = m.bus.remap;
  m.bus.remap = function remapCounted(...a) { c.n++; return orig.apply(this, a); };
  return c;
}
// The bus tick counter: units may not touch `m.bus` (the P0.3 lint), so they read it here.
export const ticks = (m) => m.bus.ticks;

const hex = (a) => Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
export function dump(m, { from, len }) { return hex(peek(m, from, len)); }
export function bankDump(m, bank) {
  const mem = m.added?.memory;
  if (!mem) throw new Error('bankDump: no added memory on this machine');
  if (bank < 0 || bank >= mem.bankCount) throw new Error(`bankDump: bank ${bank} not in 0..${mem.bankCount - 1}`);
  if (m.onBankDump) m.onBankDump(bank);   // the test runner's footprint hooks (P0.3) learn that added RAM was read outside cpuBus
  return hex(mem.ram.subarray(bank * 0x2000, (bank + 1) * 0x2000));
}

// P4.3: fills every added RAM bank with `value` before the boot (banks survive a Reset on the hardware, so a cold start must not trust them). The shim's copy bank is written by the shim anyway.
// keep (P5.1): banks left as they are (a running machine's own code and data).
export function poisonAddedRam(m, value, keep = []) {
  const mem = m.added?.memory;
  if (!mem) throw new Error('poisonAddedRam: no added memory on this machine');
  const kept = keep.map((b) => [b, Uint8Array.from(mem.ram.subarray(b * 0x2000, (b + 1) * 0x2000))]);
  mem.ram.fill(value);
  for (const [b, bytes] of kept) mem.ram.set(bytes, b * 0x2000);
}
// P6.2: writes `bytes` (array of byte values) into added RAM bank `bank` at offset `off` (a test plant, as poisonAddedRam is a test fill; units may not touch .added.memory themselves).
export function pokeBank(m, bank, off, bytes) {
  const mem = m.added?.memory;
  if (!mem) throw new Error('pokeBank: no added memory on this machine');
  if (bank < 0 || bank >= mem.bankCount) throw new Error(`pokeBank: bank ${bank} not in 0..${mem.bankCount - 1}`);
  if (off < 0 || off + bytes.length > 0x2000) throw new Error(`pokeBank: offset ${off} + ${bytes.length} bytes is outside the 8 KB bank`);
  mem.ram.set(bytes, bank * 0x2000 + off);
}
// P4.3: the number of banks fitted (what $18 reads on this machine, at most the first 255) and a bank's bytes as a hash-able copy (bankDump gives hex; this gives the bytes).
export function bankBytes(m, bank) { return Buffer.from(bankDump(m, bank), 'hex'); }

// Run at test end only: reading $19 goes through the real port path ($27 selects, $2F reads) and costs bus time.
export function invariant(m) {
  const a = m.added;
  if (!a?.memory) return null;
  m.bus.cpuBus.out(0x27, 0x19);
  const protect = m.bus.cpuBus.in(0x2F);
  return { slot0: a.memory.slots[0], protect, startups: a.doors.seen.startups, entries: a.commands.seen.entries.slice(), errors55: a.commands.seen.errors };
}

// ---- P1.1: state straight from the parts (no port traffic, no bus time), for the shim's tests and the invariant ----
const hwPorts = (m) => m.bus.devices.find((d) => d.name === 'hardware registers');
// What the added-memory part shows now: { slots: [8 bank numbers, $FF = stock], protect: $19, selected: the register $27 selects }.
export function slotState(m) {
  const mem = m.added?.memory;
  if (!mem) throw new Error('slotState: no added memory on this machine');
  return { slots: Array.from(mem.slots), protect: mem.read(0x19), selected: hwPorts(m).portRead(0x27, 0) };
}
// Reset, as the Reset button does (CPU, every device's reset(); stock RAM and added RAM are kept).
export function resetMachine(m) { m.reset(); }
// fn(addr) before each instruction fetch from one of addrs (bus.watchFetches: the call comes before the byte is read).
// P4.4-2: every OUT the CPU makes: fn(port, value). (Units may not touch m.bus, so the wrapper lives here.)
export function watchOuts(m, fn) { const cb = m.bus.cpuBus, out = cb.out; cb.out = (port, value, ...rest) => { fn(port, value); return out(port, value, ...rest); }; }
// P6.6: every data read the CPU makes: fn(address). (Opcode fetches do not come this way.)
// Returns the function that takes the watch off again.
export function watchReads(m, fn) { const cb = m.bus.cpuBus, read = cb.read; cb.read = (addr, ...rest) => { fn(addr); return read(addr, ...rest); }; return () => { cb.read = read; }; }
// P13.D: every data write the CPU makes: fn(address). Returns the function that takes the watch off again.
export function watchWrites(m, fn) { const cb = m.bus.cpuBus, write = cb.write; cb.write = (addr, ...rest) => { fn(addr); return write(addr, ...rest); }; return () => { cb.write = write; }; }
export function watchFetches(m, addrs, fn) { m.bus.watchFetches(addrs, fn); }
// SHA-256 (hex) of all added RAM except bank `bank` (an index from 0): to show that nothing else was written.
export function addedRamHashExcept(m, bank) {
  const mem = m.added?.memory;
  if (!mem) throw new Error('addedRamHashExcept: no added memory on this machine');
  return createHash('sha256').update(mem.ram.subarray(0, bank * 0x2000)).update(mem.ram.subarray((bank + 1) * 0x2000)).digest('hex');
}
// P6.2b: a copy of all added RAM and its restore, for a unit that runs one routine many times from the same state (t4:p62b-isr): a wide array store writes a data bank, which a copy of the CPU's RAM view does not hold.
export function addedRamSave(m) { return Uint8Array.from(m.added.memory.ram); }
export function addedRamLoad(m, copy) { m.added.memory.ram.set(copy); }
// The door counters (the invariant's "doors seen = 0").
export function doorCounts(m) {
  const a = m.added;
  return a?.doors ? { startups: a.doors.seen.startups, vectors: a.doors.seen.vectors, entries: a.commands ? a.commands.seen.entries.slice() : [], errors: a.commands ? a.commands.seen.errors : 0, command: a.memory ? a.memory.command : null } : null;
}


// ---- P2.4: the storage driver's test harness (bank 6, docs/parts/P2.4.md "Acceptance tests") ----
// diskHost: the host behind the storage part, built from the part's own memory / slow / failing disks, plus what the memory host lacks:
//   files { name: bytes }, capacity (bytes), mediaOn, readOnly,
//   flush: 'record'  the host gets a flush() that logs the size the host holds for the file it is asked to keep (the browser and Pi hosts keep a file there)
//   hangAfter { method, after }  that method answers PENDING for ever from its (after+1)th call (a host that stops answering part-way)
//   setHung(true)  read, write, close and discard answer PENDING until setHung(false) (a host that stops answering after the open); open, info, erase and flush still answer:
//                  hangAfter reaches those (used by t2:p24-hung-host for a hung second OPEN)
//   fail { method, after, code }  createFailingDisk;  slow: master ticks a call waits (createSlowDisk; 1500 * 100 * 8 = a host 100 times slower, 1e12 = hung)
// Returns { host (pass as ctx.machine's `disk`), get(name), put(name, bytes) (P2.5: a file made or replaced by the host), names(), setMedia(on), setReadOnly(on), setHung(on), kept (the flush log) }.
export function diskHost({ files = {}, capacity, mediaOn = true, readOnly = false, flush = null, hangAfter = null, fail = null, slow = 0 } = {}) {
  const inner = createMemoryDisk(files, capacity === undefined ? {} : { capacity });
  inner.setMedia(mediaOn); inner.setReadOnly(readOnly);
  const kept = [];
  let base = { status: () => inner.status(), reset: () => inner.reset(), abort: () => inner.abort?.(), setMedia: (on) => inner.setMedia(on), setReadOnly: (on) => inner.setReadOnly(on) };
  let hung = false;
  for (const name of ['open', 'read', 'write', 'close', 'discard', 'erase', 'dir', 'info']) {
    let n = 0;
    base[name] = (...a) => ((hangAfter && hangAfter.method === name && ++n > hangAfter.after) || (hung && ['read', 'write', 'close', 'discard'].includes(name)) ? PENDING : inner[name](...a));
  }
  if (flush === 'record') base.flush = (file) => { kept.push(inner.get(file.name)?.length ?? 0); return true; };
  let host = base;
  if (fail) host = createFailingDisk(host, fail);
  if (slow) host = createSlowDisk(host, slow);
  return { host, setHung: (on) => { hung = !!on; }, put: (n, b) => inner.put(n, b), get: (n) => inner.get(n), names: () => inner.names(), setMedia: (on) => inner.setMedia(on), setReadOnly: (on) => inner.setReadOnly(on), kept };
}
const storagePart = (m) => { const p = m.added?.storage; if (!p) throw new Error('no storage part on this machine'); return p; };
// The part's registers, read or written directly (no port traffic, no select-register change): part(m, 0xC1) reads, part(m, 0xC2, 9) writes.
export function part(m, reg, value) {
  const p = storagePart(m);
  if (value === undefined) return p.read(reg, m.bus.ticks);
  p.write(reg, value, m.bus.ticks); return undefined;
}
// What the part holds for handle n: { state, err, opening, closing } (copied).
export function partHandle(m, n) { const h = storagePart(m).handles[n]; return { state: h.state, err: h.err, opening: !!h.opening, closing: !!h.closing, name: h.nameText }; }
// R1 method (P2.4 note): the handler of an interrupt that changes register select $27 to `reg`; mode 'restore' puts the saved value back (an R1-keeping handler), mode 'leave'
// does not (the control, which breaks any driver pair that an interrupt falls into). Call it at the ISR's RETI boundary. The saved value is read from the hardware-registers device.
export function selDisturb(m, mode, reg = 0xC1) {
  const hw = hwPorts(m), saved = hw.portRead(0x27, 0);
  hw.portWrite(0x27, reg, m.bus.ticks);
  if (mode === 'restore') hw.portWrite(0x27, saved, m.bus.ticks);
  else if (mode !== 'leave') throw new Error(`selDisturb: mode "${mode}" is neither restore nor leave`);
  return saved;
}
// The register `$27` selects now.
export const selected = (m) => hwPorts(m).portRead(0x27, 0);

// The driver kit: calls bank 6's entry table through the gate (CALL FARCALL / DB 6 / DW entry from an 8-byte RAM stub) and counts frames and instructions.
// S(name) gives a HOME symbol value (ctx.sym('build-home', name) in a unit). Registers in and out as the note's table: { carry, a, bc, de, hl, frames, instr }.
export const FS_ENTRY = { open: 0x2010, close: 0x2013, discard: 0x2016, read: 0x2019, write: 0x201C, erase: 0x201F, unwind: 0x2022, reset: 0x2025, tobasic: 0x2028, present: 0x202B };
export function storageKit(m, S) {
  const st = m.cpu.state, FARCALL = S('FARCALL'), FRAMES = S('FRAMES'), HALT = S('VM_HALTED'), ERRC = S('VM_ERROR_CODE'), OWN = S('FS_OWN'), WR = S('FS_WR');
  const STUB = 0xFA00, NAME = 0xF900, BUF = 0xA400, BUF2 = 0xB000;   // P4.3 (plan review M3): BUF 3,072 B and BUF2 2,304 B sit in stock RAM above the bytecode bank (slot 5); from P12.4 they are $A400-$AFFF and $B000-$B8FF, clear of PLAY's strings and cells ($A000-$A31F: with interrupts on, file bytes at PL_ON start the player); P4.2 had them at $8400/$9000 in the empty pool, which the windows now take; the gate cells are $F500-$F504
  const frames = () => w16(m, FRAMES);
  const bytes = (n, k = 1) => Uint8Array.from({ length: n }, (_, i) => (i * 7 + k) & 255);
  const boot = () => {
    const r = runUntil(m, [S('IO_READ_KEY')], { maxInstr: 80_000_000 });
    if (r.status !== 'HIT') throw new Error('the machine did not reach IO_READ_KEY');
    poke(m, OWN, [0, 0, 0, 0, 0, 0, 0, 0]);
    return m;
  };
  // one driver call. each(n, pc): before every instruction (may step the machine itself); breakAfterFrames sets VM_HALTED that many frames in.
  function call(entry, regs = {}, { maxInstr = 40_000_000, breakAfterFrames = null, each = null, iff = 1 } = {}) {
    poke(m, STUB, [0xCD, FARCALL & 255, FARCALL >> 8, 6, entry & 255, entry >> 8, 0x18, 0xFE]);
    const end = STUB + 6;
    for (const [k, v] of Object.entries(regs)) st[k] = v;
    Object.assign(st, { sp: 0xFF00, pc: STUB, halted: 0, iff1: iff, iff2: iff });
    const f0 = frames(); let n = 0, brk = breakAfterFrames;
    while (st.pc !== end) {
      if (each) each(n, st.pc);
      m.stepInstruction(); n++;
      if (n > maxInstr) throw new Error(`the call to $${entry.toString(16)} did not return`);
      if (brk !== null && ((frames() - f0) & 0xFFFF) >= brk) { poke(m, HALT, [1]); brk = null; }
    }
    return { carry: (st.f & 1) === 1, a: st.a, bc: (st.b << 8) | st.c, de: (st.d << 8) | st.e, hl: (st.h << 8) | st.l, frames: (frames() - f0) & 0xFFFF, instr: n };
  }
  const name = (s) => poke(m, NAME, [...Buffer.from(s, 'latin1'), 0]);
  const open = (mode, nm, { vol = 0, owned = true, h = 0 } = {}, o = {}) => { name(nm); return call(FS_ENTRY.open, { a: mode, b: vol | (owned ? 0x80 : 0), c: h, h: NAME >> 8, l: NAME & 255 }, o); };
  const rdwr = (which, h, buf, n, o = {}) => call(which === 'read' ? FS_ENTRY.read : FS_ENTRY.write, { c: h, h: buf >> 8, l: buf & 255, d: n >> 8, e: n & 255 }, o);
  const close = (h, o = {}) => call(FS_ENTRY.close, { c: h }, o);
  const erase = (nm, h, vol = 0, o = {}) => { name(nm); return call(FS_ENTRY.erase, { b: vol, c: h, h: NAME >> 8, l: NAME & 255 }, o); };
  // run the machine idle (a spin at STUB+6) for n frames, interrupts on
  const idle = (n) => { poke(m, STUB + 6, [0x18, 0xFE]); Object.assign(st, { pc: STUB + 6, sp: 0xFF00, halted: 0, iff1: 1, iff2: 1 }); const f0 = frames(); let k = 0; while (((frames() - f0) & 0xFFFF) < n) { m.stepInstruction(); if (++k > 20_000_000) throw new Error('idle: no frame'); } };
  const setHalt = (v) => poke(m, HALT, [v]), setErr = (v) => poke(m, ERRC, [v]);
  return { st, S, FS_ENTRY, STUB, NAME, BUF, BUF2, OWN, WR, frames, bytes, boot, call, name, open, rdwr, close, erase, idle, setHalt, setErr,
    own: () => peek(m, OWN, 1)[0], wr: () => peek(m, WR, 1)[0], cell: (sym, n = 1) => peek(m, S(sym), n), HALT, ERRC };
}

// P2.5: the typed-file-command kit. Keys typed through the editor on the full machine; the message a command shows on row 23 is read before it is dismissed.
// SY = ctx.syms('build-exrom', 'build-home') (a Map). cmd(line) types the line, returns the row-23 text, then dismisses the message.
export function fileKit(m, SY) {
  const S = (n) => { const v = SY.get(n); if (v === undefined) throw new Error(`fileKit: no symbol ${n}`); return v; };
  const SY_get = (n) => SY.get(n);
  const iok = S('IO_READ_KEY'), HALT = S('VM_HALTED'), ERRC = S('VM_ERROR_CODE'), PEND = S('PROG_END'), START = S('PROG_AREA_START'), OWN = S('FS_OWN');
  const maxInstr = 200_000_000;
  const wait = () => { if (runUntil(m, [iok], { maxInstr }).status !== 'HIT') throw new Error('no key wait'); };
  const boot = () => { if (runUntil(m, [iok], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('boot did not reach IO_READ_KEY'); return m; };
  const type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr }); wait(); };
  const dismiss = () => { typeKeys(m, SY, [32], { maxInstr }); wait(); };
  const rows = () => screenRows(m).map((r) => r.trimEnd());   // P3.1: the text driver draws on the chip; P4.7a: all 64 columns while the editor (mode 4) is up
  const row23 = () => (rows()[23] ?? '').trim();
  const cmd = (line) => { type(line); const t = row23(); dismiss(); return t; };
  // P6.1: the program is a chain of source blocks (tools/srcstore.mjs). prog() = the records' bytes in chain order (as the pool held them: u16le(text + 1), text, CR), end() = START + their length,
  // so a test that compares "the store" or "PROG_END" keeps its meaning; setProgram writes the chain as the ROM's append does and returns the records' bytes.
  const end = () => START + storeBytes(m, S).length;
  const prog = () => storeBytes(m, S);
  // The pool's editor state was "the append line" ($FFFF); the cursor is an index now. A program written behind the editor's back leaves it where it was (index 0), so the harness presses PAGE DOWN
  // (the editor's own key) until the cursor is on the append line (index = SRC_LINES), as the old state was; no editor cell is poked.
  // { stay: true } leaves the cursor at index 0 (the line store was written behind a fresh editor; tests that walk the cursor down from the top want this)
  const setProgram = (lines, { stay = false } = {}) => {
    putSource(m, S, lines);
    const idx = S('CUR_EDIT_INDEX'), cnt = S('SRC_LINES'), pgdn = SY_get('KEY_PAGE_DOWN');
    for (let i = 0; !stay && lines.length && pgdn !== undefined && w16(m, idx) !== w16(m, cnt) && i < 400; i++) { typeKeys(m, SY, [pgdn], { maxInstr }); wait(); }
    return Buffer.concat(lines.map(srcRecord));
  };
  const own = () => peek(m, OWN, 1)[0];
  return { m, S, wait, boot, type, dismiss, rows, row23, cmd, end, prog, setProgram, own, HALT, ERRC, PEND, START, OWN, w16: (a) => w16(m, a), sym: S };
}

// P2.5 (code review H1): drive the STOCK ROM (ts2068-0/1.rom + HW commands.bin on the full machine) with typed keys, so a test can run
// stock `SAVE "c:x" CODE a,n`, `LOAD ... CODE`, `VERIFY ... CODE` and `*tape` against the same disk host as LeapNext.
// Technique copied from (read only) HW tests/commands-lib.mjs and tests/rom-compare/keymap.mjs: a key press = hold the matrix bits for 6 frames, release, 6 frames;
// a stock keyword is the key (or Extended Mode + key) the stock keyboard decoder turns into it. Only the words these tests need are here.
// Also partGet / partPut: read or write one whole file on a volume of a machine's storage part through its registers ($C0-$CD), because m: is RAM inside the
// part and cannot be shared by two machines the way the host behind c: can.
const STOCK_LAYOUT = [['CS', 'Z', 'X', 'C', 'V'], ['A', 'S', 'D', 'F', 'G'], ['Q', 'W', 'E', 'R', 'T'], ['1', '2', '3', '4', '5'], ['0', '9', '8', '7', '6'], ['P', 'O', 'I', 'U', 'Y'], ['ENTER', 'L', 'K', 'J', 'H'], ['SPACE', 'SS', 'M', 'N', 'B']];
const STOCK_KEY = {};
STOCK_LAYOUT.forEach((row, r) => row.forEach((name, bit) => { STOCK_KEY[name] = { row: r, bit }; }));
const STOCK_EXTEND = ['CS', 'SS'];
const STOCK_WORDS = { SAVE: [['S']], LOAD: [['J']], VERIFY: [STOCK_EXTEND, ['SS', 'R']], CODE: [STOCK_EXTEND, ['I']] };
const STOCK_SYMBOL = { '"': 'P', ':': 'Z', '*': 'B', ',': 'N', '.': 'M', '-': 'J', '_': '0' };

function stockKeysFor(text) {
  const out = [];
  for (const [, word, c] of text.matchAll(/\{([^}]+)\}|([\s\S])/g)) {
    if (word !== undefined) { if (!STOCK_WORDS[word]) throw new Error(`stock-kit: no keys for {${word}}`); out.push(...STOCK_WORDS[word]); }
    else if (/^[a-z]$/.test(c)) out.push([c.toUpperCase()]);
    else if (/^[A-Z]$/.test(c)) out.push(['CS', c]);
    else if (/^[0-9]$/.test(c)) out.push([c]);
    else if (c === ' ') out.push(['SPACE']);
    else if (STOCK_SYMBOL[c]) out.push(['SS', STOCK_SYMBOL[c]]);
    else throw new Error(`stock-kit: no keys for ${JSON.stringify(c)}`);
  }
  return out;
}

export function stockMachine(ctx, disk) {
  const stock = ctx.images('stock'), commands = ctx.images('commands');
  ctx.noMachine([stock, commands]);
  const m = fullMachine({ home: stock.home, ex: stock.ex, banks: commands.banks, disk });
  runFrames(m, 200);
  stockChord(m, ['ENTER']);   // past the start-up screen
  runFrames(m, 20);
  return m;
}
export function stockChord(m, names) {
  for (const n of names) m.keyboard.matrix[STOCK_KEY[n].row] &= ~(1 << STOCK_KEY[n].bit) & 0xFF;
  runFrames(m, 6);
  m.keyboard.matrix.fill(0x1F);
  runFrames(m, 6);
}
export const stockText = (m) => stockScreenText(m).filter(Boolean).join(' | ');
const lastRow = (m) => stockText(m).split(' | ').at(-1);
// type the line, ENTER, run until "0 OK" or a stock error report shows (or the frame limit); returns the whole screen text
export function stockEnter(m, line, limit = 1500) {
  for (const k of stockKeysFor(line)) stockChord(m, k);
  stockChord(m, ['ENTER']);
  let f = 0;
  for (; f < limit; f += 10) { runFrames(m, 10); if (/\d OK|[A-Z] [A-Za-z ]+, \d+:\d+/.test(lastRow(m))) break; }
  return stockText(m);
}

// ---- whole-file access to a volume through the part's registers (vol 0 = c:, 1 = m:); the machine runs while the part is BUSY ----
const waitIdle = (m, tag) => { for (let i = 0; i < 400; i++) { if (!(part(m, 0xC1) & 1)) return; runFrames(m, 1); } throw new Error(`partIO: still BUSY (${tag})`); };
const command = (m, c, tag) => { part(m, 0xC2, c); waitIdle(m, tag); if (part(m, 0xC1) & 2) throw new Error(`partIO: ${tag} error ${part(m, 0xC3)}`); };
const nameTo = (m, vol, nm) => { part(m, 0xC4, 0); part(m, 0xCD, vol); for (const b of [...Buffer.from(nm, 'latin1'), 0]) part(m, 0xC7, b); };
export function partFormat(m, kb) { part(m, 0xC8, kb & 255); part(m, 0xC9, kb >> 8); part(m, 0xCA, 0); part(m, 0xCB, 0); part(m, 0xC2, 10); runFrames(m, 4); }
export function partGet(m, vol, nm) {
  nameTo(m, vol, nm); command(m, 1, 'open read');
  const size = part(m, 0xC8) | (part(m, 0xC9) << 8) | (part(m, 0xCA) << 16), out = new Uint8Array(size);
  for (let i = 0, idle = 0; i < size;) {
    const avail = part(m, 0xC5) | (part(m, 0xC6) << 8);
    if (!avail) { if (++idle > 400) throw new Error('partGet: no data'); runFrames(m, 1); continue; }
    idle = 0;
    for (let k = 0; k < avail && i < size; k++) out[i++] = part(m, 0xC7);
  }
  command(m, 4, 'close'); return out;
}
export function partPut(m, vol, nm, bytes) {
  nameTo(m, vol, nm); command(m, 2, 'open write');
  for (let i = 0, idle = 0; i < bytes.length;) {
    const avail = part(m, 0xC5) | (part(m, 0xC6) << 8);
    if (!avail) { if (++idle > 400) throw new Error('partPut: no room'); runFrames(m, 1); continue; }
    idle = 0;
    for (let k = 0; k < avail && i < bytes.length; k++) part(m, 0xC7, bytes[i++]);
  }
  command(m, 4, 'close');
}

// ---- P3.1: the text driver kit (docs/parts/P3.1.md section 8) ----
// Chip state a unit may read: mode, link ($45), register set ($4A), the engine's counters (letters, waits, redraws), a cell's record. Reads the device object, not the bus.
// P3.6: the link register ($45) the ROM keeps for its whole life: 0, the display watch off (it was 1 until P3.5). The one place a unit names it.
export const LINK_NORMAL = 0;
export const chipState = (m) => { const v = m.added.video; return { mode: v.mode, link: v.link, regset: v.regset, seen: { ...v.seen } }; };
export const chipRecord = (m, row, col) => { const v = m.added.video, r = v.record(row * (v.mode >= 3 ? 64 : 32) + col); return { ink: r.ink, paper: r.paper, flags: r.flags }; };   // P4.7a: the record grid is 64 wide in modes 3-6 (the editor)
// A write to a chip register through the real port path ($27 selects, $2F writes): the way a unit disturbs the chip (a poke of $4A = 0 before an error).
export const chipPort = (m, reg, value) => { const hw = hwPorts(m); hw.portWrite(0x27, reg, m.bus.ticks); hw.portWrite(0x2F, value, m.bus.ticks); };
// Calls a slot-0 routine (S gives HOME symbols): the return address is a spin loop at $FA00, interrupts off unless iff is given; each(n, pc) runs before every instruction.
// Out: instruction count, bus ticks and the registers.
export function textKit(m, S) {
  const st = m.cpu.state, SPIN = 0xFA00, STR = 0xF900;
  const boot = () => { if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('the machine did not reach IO_READ_KEY'); return m; };
  function call(entry, regs = {}, { maxInstr = 20_000_000, each = null, iff = 0 } = {}) {
    const addr = typeof entry === 'string' ? S(entry) : entry;
    poke(m, SPIN, [0x18, 0xFE]); poke(m, 0xFEFE, [SPIN & 255, SPIN >> 8]);
    for (const [k, v] of Object.entries(regs)) st[k] = v;
    Object.assign(st, { sp: 0xFEFE, pc: addr, halted: 0, iff1: iff, iff2: iff });
    const t0 = m.bus.ticks; let n = 0, minSp = st.sp;
    while (st.pc !== SPIN) {
      if (each) each(n, st.pc);
      m.stepInstruction(); n++; if (st.sp < minSp) minSp = st.sp;
      if (n > maxInstr) throw new Error(`the call to ${entry} did not return`);
    }
    return { instr: n, ticks: m.bus.ticks - t0, minSp, a: st.a, b: st.b, c: st.c, d: st.d, e: st.e, h: st.h, l: st.l, f: st.f };
  }
  // PRINT_STRING_ATTR of a latin-1 string: row, col, attribute, OVER (0/1)
  const put = (text, row, col, attr = 0x38, over = 0, o = {}) => { poke(m, STR, [...Buffer.from(text, 'latin1'), 0]); return call('GFX_PRINT_STRING_ATTR', { h: STR >> 8, l: STR & 255, b: row, c: col, a: attr, d: over }, o); };
  const rows = () => chipText(m);
  // P13.D 6a: the 768 cell records of a narrow mode read back from the chip, each as an attribute byte (there is no copy in RAM).
  const attrs = () => chipPicture(m).slice(6144, 6912);
  // the cells whose record is not the expected attribute (want = one byte for all 768, or (cell) => byte): '' or a short text
  const attrsOff = (want) => { const a = attrs(), w = typeof want === 'function' ? want : () => want, off = []; for (let i = 0; i < 768; i++) if (a[i] !== w(i)) off.push(`${i >> 5},${i & 31} is $${a[i].toString(16)} want $${w(i).toString(16)}`); return off.length ? `${off.length} cells, first ${off[0]}` : ''; };
  // P4.7a: after boot the chip is in the editor's mode 4. The narrow driver's entries (slot 0) run on the program's screen: this leaves the editor as V2_COMPILE_RUN.go does (B4_E_ED_LEAVE: mode 2, cleared).
  const progScreen = () => { poke(m, 0xF9C0, [0xF7, 4, 0xFC, 0x3F, 0xC9]); call(0xF9C0); return m; };
  return { boot, call, put, rows, attrs, attrsOff, progScreen, STR, SPIN };
}

// P3.1 code review (finding 3): a log of the register traffic. Wraps the hardware-registers device's portRead/portWrite; each event is
// { w: 1 for a write, sel: the register $27 selected, v: the value (a write) or the value read, d: 1 for the data port $2F, 0 for the select port $27 }.
// stop() puts the device back. The CPU's own accesses go through the same two methods (core/bus.js:171,178).
// P3.5/P3.6: counts the CPU writes to the stock screen $4000-$5AFF made while the stock bank is mapped at slot 2 (P3.6: the ROM writes none; before it: the shadow writes outside the hold); stop() restores the bus and returns the count
export function shadowWatch(m) {
  const cb = m.bus.cpuBus, w0 = cb.write, mem = m.added?.memory; let n = 0;
  cb.write = (a, v) => { if (a >= 0x4000 && a < 0x5B00 && (!mem || mem.slots[2] === 0xFF)) n++; return w0(a, v); };
  return { stop() { cb.write = w0; return n; } };
}
export function portTrace(m) {
  const hw = hwPorts(m), r0 = hw.portRead, w0 = hw.portWrite, ev = [];
  hw.portRead = (port, tick) => { const v = r0(port, tick); if ((port & 0xFF) === 0x2F) ev.push({ w: 0, d: 1, sel: hw.selectedNow(), v }); return v; };
  hw.portWrite = (port, value, tick) => { if ((port & 0xFF) === 0x2F) ev.push({ w: 1, d: 1, sel: hw.selectedNow(), v: value }); w0(port, value, tick); };
  hw.selectedNow = () => r0(0x27, 0);
  return { ev, stop() { hw.portRead = r0; hw.portWrite = w0; delete hw.selectedNow; } };
}
// P4.3: every data write ($2F) made while one of the window slot registers $12-$14 is selected, with the PC after the instruction: [{ sel, v, pc }]. stop() puts the device back.
export function slotWriters(m) {
  const hw = hwPorts(m), w0 = hw.portWrite, r0 = hw.portRead, out = [];
  hw.portWrite = (port, value, tick) => { if ((port & 0xFF) === 0x2F) { const sel = r0(0x27, 0); if (sel >= 0x12 && sel <= 0x14) out.push({ sel, v: value, pc: m.cpu.state.pc }); } w0(port, value, tick); };
  return { out, stop() { hw.portWrite = w0; } };
}
// R8 (PLAN 1.8) from the traffic: after a command write (register $52) the next write to any chip register but the link ($45) and the gate's bank window ($32, a far call's own register) must follow a status read of $52 (a poll). At the start a poll is
// also required first (the previous command may still run). Returns { bad: [descriptions], polls, commands, writes }.
export function pollCheck(ev, { exempt = [0x45, 0x32] } = {}) {
  let need = true; const bad = []; let polls = 0, commands = 0, writes = 0;
  ev.forEach((e, i) => {
    if (!e.w) { if (e.sel === 0x52) { need = false; polls++; } return; }
    if (exempt.includes(e.sel)) return;
    writes++;
    if (need) bad.push(`write #${i} to $${e.sel.toString(16)} (value $${e.v.toString(16)}) without a status poll since the last command`);
    if (e.sel === 0x52) { need = true; commands++; }
  });
  return { bad, polls, commands, writes };
}

// P3.6: the acceptance check that replaces the display watch (the watch is off, $45 = 0, so a stray stock write is no longer redrawn and no counter of the chip sees it).
// Wraps the CPU's bus: every read, write and instruction fetch the CPU makes in the stock screen $4000-$5AFF while the STOCK bank is mapped at slot 2 (slots[2] = $FF) is recorded;
// an access to a bank mapped over slot 2 (the boot shim's copy, FILL's scratch and stack) is not a screen access and is ignored. Harness reads (peek, readMapped) are not CPU accesses: only
// accesses made inside stepInstruction count. An access made by code in RAM at $4000 or above (the user's own USR code; EXROM code at $C000-$DFFF is ROM and is checked: P3.6 code review H1) or by a PC in one of the `user` ranges ([lo, hi): the routines that ARE the
// user's POKE and PEEK) is the program's and is counted apart: { rom: {r, w, f, first: [{kind, addr, pc}] one per distinct kind and PC, at most 16}, user: {r, w, f}, link: every value written to the link register $45, mapped: accesses ignored }.
// stop() puts the bus back. A unit asserts rom is all zero and link is all 0 (the non-vacuity proof: the same wrapper on HEAD records 8 M writes; t2:p36-stock-out plants one).
// `boot` (bootFill): the one ROM access to the stock screen that is allowed, the cold start's zeroing fill (owner 2026-12-13): MEM_FILL_ZERO as called from WIN_BOOT (its return address on the stack),
// and only before the first IO_READ_KEY. Counted apart in res.boot; everything else is judged as before.
export const bootFill = (S) => ({ lo: S('MEM_FILL_ZERO'), hi: S('MEM_SHIFT_UP'), ret: S('WIN_BOOT_FILLED'), until: S('IO_READ_KEY') });
export function stockAccess(m, { user = [], shown = null, boot = null } = {}) {   // shown: the address of GATE_SHOWN: a `user` range in $2000-$3FFF is the user's only while bank H ($FF) is shown there (a command bank's code has the same addresses)
  const cb = m.bus.cpuBus, mem = m.added?.memory, hw = hwPorts(m), ring = rings.get(m);
  const r0 = cb.read, w0 = cb.write, f0 = cb.fetch, s0 = m.stepInstruction, pw0 = hw?.portWrite;
  const res = { rom: { r: 0, w: 0, f: 0, first: [] }, user: { r: 0, w: 0, f: 0 }, boot: { r: 0, w: 0, f: 0 }, link: [], mapped: 0 };
  let inCpu = false, keyWaited = false;
  const note = (kind, a) => {
    if (!inCpu) return;
    if (mem && mem.slots[2] !== 0xFF) { res.mapped++; return; }
    const pc = ring.pcs[(ring.n - 1) & (RING - 1)];
    if (boot && !keyWaited && kind !== 'f' && pc >= boot.lo && pc < boot.hi) { const sp = m.cpu.state.sp; if ((m.memory.ram[sp] | (m.memory.ram[(sp + 1) & 0xFFFF] << 8)) === boot.ret) { res.boot[kind]++; return; } }
    if ((pc >= 0x4000 && m.bus.map.read[pc >> 13] === m.bus.map.write[pc >> 13]) || (user.some(([lo, hi]) => pc >= lo && pc < hi) && (shown === null || pc < 0x2000 || m.memory.ram[shown] === 0xFF))) { res.user[kind]++; return; }
    res.rom[kind]++;
    if (res.rom.first.length < 16 && !res.rom.first.some((e) => e.kind === kind && e.pc === pc)) res.rom.first.push({ kind, addr: a, pc });   // the first hit of each (kind, PC)
  };
  cb.read = (a) => { if (a - 0x4000 >>> 0 < 0x1B00) note('r', a); return r0(a); };
  cb.write = (a, v) => { if (a - 0x4000 >>> 0 < 0x1B00) note('w', a); return w0(a, v); };
  if (f0) cb.fetch = (a) => { if (a - 0x4000 >>> 0 < 0x1B00) note('f', a); return f0(a); };
  m.stepInstruction = () => { inCpu = true; s0(); inCpu = false; if (boot && m.cpu.state.pc === boot.until) keyWaited = true; };
  if (hw) hw.portWrite = (port, value, tick) => { if ((port & 0xFF) === 0x2F && hw.portRead(0x27, 0) === 0x45) res.link.push(value); pw0(port, value, tick); };
  return Object.assign(res, { stop() { cb.read = r0; cb.write = w0; if (f0) cb.fetch = f0; m.stepInstruction = s0; if (hw) hw.portWrite = pw0; inCpu = false; return res; } });
}
// The one-line verdict of a stockAccess result: '' when clean, else what it saw.
export const stockAccessBad = (a) => [
  a.rom.r + a.rom.w + a.rom.f ? `${a.rom.w} write(s), ${a.rom.r} read(s), ${a.rom.f} fetch(es) of $4000-$5AFF by the ROM while stock is mapped (first: ${a.rom.first.slice(0, 3).map((e) => `${e.kind} $${e.addr.toString(16)} pc $${e.pc.toString(16)}`).join(', ')})` : '',
  a.link.some((v) => v !== 0) ? `$45 written with ${[...new Set(a.link.filter((v) => v !== 0))].join(',')} (every write must be 0: the watch stays off)` : '',
].filter(Boolean).join('; ');

// P3.1 code review (finding 9): the static census by PC. Records every CPU write to the display file the chip's watch sees (the follower hook of core/scld.js:83), with the PC of the writing instruction
// and whether the hold ($45 bit 3) was on. { ev: [{ pc, addr, held }], stop() }.
export function stockTrace(m) {   // P3.6: with the watch off there is no follower; use stockAccess (PC and kind of every CPU access)
  const d = m.bus.devices.find((x) => x.name === 'scld'), raw = d.follower, ring = rings.get(m), ev = [];
  if (!raw) throw new Error('stockTrace: the chip watch is off (no follower to wrap)');
  const w0 = raw.write;
  raw.write = function (addr, value) { ev.push({ pc: ring.pcs[(ring.n - 1) & (RING - 1)], addr, held: (m.added.video.link & 8) !== 0 }); return w0.call(this, addr, value); };
  return { ev, stop() { raw.write = w0; } };
}

// ---- P4.5: the address view ----
// '' when slots 2-4 show the three window banks of the cells and the shadows agree; else what differs.
export function windowsBack(m, S) {
  const sl = slotState(m).slots.slice(2, 5), cells = [S('WIN_POOL_LO'), S('WIN_POOL_HI'), S('WIN_CODE')].map((a) => m.memory.ram[a]), sh = [0, 1, 2].map((k) => m.memory.ram[S('WIN_SH') + k]);
  return sl.join() === cells.join() && sh.join() === cells.join() && cells.every((b) => b !== 0xFF) ? '' : `slots ${sl.join(',')}, shadows ${sh.join(',')}, cells ${cells.join(',')}`;
}
// R8 for the window slot registers only (other traffic is earlier parts' and has its own units): every write to $12-$14 follows a status poll of $52 since the last command.
export function slotPolls(ev) {
  const writes = ev.filter((e) => e.w && e.sel >= 0x12 && e.sel <= 0x14).length;
  return { writes, bad: pollCheck(ev).bad.filter((t) => /to \$1[234] /.test(t)) };
}

// ---- P3.2: native keys ($20-$23 of the SCLD 2 keyboard part) ----
// Holds (down = true) or releases native key n (0-27: the part's numbering, key n = bit n & 7 of register $20 + (n >> 3)). Like a real key, it stays until released.
export function nativeKey(m, n, down) {
  const k = m.keyboard.newKeys, i = n >> 3, bit = 1 << (n & 7);
  k[i] = down ? (k[i] | bit) : (k[i] & ~bit & 0xFF);
}
// A machine that did not boot yet is made to read $04 bit 3 as 0 (no keyboard part), the way a machine without the part would; the part's own registers are left alone.
// Returns a function that puts the real reading back.
export function hideKeysPart(m) {
  const hw = hwPorts(m), r0 = hw.portRead;
  hw.portRead = (port, tick) => { const v = r0(port, tick); return (port & 0xFF) === 0x2F && r0(0x27, 0) === 0x04 ? v & ~8 & 0xFF : v; };
  return () => { hw.portRead = r0; };
}
// A spin loop with interrupts on, for tests that need the frame interrupt to run while the foreground does nothing (the PC leaves IO_READ_KEY, so the latch is not read).
export function spinLoop(m, at = 0xF800) {
  poke(m, at, [0x18, 0xFE]);
  const s = m.cpu.state; s.pc = at; s.iff1 = 1; s.iff2 = 1; s.halted = 0;
}
// A log of every access the CPU makes to the chip's register pair: { w: 1 write / 0 read, port: 0x27 or 0x2F, v: the value, sel: the register selected (for $2F) }. stop() puts the device back.
export function isrTrace(m) {
  const hw = hwPorts(m), r0 = hw.portRead, w0 = hw.portWrite, ev = [];
  hw.portRead = (port, tick) => { const v = r0(port, tick); ev.push({ w: 0, port: port & 0xFF, v, sel: r0(0x27, 0) }); return v; };
  hw.portWrite = (port, value, tick) => { ev.push({ w: 1, port: port & 0xFF, v: value, sel: r0(0x27, 0) }); w0(port, value, tick); };
  return { ev, stop() { hw.portRead = r0; hw.portWrite = w0; } };
}
// $27 as the chip has it now, and a way to set it as a program would (the same two accesses the CPU makes).
export const chipSelect = (m, reg) => { hwPorts(m).portWrite(0x27, reg, m.bus.ticks); };
// Steps until n frame interrupts have been TAKEN (the CPU at $0038) and returned (RETI): the length of a tap counted in interrupts, not in time. -> { taken, instr }.
export function runInterrupts(m, n, { maxInstr = 200_000_000 } = {}) {
  const st = m.cpu.state; let taken = 0, instr = 0, spIn = null;
  while (taken < n || spIn !== null) {
    m.stepInstruction(); instr++;
    if (spIn === null && st.pc === 0x38) { taken++; spIn = st.sp; } else if (spIn !== null && st.sp > spIn) spIn = null;
    if (instr > maxInstr) throw new Error(`runInterrupts: only ${taken} of ${n} interrupts in ${maxInstr} instructions`);
  }
  return { taken, instr };
}

// ---- P3.3: modes ----
// One chip register read as a program would ($27 = reg, read $2F); $27 is put back as it was.
export function chipReg(m, reg) {
  const hw = hwPorts(m), was = hw.portRead(0x27, 0);
  hw.portWrite(0x27, reg, m.bus.ticks); const v = hw.portRead(0x2F, m.bus.ticks); hw.portWrite(0x27, was, m.bus.ticks);
  return v;
}
// The palette entry n as the chip holds it: [r, g, b].
export const chipColour = (m, n) => [...m.added.video.colour(n)];

// ---- P5.1: what the memory manager's units share (docs/parts/P5.1.md section 7). The entries are called as P5 code calls them: CALL FARCALL / DB 0 / DW MGR_E_x from a stub in stock RAM.
// `rebuild` is the independent oracle: the free set computed from the owners' lists (the shim's copy bank, the window cells, the statement cells, the two ends of the map), compared with the live bitmap, the count cell and the unused entries.
export const MGR_STUB = 0xF940;
export const MGR_ENTRY = { init: 'MGR_E_INIT', stmt: 'MGR_E_CLAIM_STMT', data: 'MGR_E_CLAIM_DATA', csp: 'MGR_E_CLAIM_CSP', release: 'MGR_E_RELEASE', free: 'MGR_E_FREE', code: 'MGR_E_CLAIM_CODE', relcode: 'MGR_E_RELEASE_CODE', spillout: 'SPILL_E_OUT', spillin: 'SPILL_E_IN', spillfree: 'SPILL_E_FREE' };   // P6.3: the code-bank claim and the chain release

export function mgrKit(m, SY) {
  const S = (n) => { const v = SY.get(n); if (v === undefined) throw new Error(`no symbol ${n}`); return v; };
  const K = textKit(m, S);
  K.boot();
  return { ...mgrKitOn(m, S, K), m, SY, S, K };
}
function mgrKitOn(m, S, K) {
  const SY_has = (n) => { try { S(n); return true; } catch { return false; } };
  const byte = (name, i = 0) => peek(m, S(name) + i)[0];
  const call = (entry, regs = {}) => {
    const far = S('FARCALL'), at = S(MGR_ENTRY[entry]);
    poke(m, MGR_STUB, [0xCD, far & 255, far >> 8, 0, at & 255, at >> 8, 0xC9]);
    const r = K.call(MGR_STUB, regs);
    return { a: r.a, carry: (r.f & 1) === 1 };
  };
  const stmt = (b) => call('stmt', { b }), data = (b) => call('data', { b }), csp = (b) => call('csp', { b }), release = (a) => call('release', { a }), free = () => call('free').a, code = () => call('code'), relcode = () => call('relcode');
  // everything the manager owns, as one string: "changes nothing" compares it
  // P6.1: the source reader's cursor cells (SRC_CUR_*) are a cache of the iterator, not manager state: masked
  const snap = () => (() => { const mg = Array.from(peek(m, S('RAM_MGR'), S('RAM_MGR_SIZE'))); if (SY_has('SRC_CUR_BLK')) for (let i = S('SRC_CUR_BLK') - S('RAM_MGR'); i < S('SRC_CUR_IDX') + 2 - S('RAM_MGR'); i++) mg[i] = 0; return mg; })().concat(Array.from(peek(m, S('RAM_MAP'), S('RAM_MAP_SIZE')))).join();
  const freeSet = () => { const out = new Set(); for (let b = 0; b < S('MGR_MAX_BANKS'); b++) if (peek(m, S('MGR_BITMAP') + (b >> 3))[0] & (1 << (b & 7))) out.add(b); return out; };
  const owners = () => {
    const F = byte('WIN_FIT'), list = [F - 1, byte('WIN_POOL_LO'), byte('WIN_POOL_HI'), byte('WIN_CODE')];
    const n = byte('MGR_STMT_N'), d = byte('MGR_DATA_N'), c = byte('MGR_CSP_N'), db = byte('MGR_DATA_BASE'), cb = byte('MGR_CSP_BASE');
    for (let i = 0; i < n; i++) list.push(byte('MGR_STMT', i));
    const used = new Set();
    for (let i = 0; i < d; i++) used.add(db + i);
    for (let i = 0; i < c; i++) used.add(cb - i);
    if (SY_has('MGR_ST_N')) for (let i = 0; i < byte('MGR_ST_N'); i++) used.add(i);   // P5.3: the Array Store's banks, logical 0 upward
    for (const l of used) list.push(byte('RAM_MAP', l));
    if (SY_has('SRC_NBLK')) { const ch = srcChain(m, S); if (ch.banks.length !== ch.n) list.push(F); for (const b of ch.banks) list.push(b); }   // P6.1: the source chain is the owner list of its banks (a count that differs from the walk is a fault: F is not fitted)
    if (SY_has('CODE_NB')) {   // P6.3: the code chain is an owner list: from the head bank (WIN_CODE's, which is not claimed) CODE_NB links of the trailers at $9FFC, each a claimed bank
      let b = byte('CODE_HEAD'); const nb = byte('CODE_NB');
      for (let i = 0; i < nb; i++) { const nx = bankBytes(m, b)[0x1FFC]; if (nx === 0xFF) { list.push(F); break; } list.push(nx); b = nx; }
    }
    if (SY_has('SPILL_NB')) {   // P6.4: the spill chain is an owner list: SPILL_NB blocks, newest first from SPILL_TOP, each header's first byte (the bank's first byte, $6000) the next older block; a bank that is not fitted marks a broken chain
      let b = byte('SPILL_TOP'); const nb = byte('SPILL_NB');
      for (let i = 0; i < nb; i++) { if (b >= F) { list.push(F); break; } list.push(b); b = bankBytes(m, b)[0]; }
    }
    return { F, list, n, used, cells: { n, d, c } };
  };
  const rebuild = () => {
    const why = [], { F, list, n, used } = owners(), live = freeSet();
    if (new Set(list).size !== list.length) why.push(`a bank is listed twice: ${list.join(',')}`);
    if (list.some((b) => b >= F)) why.push(`an owner lists a bank that is not fitted: ${list.join(',')}`);
    const want = []; for (let b = 0; b < F; b++) if (!list.includes(b)) want.push(b);
    if (want.join() !== [...live].join()) why.push(`bitmap free = [${[...live].join(',')}], the owners' lists give [${want.join(',')}]`);
    if (byte('MGR_FREE_CNT') !== live.size) why.push(`free count cell ${byte('MGR_FREE_CNT')}, the bitmap has ${live.size}`);
    for (let i = n; i < 4; i++) if (byte('MGR_STMT', i) !== 0xFF) why.push(`unused statement entry ${i} holds ${byte('MGR_STMT', i)}`);
    if (SY_has('CS_L0') && byte('RAM_MAP', 255) !== byte('WIN_POOL_LO')) why.push(`map entry 255 holds ${byte('RAM_MAP', 255)}, not the pool-low bank ${byte('WIN_POOL_LO')} (P6.2, D13)`);   // P6.2: compile bank 255 is the pool-low bank, a fixed entry
    for (let l = 0; l < 255; l++) if (!used.has(l) && byte('RAM_MAP', l) !== 0xFF) { why.push(`unused map entry ${l} holds ${byte('RAM_MAP', l)}`); break; }
    return why;
  };
  const slots = () => slotState(m).slots;
  return { byte, call, stmt, data, csp, code, relcode, release, free, snap, freeSet, owners, rebuild, slots };
}

// P6.1: run fn() (a kit call that borrows the CPU: mgrKit.call, textKit.call) and give the CPU back as it was, so the typing helpers carry on from the key wait they stopped at.
export function keepCpu(m, fn) {
  const st = m.cpu.state, saved = { ...st };
  try { return fn(); } finally { Object.assign(st, saved); }
}
