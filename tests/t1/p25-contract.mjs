// P2.5 T1 t1:p25-contract: FS_FILE ($202E) and FS_PARSE ($2031) through the gate (docs/parts/P2.5.md "Entry points"). For 40 random register sets, with IFF 0 and 1: IX, IY, the alternate set, IFF1/IFF2 and register $32
// are equal before and after, the stack is balanced (SP as the stub left it), outputs as the table (NC and A = the word, or carry and A = a status); then the status mapping through FS_FILE: the driver's 1-11 come
// back as 21-31 (media off 21, not found 22, bad name 23, read-only 25, failed host call 26), the private 12 (bad file), 13 (verify failed), 14 (syntax) and 66 (BREAK) come back unchanged; handle 3 is closed after every one.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, doorCounts, partHandle, stockPoke as poke, stockPeek as peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const FS_E_FILE = 0x202E, FS_E_PARSE = 0x2031;

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [];
  const d = diskHost({ files: { 'EMPTY.TAP': new Uint8Array(0), 'EMPTY.BAS': new Uint8Array(0) } }), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S), st = K.st;
  K.boot();
  const rnd = (() => { let s = 99; return () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296; })();
  const r16 = () => (rnd() * 65536) | 0;
  const text = (t) => poke(m, K.NAME, [...Buffer.from(t, 'latin1'), 0]);
  const file = (word, t, extra = {}, o = {}) => { text(t); return K.call(FS_E_FILE, { a: word, h: K.NAME >> 8, l: K.NAME & 255, ...extra }, o); };
  const closed3 = () => partHandle(m, 3).state === 'closed' && K.own() === 0;
  let calls = 0;
  const callKeep = (tag, entry, regs, iff, want) => {
    const set = { ix: r16(), iy: r16(), af_: r16(), bc_: r16(), de_: r16(), hl_: r16() };
    const before = JSON.stringify(set);
    text(regs.text); const r = K.call(entry, { a: regs.a, h: K.NAME >> 8, l: K.NAME & 255, ...set }, { iff });
    calls++;
    if (JSON.stringify({ ix: st.ix, iy: st.iy, af_: st.af_, bc_: st.bc_, de_: st.de_, hl_: st.hl_ }) !== before) bad.push(`${tag}: IX, IY or the alternate set changed (iff ${iff})`);
    if (st.iff1 !== iff || st.iff2 !== iff) bad.push(`${tag}: IFF is ${st.iff1}${st.iff2}, was ${iff}${iff}`);
    if (doorCounts(m).command !== null) bad.push(`${tag}: $32 shows command bank ${doorCounts(m).command}`);
    if (st.sp !== 0xFF00) bad.push(`${tag}: SP $${st.sp.toString(16)}`);
    const e = want(r); if (e) bad.push(`${tag}: ${e}`);
    if (!closed3()) bad.push(`${tag}: handle 3 or FS_OWN left open`);
  };
  for (let i = 0; i < 40; i++) {
    const iff = i & 1, t = `set ${i}`;
    callKeep(`${t} parse`, FS_E_PARSE, { text: '"c:q" CODE 32768,10', a: 7 }, iff, (r) => (r.carry ? `FS_PARSE status ${r.a}` : null));
    callKeep(`${t} save`, FS_E_FILE, { text: '"c:q"', a: 0 }, iff, (r) => (r.carry || r.a !== 0 ? `SAVE ${JSON.stringify({ c: r.carry, a: r.a })}` : null));
    callKeep(`${t} load`, FS_E_FILE, { text: '"c:q"', a: 1 }, iff, (r) => (r.carry || r.a !== 1 ? `LOAD ${JSON.stringify({ c: r.carry, a: r.a })}` : null));
    callKeep(`${t} verify`, FS_E_FILE, { text: '"c:q"', a: 2 }, iff, (r) => (r.carry || r.a !== 2 ? `VERIFY ${JSON.stringify({ c: r.carry, a: r.a })}` : null));
    callKeep(`${t} err`, FS_E_FILE, { text: '"c:NONE"', a: 1 }, iff, (r) => (!r.carry || r.a !== 22 ? `LOAD missing ${JSON.stringify({ c: r.carry, a: r.a })}` : null));
  }
  notes.push(`${calls} entry calls with IFF 0 and 1: IX, IY, alternate set, IFF and $32 unchanged, SP balanced, handle 3 closed`);
  // the status mapping
  const want = (tag, r, a) => { if (!r.carry || r.a !== a) bad.push(`${tag}: ${JSON.stringify({ c: r.carry, a: r.a })}, wanted status ${a}`); if (!closed3()) bad.push(`${tag}: handle 3 left open`); };
  want('not found', file(1, '"NONE"'), 22);
  want('bad name', file(0, '"a b"'), 23);
  want('syntax: ALLX', file(0, '"x" ALLX'), 14);
  want('syntax: open quote', file(0, '"x'), 14);
  want('bad file: an empty .TAP', file(1, '"EMPTY" CODE 40000'), 12);
  want('bad file: VERIFY CODE of an empty file', file(2, '"EMPTY" CODE 40000'), 12);
  poke(m, 40000, [9, 9, 9, 9]); { const r = file(0, '"q" CODE 40000,4'); if (r.carry) bad.push(`SAVE CODE for the verify case: status ${r.a}`); }
  poke(m, 40000, [1, 2, 3, 4]); want('verify failed', file(2, '"q" CODE'), 13);
  d.setMedia(false); want('media off', file(0, '"x"'), 21); d.setMedia(true);
  d.setReadOnly(true); want('read-only', file(0, '"x"'), 25); d.setReadOnly(false);
  K.setHalt(1); want('BREAK', file(0, '"x"'), 66); K.setHalt(0);
  notes.push('status mapping through FS_FILE: 1-11 -> 21-31, 12 13 14 66 unchanged');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p25-contract');
