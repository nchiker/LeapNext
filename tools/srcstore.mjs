// P6.1 (docs/parts/P6.1.md 2.1-2.4, plan review M6, D13): the test harness's one writer and reader of the program text in its source blocks.
// It writes the chain exactly as the ROM's append does (SRC_E_PUT at the end of the chain, as LOAD does): a record is u16le(text + 1), the text, CR (3 to 258 B);
// a block holds records up to 8,184 B after its 8 B header; a record that does not fit starts a new block (no split); a block is claimed like MGR_CLAIM_SRC
// (the lowest free bank, only while more than 4 are free; the first block raises MGR_FLOOR by 1), and the cells SRC_NBLK, SRC_HEAD, SRC_TAIL, SRC_LINES are set.
// A chain already held is released first (as FP_RESET's SRC_E_FREE does). t2:p61-harness-equal checks it against the ROM's LOAD of the same text.
// The test aid writes added RAM directly (the ROM would use the DMA); the result must pass t1:p51-rebuild's owner check (mgrKit.owners walks the chain).
import { peek, poke } from './machine.mjs';

export const SRC_CAP = 8184, SRC_FLOOR_BANKS = 4;
export const SRC_SIG = 0x4C, SRC_SIG_XOR = 0xA5;   // P6.6: header bytes 6-7 of every block
const sign = (r, b) => { r[b * 8192 + 6] = SRC_SIG; r[b * 8192 + 7] = b ^ SRC_SIG_XOR; };

const hasSym = (S, n) => { try { return S(n) !== undefined; } catch { return false; } };
export const hasSource = (S) => hasSym(S, 'SRC_NBLK');
const byte = (m, a) => peek(m, a)[0];
const w = (m, a) => { const b = peek(m, a, 2); return b[0] | (b[1] << 8); };
const put = (m, a, v) => poke(m, a, [v & 255]);
const put16 = (m, a, v) => poke(m, a, [v & 255, (v >> 8) & 255]);
const ram = (m) => { const mem = m.added?.memory; if (!mem) throw new Error('srcstore: no added memory on this machine'); return mem.ram; };

export function record(line) {
  const t = Buffer.from(line, 'latin1');
  if (t.length > 255) throw new Error(`srcstore: a line of ${t.length} characters (limit 255)`);
  return Buffer.concat([Buffer.from([(t.length + 1) & 255, (t.length + 1) >> 8]), t, Buffer.from([13])]);
}

// the chain as { banks, lines, used, bytes } read from the cells and the blocks' headers
export function chain(m, S) {
  const out = { n: byte(m, S('SRC_NBLK')), banks: [], lines: w(m, S('SRC_LINES')), headers: [] };
  if (!out.n) return out;
  const r = ram(m);
  let b = byte(m, S('SRC_HEAD'));
  for (let i = 0; i < out.n + 1 && b !== 0xFF; i++) {
    const o = b * 8192;
    out.banks.push(b);
    out.headers.push({ bank: b, next: r[o], prev: r[o + 1], lines: r[o + 2] | (r[o + 3] << 8), used: r[o + 4] | (r[o + 5] << 8), reserved: r[o + 6] | (r[o + 7] << 8) });
    b = r[o];
  }
  return out;
}

// the program text as lines (latin-1 strings), walking the chain by the records' own length fields
export function readLines(m, S) {
  const c = chain(m, S), r = ram(m), out = [];
  for (const h of c.headers) {
    let p = h.bank * 8192 + 8;
    for (let i = 0; i < h.lines; i++) { const len = r[p] | (r[p + 1] << 8); out.push(Buffer.from(r.subarray(p + 2, p + 1 + len)).toString('latin1')); p += 2 + len; }
  }
  return out;
}
// the whole block images in order (each 8,192 B), for byte-for-byte comparison; the bytes after SB_USED are not part of the content, so they are cut off
export function blockImages(m, S) {
  const r = ram(m);
  return chain(m, S).headers.map((h) => ({ bank: h.bank, bytes: Buffer.from(r.subarray(h.bank * 8192, h.bank * 8192 + 8 + h.used)) }));
}

