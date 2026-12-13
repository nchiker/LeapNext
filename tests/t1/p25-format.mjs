// P2.5 T1 t1:p25-format: the CODE file (docs/parts/P2.5.md "Formats"): what FS_FILE writes equals, byte for byte, the output of an INDEPENDENT writer in this unit (the 21-byte header block, the data block: n + 2, flag $FF,
// the bytes, their parity) for 10 (start, n) ranges; and LOAD / VERIFY of hand-built bad files each give 12: flag, type 0 / 1 / 2, header length, header parity, data-block length, data flag, data parity, and files cut at
// 6 points. DFLAG2 (review L1, mutant noDflag): a data flag of 0 whose parity is the one a $FF flag would give, so only the flag check can refuse it (DFLAG's parity is made from its own flag, which the parity check catches first). A bad data parity leaves the bytes already loaded where they are (Leap's rule); handle 3 is closed after every one. [The stock side of the round trip is t2:p25-stock-code.]
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, partHandle, stockPoke as poke, stockPeek as peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const FS_E_FILE = 0x202E;
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
// the independent writer: [19, 0], flag 0, type 3, 10-byte name, length, start, 0, $80, parity; then [n + 2], $FF, data, parity
function tap(name, start, data, o = {}) {
  const hdr = [o.flag ?? 0, o.type ?? 3, ...Buffer.from(name.padEnd(10, ' ').slice(0, 10), 'latin1'), data.length & 255, data.length >> 8, start & 255, start >> 8, 0, 0x80];
  const hp = hdr.reduce((a, v) => a ^ v, 0) ^ (o.hparity ?? 0);
  const n2 = o.dlen ?? data.length + 2, dflag = o.dflag ?? 0xFF;
  const dp = data.reduce((a, v) => a ^ v, dflag) ^ (o.dparity ?? 0);
  return Uint8Array.from([o.hlen ?? 19, 0, ...hdr, hp, n2 & 255, n2 >> 8, dflag, ...data, dp]);
}

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [];
  const data = Uint8Array.from({ length: 300 }, (_, i) => (i * 13 + 5) & 255);
  const files = {};
  const variants = { FLAG: { flag: 1 }, TYPE0: { type: 0 }, TYPE1: { type: 1 }, TYPE2: { type: 2 }, HLEN: { hlen: 18 }, HPAR: { hparity: 1 }, DLEN: { dlen: 303 }, DFLAG: { dflag: 0 }, DFLAG2: { dflag: 0, dparity: 0xFF }, DPAR: { dparity: 1 } };
  for (const [k, o] of Object.entries(variants)) files[`${k}.TAP`] = tap('V', 40000, data.slice(0, 100), o);
  const good = tap('V', 40000, data.slice(0, 100));
  [10, 21, 22, 24, 24 + 50, good.length - 1].forEach((n, i) => { files[`CUT${i}.TAP`] = good.slice(0, n); });
  files['GOOD.TAP'] = good;
  const d = diskHost({ files }), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S);
  K.boot();
  const file = (word, t) => { poke(m, K.NAME, [...Buffer.from(t, 'latin1'), 0]); try { return K.call(FS_E_FILE, { a: word, h: K.NAME >> 8, l: K.NAME & 255 }); } catch (e) { throw new Error(`FS_FILE ${word} ${t}: ${e.message}`); } };
  const closed3 = () => partHandle(m, 3).state === 'closed' && K.own() === 0;
  // writer vs reader
  const ranges = [[16384, 1], [32768, 255], [32768, 256], [32768, 257], [38000, 1000], [16384, 4096], [24576, 2048], [65535, 1], [65534, 2], [16384, 4000]];   // [65534, 2] and [65535, 1] end at $FFFF (the bytes are read, not poked: the stack is below)
  for (const [ri, [start, n]] of ranges.entries()) {
    const nm = `T${ri}`;
    const bytes = start >= 65534 ? peek(m, start, n) : Uint8Array.from({ length: n }, (_, i) => (i * 7 + start) & 255);
    if (start < 65534) poke(m, start, bytes);
    const r = file(0, `"c:${nm}" CODE ${start},${n}`);
    if (r.carry) { bad.push(`SAVE ${start},${n}: status ${r.a}`); continue; }
    const got = d.get(`${nm}.TAP`), want = tap(nm, start, bytes);
    if (!got || !same(got, want)) bad.push(`SAVE ${start},${n}: the file differs from the independent writer (${got ? got.length : 'none'} B, wanted ${want.length})`);
    if (start < 65534) { poke(m, start, new Uint8Array(n)); const l = file(1, `"c:${nm}" CODE`);
      if (l.carry || !same(peek(m, start, n), bytes)) bad.push(`LOAD ${start},${n}: status ${l.a}, bytes ${same(peek(m, start, n), bytes) ? 'equal' : 'differ'}`); }
    if (!closed3()) bad.push(`${n}: handle 3 left open`);
  }
  notes.push(`${ranges.length} ranges: the file equals the independent writer byte for byte, LOAD gives the bytes back`);
  // the writer's own file loads, bad variants do not
  let r = file(1, '"c:good" CODE'); if (r.carry || !same(peek(m, 40000, 100), data.slice(0, 100))) bad.push(`GOOD.TAP (the independent writer's file): status ${r.a}`);
  for (const k of [...Object.keys(variants), 'CUT0', 'CUT1', 'CUT2', 'CUT3', 'CUT4', 'CUT5']) for (const word of [1, 2]) {
    poke(m, 40000, word === 2 ? data.slice(0, 100) : new Uint8Array(100));   // VERIFY: RAM equals the file's bytes, so only the file's own fault can fail it
    r = file(word, `"c:${k}" CODE`);
    if (!(r.carry && r.a === 12)) bad.push(`${k} ${word === 1 ? 'LOAD' : 'VERIFY'}: ${JSON.stringify({ c: r.carry, a: r.a })}, wanted 12`);
    if (!closed3()) bad.push(`${k}: handle 3 left open`);
  }
  // the policy: a bad data parity leaves the loaded bytes; a bad header loads nothing
  poke(m, 40000, new Uint8Array(100)); file(1, '"c:DPAR" CODE');
  if (!same(peek(m, 40000, 100), data.slice(0, 100))) bad.push('DPAR: the bytes read before the bad parity were not left in place');
  poke(m, 40000, new Uint8Array(100)); file(1, '"c:HPAR" CODE');
  if (!peek(m, 40000, 100).every((v) => v === 0)) bad.push('HPAR: a bad header loaded bytes');
  notes.push('16 bad files x LOAD and VERIFY: 12 and handle 3 closed; bad data parity leaves the bytes, a bad header loads none');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') + (bad.length > 4 ? ` (+${bad.length - 4})` : '') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p25-format');
