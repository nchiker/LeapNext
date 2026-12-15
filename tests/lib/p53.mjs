// P5.3 (docs/parts/P5.3.md 8): what the array-store units share: host encoders of the element form and of an LNA1 file, a reader of the store's entries from its banks, and a typed-session kit.
import { fileKit, mgrKit, diskHost, bankBytes, peek, w16, typeKeys } from '../../tools/machine.mjs';

export const int = (v) => [0, v < 0 ? 255 : 0, v & 255, (v >> 8) & 255, 0];
// a float in the full 5-byte form (exact binary values only)
export const flt = (v) => {
  let e = 0, x = Math.abs(v);
  while (x >= 1) { x /= 2; e++; }
  while (x < 0.5) { x *= 2; e--; }
  const m = Math.round(x * 2 ** 32), b = [(m >>> 24) & 0x7F, (m >>> 16) & 255, (m >>> 8) & 255, m & 255];
  return [128 + e, b[0] | (v < 0 ? 128 : 0), b[1], b[2], b[3]];
};
export const str = (s, width) => [s.length, ...Buffer.from(s, 'latin1'), ...new Array(width - 1 - s.length).fill(0)];
const le = (n) => [n & 255, (n >> 8) & 255];
export const lna = (kind, dims, width, records) => Uint8Array.from([...Buffer.from('LNA1'), kind, dims.length, ...dims.flatMap(le), width, ...records.flat()]);

export function session(ctx, { memory, files = {}, slow = 0 } = {}) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), d = diskHost({ files, slow });
  const m = ctx.machine('full', { images: 'build', disk: d.host, ...(memory ? { memory } : {}) }), k = mgrKit(m, SY), F = fileKit(m, SY);
  // the screen's non-blank rows after a typed line, then the key that leaves it
  const out = (line) => { F.type(line); const rows = F.rows().map((r) => r.trim()).filter(Boolean); F.dismiss(); return rows; };
  const byte = (n) => peek(m, S(n))[0];
  const key = (...c) => { typeKeys(m, SY, c, { maxInstr: 300_000_000 }); F.wait(); };
  // RUN the stored program: the screen's rows, the key that leaves it, then the cursor to the end so typed lines are commands
  const run = () => { const rows = out('RUN'); for (let i = 0; i < 4; i++) key(SY.get('KEY_PAGE_DOWN')); return rows; };
  // the store's entries, read from its banks: [{ kind, dims, name, at, size, data }]
  const store = () => {
    const n = byte('MGR_ST_N');
    if (!n) return [];
    const mem = Buffer.concat(Array.from({ length: n }, (_, i) => bankBytes(m, peek(m, S('RAM_MAP') + i)[0])));
    const end = w16(m, S('ST_NEXT')) + 65536 * peek(m, S('ST_NEXT') + 2)[0], list = [];
    for (let at = 16; at < end;) {
      const h = mem.subarray(at, at + 48), count = h[13] + 256 * h[14] + 65536 * h[15], bytes = count * h[9], size = (48 + bytes + 15) & ~15, dataAt = h[10] + 256 * h[11] + 65536 * h[12];
      list.push({ kind: h[0] & 3, dims: [h[1] + 256 * h[2], h[3] + 256 * h[4], h[5] + 256 * h[6], h[7] + 256 * h[8]].slice(0, ((h[0] >> 4) & 3) + 1), width: h[9], name: h.subarray(17, 17 + h[16]).toString('latin1'), at, size, addrOk: dataAt === at + 48, data: Buffer.from(mem.subarray(at + 48, at + 48 + bytes)) });
      at += size;
    }
    return list;
  };
  // the manager and the store agree
  const check = () => {
    const why = k.rebuild(), list = store(), n = byte('MGR_ST_N'), end = list.length ? list.at(-1).at + list.at(-1).size : 0;
    if (n !== Math.ceil(end / 8192)) why.push(`${n} store banks for an end of ${end}`);
    if (list.some((e) => !e.addrOk)) why.push('an entry\'s data address is not entry + 48');
    if (byte('MGR_DATA_BASE') !== n) why.push(`data base ${byte('MGR_DATA_BASE')}, store ${n}`);
    return why;
  };
  return { m, S, SY, F, k, d, out, run, key, byte, store, check };
}