const freeBit = (m, S, b) => (byte(m, S('MGR_BITMAP') + (b >> 3)) >> (b & 7)) & 1;
function setFree(m, S, b, free) {
  const a = S('MGR_BITMAP') + (b >> 3), bit = 1 << (b & 7), v = byte(m, a);
  if (!!(v & bit) === free) return;
  put(m, a, free ? v | bit : v & ~bit & 255);
  put(m, S('MGR_FREE_CNT'), byte(m, S('MGR_FREE_CNT')) + (free ? 1 : -1));
}
// MGR_CLAIM_SRC: the lowest free bank while more than 4 are free; null = refused, nothing changed
export function claim(m, S) {
  if (byte(m, S('MGR_FREE_CNT')) <= SRC_FLOOR_BANKS) return null;
  let b = 0; while (!freeBit(m, S, b)) b++;
  setFree(m, S, b, false);
  const n = byte(m, S('SRC_NBLK'));
  put(m, S('SRC_NBLK'), n + 1);
  if (n === 0) put(m, S('MGR_FLOOR'), byte(m, S('MGR_FLOOR')) + 1);
  return b;
}
// SRC_E_FREE: every block back, the floor lowered with the last
export function freeAll(m, S) {
  for (const b of chain(m, S).banks) {
    ram(m).fill(0, b * 8192 + 6, b * 8192 + 8);   // P6.6: a release clears the signature (SRC_FREE1)
    setFree(m, S, b, true);
    const n = byte(m, S('SRC_NBLK'));
    if (n) { put(m, S('SRC_NBLK'), n - 1); if (n === 1) put(m, S('MGR_FLOOR'), byte(m, S('MGR_FLOOR')) - 1); }
  }
  put(m, S('SRC_NBLK'), 0); put(m, S('SRC_HEAD'), 0); put(m, S('SRC_TAIL'), 0); put16(m, S('SRC_LINES'), 0);
  put16(m, S('SRC_CUR_IDX'), 0xFFFF);   // P6.1 code review M1: the reader's cursor is invalid ($FFFF), as the ROM's SRC_GO / MGR_INIT leave it
}
// append (the end of the chain; the ROM's SRC_E_PUT at index SRC_LINES): false = refused (no block free), nothing changed
export function append(m, S, line) {
  put16(m, S('SRC_CUR_IDX'), 0xFFFF);   // M1: the ROM's append clears the cursor
  const rec = record(line), r = ram(m);
  let tail = byte(m, S('SRC_NBLK')) ? byte(m, S('SRC_TAIL')) : null;
  let used = tail === null ? 0 : r[tail * 8192 + 4] | (r[tail * 8192 + 5] << 8);
  if (tail === null || used + rec.length > SRC_CAP) {
    const nb = claim(m, S);
    if (nb === null) return false;
    const o = nb * 8192;
    r.fill(0, o, o + 8);
    r[o] = 0xFF; r[o + 1] = tail === null ? 0xFF : tail; sign(r, nb);
    if (tail === null) put(m, S('SRC_HEAD'), nb); else r[tail * 8192] = nb;
    put(m, S('SRC_TAIL'), nb);
    tail = nb; used = 0;
  }
  const o = tail * 8192;
  r.set(rec, o + 8 + used);
  used += rec.length;
  r[o + 4] = used & 255; r[o + 5] = used >> 8;
  const lines = (r[o + 2] | (r[o + 3] << 8)) + 1;
  r[o + 2] = lines & 255; r[o + 3] = lines >> 8;
  put16(m, S('SRC_LINES'), w(m, S('SRC_LINES')) + 1);
  return true;
}
// replace the whole program with `lines` (the harness's putStore / setProgram); returns false if memory ran out (what was stored stays)
export function putSource(m, S, lines) {
  freeAll(m, S);
  let ok = true;
  for (const l of lines) if (!append(m, S, l)) { ok = false; break; }
  return ok;
}

// the logical store: every record's bytes in chain order, as the pool held them before P6.1 (u16le(text + 1), text, CR); the tests that compare "the store" keep their form through this
export function storeBytes(m, S) {
  const r = ram(m);
  return Buffer.concat(chain(m, S).headers.map((h) => Buffer.from(r.subarray(h.bank * 8192 + 8, h.bank * 8192 + 8 + h.used))));
}

// walk one block's records by their length fields: { p: the offset after the last record walked, cnt: the records walked } (a block that is consistent ends at p = 8 + used with cnt = lines)
export function scan(m, h) {
  const r = ram(m), base = h.bank * 8192;
  let p = 8, cnt = 0;
  while (cnt < h.lines && p < 8 + h.used) { p += 2 + (r[base + p] | (r[base + p + 1] << 8)); cnt++; }
  return { p, cnt };
}

// a byte of the logical store (the records' bytes in chain order, as storeBytes gives them): the test's corruption control
export function pokeStore(m, S, off, value) {
  const r = ram(m);
  for (const h of chain(m, S).headers) {
    if (off < h.used) { r[h.bank * 8192 + 8 + off] = value; return; }
    off -= h.used;
  }
  throw new Error('pokeStore: past the end of the store');
}

// plant raw records (each a Buffer already holding its 2-byte length, text and CR, valid or not) in one block: a corrupt block for the tests of the reader's bound (L7). The chain must be empty or one block with room.
export function putRaw(m, S, recs) {
  freeAll(m, S);
  const nb = claim(m, S);
  if (nb === null) throw new Error('putRaw: no block');
  const r = ram(m), o = nb * 8192, body = Buffer.concat(recs);
  if (body.length > SRC_CAP) throw new Error('putRaw: more than one block');
  r.fill(0, o, o + 8); r[o] = 0xFF; r[o + 1] = 0xFF; sign(r, nb);
  r.set(body, o + 8);
  r[o + 2] = recs.length & 255; r[o + 3] = recs.length >> 8; r[o + 4] = body.length & 255; r[o + 5] = body.length >> 8;
  put(m, S('SRC_HEAD'), nb); put(m, S('SRC_TAIL'), nb); put16(m, S('SRC_LINES'), recs.length); put16(m, S('SRC_CUR_IDX'), 0xFFFF);   // M1
}
export const rawRecord = (text, lenField = null) => { const t = Buffer.from(text, 'latin1'); const len = lenField ?? t.length + 1; return Buffer.concat([Buffer.from([len & 255, len >> 8]), t, Buffer.from([13])]); };

// A byte of a bank (a test's control or canary; units may not touch .added.memory themselves).
export function bankByte(m, bank, off) { return ram(m)[bank * 8192 + off]; }
export function setBankByte(m, bank, off, v) { ram(m)[bank * 8192 + off] = v; }
