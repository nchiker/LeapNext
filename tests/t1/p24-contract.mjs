// P2.4 T1 t1:p24-contract: the register contract of the ten bank-6 entries through the gate (docs/parts/P2.4.md "Register contract"). For 40 random register sets, with IFF 0 and 1: IX, IY, the alternate set,
// IFF1/IFF2 and register $32 (the shown command bank) are equal before and after every entry; carry clear = success; outputs as the table (FS_OPEN HL/DE = size, FS_READ/FS_WRITE HL advanced and
// DE = 0 or the bytes not read); FS_TO_BASIC for A = 0..255: 1-11 -> +20, every other value unchanged; FS_PRESENT returns A = 1 with carry clear.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, doorCounts, poke, FS_ENTRY } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [], d = diskHost({ files: { 'A.BIN': Uint8Array.from({ length: 300 }, (_, i) => i & 255), 'D.BIN': new Uint8Array(5) } });
  const m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S), st = K.st;
  K.boot();
  const rnd = (() => { let s = 4242; return () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296; })();
  const r16 = () => (rnd() * 65536) | 0;
  const keep = () => ({ ix: st.ix, iy: st.iy, af_: st.af_, bc_: st.bc_, de_: st.de_, hl_: st.hl_ });
  let calls = 0;
  const callKeep = (tag, entry, regs, iff, want) => {
    const set = { ix: r16(), iy: r16(), af_: r16(), bc_: r16(), de_: r16(), hl_: r16() };
    const before = JSON.stringify(set), cmd0 = doorCounts(m).command;
    const r = K.call(entry, { ...regs, ...set }, { iff });
    calls++;
    if (JSON.stringify(keep()) !== before) bad.push(`${tag}: IX, IY or the alternate set changed (iff ${iff})`);
    if (st.iff1 !== iff || st.iff2 !== iff) bad.push(`${tag}: IFF is ${st.iff1}${st.iff2}, was ${iff}${iff}`);
    if (doorCounts(m).command !== cmd0 || doorCounts(m).command !== null) bad.push(`${tag}: $32 shows command bank ${doorCounts(m).command}`);
    if (want) { const e = want(r); if (e) bad.push(`${tag}: ${e}`); }
    return r;
  };
  const NAME = K.NAME;
  for (let i = 0; i < 40; i++) {
    const iff = i & 1, t = `set ${i}`;
    K.name('A.BIN');
    callKeep(`${t} open`, FS_ENTRY.open, { a: 1, b: 0, c: 0, h: NAME >> 8, l: NAME & 255 }, iff, (r) => (r.carry || r.hl !== 300 || r.de !== 0 ? `FS_OPEN ${JSON.stringify({ c: r.carry, a: r.a, hl: r.hl, de: r.de })}` : null));
    callKeep(`${t} read`, FS_ENTRY.read, { c: 0, h: K.BUF >> 8, l: K.BUF & 255, d: 0, e: 100 }, iff, (r) => (r.carry || r.de !== 0 || r.hl !== K.BUF + 100 ? `FS_READ ${JSON.stringify({ c: r.carry, a: r.a, hl: r.hl, de: r.de })}` : null));
    callKeep(`${t} close`, FS_ENTRY.close, { c: 0 }, iff, (r) => (r.carry ? `FS_CLOSE ${r.a}` : null));
    K.name('W.BIN'); poke(m, K.BUF2, K.bytes(20));
    callKeep(`${t} open w`, FS_ENTRY.open, { a: 2, b: 0, c: 1, h: NAME >> 8, l: NAME & 255 }, iff, (r) => (r.carry || r.hl !== 0 || r.de !== 0 ? `FS_OPEN write ${JSON.stringify({ c: r.carry, a: r.a })}` : null));
    callKeep(`${t} write`, FS_ENTRY.write, { c: 1, h: K.BUF2 >> 8, l: K.BUF2 & 255, d: 0, e: 20 }, iff, (r) => (r.carry || r.de !== 0 || r.hl !== K.BUF2 + 20 ? `FS_WRITE ${JSON.stringify({ c: r.carry, a: r.a, hl: r.hl, de: r.de })}` : null));
    callKeep(`${t} close w`, FS_ENTRY.close, { c: 1 }, iff, (r) => (r.carry ? `FS_CLOSE write ${r.a}` : null));
    K.name('D.BIN');
    callKeep(`${t} erase`, FS_ENTRY.erase, { b: 0, c: 2, h: NAME >> 8, l: NAME & 255 }, iff, (r) => (r.carry ? `FS_ERASE ${r.a}` : null));
    if (d.get('D.BIN') !== undefined) bad.push(`${t}: D.BIN not erased`);
    callKeep(`${t} discard`, FS_ENTRY.discard, { c: 3 }, iff, (r) => (r.carry ? `FS_DISCARD ${r.a}` : null));
    callKeep(`${t} unwind`, FS_ENTRY.unwind, {}, iff, (r) => (r.carry ? `FS_UNWIND ${r.a}` : null));
    callKeep(`${t} reset`, FS_ENTRY.reset, {}, iff, (r) => (r.carry ? `FS_RESET ${r.a}` : null));
    callKeep(`${t} present`, FS_ENTRY.present, { a: 0x55, f: 0xFF }, iff, (r) => (r.carry || r.a !== 1 ? `FS_PRESENT ${JSON.stringify({ c: r.carry, a: r.a })}` : null));
    callKeep(`${t} tobasic`, FS_ENTRY.tobasic, { a: 4 }, iff, (r) => (r.a !== 24 ? `FS_TO_BASIC(4) = ${r.a}` : null));
    // D.BIN comes back for the next set (written with the driver)
    K.name('D.BIN'); K.call(FS_ENTRY.open, { a: 2, b: 0, c: 3, h: NAME >> 8, l: NAME & 255 }); K.call(FS_ENTRY.close, { c: 3 });
  }
  notes.push(`${calls} entry calls with IFF 0 and 1: IX, IY, alternate set, IFF and $32 unchanged`);
  // FS_TO_BASIC for every A
  let wrong = 0;
  for (let a = 0; a < 256; a++) { const r = K.call(FS_ENTRY.tobasic, { a }); const want = a >= 1 && a <= 11 ? a + 20 : a; if (r.a !== want) { wrong++; if (wrong < 3) bad.push(`FS_TO_BASIC(${a}) = ${r.a}, wanted ${want}`); } }
  notes.push('FS_TO_BASIC: 1-11 -> +20, the other 245 values unchanged');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p24-contract');
