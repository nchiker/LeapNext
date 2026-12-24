// P6.6 (step 11a, warm start): the shared Reset helpers of its units (docs/parts/P6.6.md 6). Reset is the machine's own (CPU and devices; added RAM and stock RAM are kept), so the stock RAM is filled with noise first:
// only the source blocks in added RAM may bring anything back.
import { runUntil, pressKeys, ticks, peek, fileKit, diskHost, partHandle } from '../../tools/machine.mjs';
import { lcg } from './p61.mjs';

export const TICKS_PER_FRAME = 469504;       // as tests/t5/core.mjs [HW core/clock.js:11]
export const N_KEY = [[7, 3]];               // port $7FFE bit 3

export function noiseStock(m, seed = 66) { const rnd = lcg(seed); for (let a = 0x4000; a < 0x10000; a++) m.memory.ram[a] = rnd(256); }

// Reset and boot to the first key wait; returns the ticks it took. n: N held from the Reset and released at frame n after it (true: frame N_RELEASE). The boot waits for N to come up (code review M1), so the key wait is not
// a point at which the harness can release it.
export const N_RELEASE = 150;
export function reset(m, S, { n = false, seed = 66, noise = true } = {}) {
  if (noise) noiseStock(m, seed);
  m.reset();
  if (n) pressKeys(m, N_KEY, true);
  const t0 = ticks(m);
  if (n) {
    const up = t0 + (n === true ? N_RELEASE : n) * TICKS_PER_FRAME;
    while (ticks(m) < up) m.stepInstruction();
    pressKeys(m, N_KEY, false);
  }
  if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('Reset did not reach the key wait');
  return ticks(m) - t0;
}

export const cells = (m, S) => { const b = (name) => peek(m, S(name))[0]; return { nblk: b('SRC_NBLK'), lines: b('SRC_LINES') | (peek(m, S('SRC_LINES') + 1)[0] << 8), free: b('MGR_FREE_CNT'), floor: b('MGR_FLOOR') }; };

// the banks of an added-RAM copy that carry a good signature
export function signed(copy) {
  const out = [];
  for (let b = 0; b * 8192 < copy.length; b++) if (copy[b * 8192 + 6] === 0x4C && copy[b * 8192 + 7] === (b ^ 0xA5)) out.push(b);
  return out;
}
// write one source block into an added-RAM copy (a planted or damaged chain)
export function plant(copy, bank, { next = 0xFF, prev = 0xFF, records = [], lines = records.length, used = null } = {}) {
  const o = bank * 8192, body = Buffer.concat(records), u = used ?? body.length;
  copy.set([next, prev, lines & 255, lines >> 8, u & 255, u >> 8, 0x4C, bank ^ 0xA5], o);
  copy.set(body, o + 8);
}

// ---- P6.6b (step 11b): the session file (docs/parts/P6.6.md 3.2): build a .LNS from parts, take one apart, and a booted machine with a disk ----
export const latin = (s) => Buffer.from(s, 'latin1');
const u16 = (v) => [v & 255, (v >> 8) & 255];
export const text = (lines) => latin(lines.map((l) => l + '\r').join(''));
export const padded = (t) => Buffer.concat([t, Buffer.alloc(256 - (t.length % 256))]);
// a whole number / a number element (the .ARR form: 00 sign lo hi 00)
export const int = (v) => Buffer.from([0, v < 0 ? 0xFF : 0, ...u16(v & 0xFFFF), 0]);
// the .ARR image: kind 2/3, dims (array), element bytes, the elements
export const arr = (kind, dims, width, elems) => Buffer.concat([latin('LNA1'), Buffer.from([kind, dims.length, ...dims.flatMap(u16), width]), ...elems.map((e) => Buffer.from(e))]);
export const str = (s, width) => Buffer.concat([Buffer.from([s.length]), latin(s), Buffer.alloc(width - 1 - s.length)]);
export const entry = (kind, name, body) => Buffer.concat([Buffer.from([kind, name.length]), latin(name), Buffer.from(body)]);
export const num = (name, rec) => entry(0, name, rec);
export const sval = (name, s) => entry(1, name, Buffer.concat([Buffer.from([s.length]), latin(s)]));
// store and vars are lists of entry(); flag: null = as vars says (vars null = 0)
export function lns({ lines = [], store = [], vars = null, fmt = 1, magic = 'LNS', flag = null, textBytes = null } = {}) {
  const f = flag ?? (vars ? 1 : 0);
  return Buffer.concat([Buffer.from([0, ...latin(magic), fmt]), padded(textBytes ?? text(lines)), ...store, Buffer.from([0xFF, f]), ...(vars ? [...vars, Buffer.from([0xFF])] : [])]);
}
// take a file apart: { fmt, lines, store: [{kind,name,dims,width,data}], flag, vars: [{kind,name,...}], rest (bytes after the end) }
export function parse(b) {
  b = Buffer.from(b);
  if (b[0] !== 0 || b.toString('latin1', 1, 4) !== 'LNS') throw new Error('not a session file');
  let p = 5; const z = b.indexOf(0, p), textBytes = b.subarray(p, z);
  p += Math.floor(textBytes.length / 256) * 256 + 256;
  const lines = textBytes.toString('latin1').split('\r').slice(0, -1);
  const u8 = () => b[p++], take = (n) => { const s = b.subarray(p, p + n); if (s.length !== n) throw new Error('the file is short'); p += n; return s; };
  const name = () => take(u8()).toString('latin1');
  const image = () => {
    if (take(4).toString('latin1') !== 'LNA1') throw new Error('no LNA1');
    const kind = u8(), n = u8(), dims = []; for (let i = 0; i < n; i++) dims.push(take(2).readUInt16LE(0));
    const width = u8(), count = dims.reduce((a, d) => a * d, 1), data = [];
    for (let i = 0; i < count; i++) data.push(Buffer.from(take(width)));
    return { akind: kind, dims, width, data };
  };
  const store = [];
  for (let k = u8(); k !== 0xFF; k = u8()) store.push({ kind: k, name: name(), ...image() });
  const flag = u8(), vars = [];
  if (flag === 1) for (let k = u8(); k !== 0xFF; k = u8()) {
    const e = { kind: k, name: name() };
    if (k === 0) e.value = Buffer.from(take(5));
    else if (k === 1) e.value = take(u8()).toString('latin1');
    else Object.assign(e, image());
    vars.push(e);
  }
  return { fmt: b[4], textBytes, lines, store, flag, vars, rest: b.length - p };
}

// a booted machine with a disk; bad collects the faults
export function kit(ctx, bad, { files = {}, memory = 'plus-512k', onHost = null, ...disk } = {}) {
  const SY = ctx.syms('build-exrom', 'build-home'), d = diskHost({ files, ...disk });
  onHost?.(d.host);            // before the machine: the storage part takes the host's functions when it is built
  const m = ctx.machine('full', { images: 'build', disk: d.host, memory }), F = fileKit(m, SY);
  F.boot();
  // a typed command: the row-23 text, and the file handle is closed after it
  const cmd = (line) => { const t = F.cmd(line); if (F.own() !== 0 || partHandle(m, 3).state !== 'closed') bad.push(`${line}: handle 3 or FS_OWN left open`); return t; };
  const chk = (line, want) => { const t = cmd(line); if (t !== want) bad.push(`${line}: "${t}", wanted "${want}"`); return t; };
  return { SY, S: F.sym, d, m, F, cmd, chk };
}
