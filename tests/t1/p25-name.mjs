// P2.5 T1 t1:p25-name: the name rules and the qualifier parser through FS_PARSE (entry $2031, no file access; docs/parts/P2.5.md "Name rules").
// 54 texts (P5.3: ARRAY name takes the lexer's identifier and an optional '$', default extension .ARR), each a quoted name and what follows it: the expected volume, the name left in DETOK_BUF (zero ended, capitals, default extension), FS_KIND, FS_CSTART, FS_CLEN, or status 3 (bad name) / 14 (syntax).
// A name of 8+1+3 = 12 characters leaves a zero and no overrun (the guard bytes after DETOK_BUF's 13th byte are unchanged).
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, peek, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const FS_E_PARSE = 0x2031;
// [text, expected]: { vol, name, kind, start, len } or { err }
const CASES = [
  ['"A"', { vol: 0, name: 'A.BAS' }], ['"a"', { vol: 0, name: 'A.BAS' }], ['"c:x"', { vol: 0, name: 'X.BAS' }], ['"C:X"', { vol: 0, name: 'X.BAS' }], ['"m:Foo"', { vol: 1, name: 'FOO.BAS' }], ['"M:foo.txt"', { vol: 1, name: 'FOO.TXT' }],
  ['"x.txt"', { vol: 0, name: 'X.TXT' }], ['"12345678"', { vol: 0, name: '12345678.BAS' }], ['"12345678.123"', { vol: 0, name: '12345678.123' }], ['"A-B_1.T-1"', { vol: 0, name: 'A-B_1.T-1' }], ['"x.a"', { vol: 0, name: 'X.A' }],
  ['"123456789"', { err: 3 }], ['"12345678.1234"', { err: 3 }], ['"abc.abcd"', { err: 3 }], ['"a.b.c"', { err: 3 }], ['"a."', { err: 3 }], ['".a"', { err: 3 }], ['""', { err: 3 }], ['"c:"', { err: 3 }], ['"m:"', { err: 3 }],
  ['"t:x"', { err: 3 }], ['"n:x"', { err: 3 }], ['"a:x"', { err: 3 }], ['"a b"', { err: 3 }], ['"a/b"', { err: 3 }], ['"a*"', { err: 3 }], ['"a$"', { err: 3 }], ['"a:b"', { err: 3 }], ['"\xE9"', { err: 3 }],
  ['"abc', { err: 14 }], ['"c:abc', { err: 14 }],
  ['"x"   ', { vol: 0, name: 'X.BAS', kind: 0 }],
  ['"x" CODE', { vol: 0, name: 'X.TAP', kind: 1, start: 0, len: 0 }], ['"x" CODE 32768', { vol: 0, name: 'X.TAP', kind: 1, start: 32768, len: 0 }], ['"x" CODE 32768,100', { vol: 0, name: 'X.TAP', kind: 1, start: 32768, len: 100 }],
  ['"x" code 1,2', { vol: 0, name: 'X.TAP', kind: 1, start: 1, len: 2 }], ['"c:x.tap" CODE 65535,65535', { vol: 0, name: 'X.TAP', kind: 1, start: 65535, len: 65535 }], ['"m:x.bin" CODE  40000 , 5', { vol: 1, name: 'X.BIN', kind: 1, start: 40000, len: 5 }],
  ['"x" CODE 70000', { err: 14 }], ['"x" CODE 1,2,3', { err: 14 }], ['"x" ALL', { vol: 0, name: 'X.LNS', kind: 6 }], ['"x" ALLX', { err: 14 }], ['"x" ARRAY a', { vol: 0, name: 'X.ARR', kind: 2 }], ['"m:x" array Total9$  ', { vol: 1, name: 'X.ARR', kind: 2 }], ['"x" ARRAY', { err: 14 }], ['"x" ARRAYa', { err: 14 }], ['"x" ARRAY 1a', { err: 14 }], ['"x" ARRAY a_b', { vol: 0, name: 'X.ARR', kind: 2 }], ['"x" ARRAY a-b', { err: 14 }], ['"x" ARRAY a b', { err: 14 }], ['"x" EXT', { err: 14 }], ['"x" PICTURE', { err: 14 }], ['"x" junk', { err: 14 }], ['"x" CODE 5 junk', { err: 14 }],
  // P2.5 code review L5: a qualifier with a missing number or no space after CODE is refused
  ['"x" CODE5', { err: 14 }], ['"x" CODEX', { err: 14 }], ['"x" CODE 5,', { err: 14 }], ['"x" CODE ,5', { err: 14 }], ['"x" CODE ,', { err: 14 }], ['"x" CODE 5, 6', { vol: 0, name: 'X.TAP', kind: 1, start: 5, len: 6 }], ['"x" CODE   ', { vol: 0, name: 'X.TAP', kind: 1, start: 0, len: 0 }],
  ['"', { err: 14 }],
];

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], d = diskHost(), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S);
  K.boot();
  const DB = S('DETOK_BUF'), CELL = { vol: S('FS_VOLN'), kind: S('FS_KIND'), start: S('FS_CSTART'), len: S('FS_CLEN') };
  let n = 0;
  for (const [text, want] of CASES) {
    n++;
    poke(m, K.NAME, [...Buffer.from(text, 'latin1'), 0]);
    poke(m, DB, new Uint8Array(20).fill(0x77)); poke(m, DB + 13, [0xEE, 0xEE, 0xEE, 0xEE]);
    const r = K.call(FS_E_PARSE, { h: K.NAME >> 8, l: K.NAME & 255, a: 0x5A });
    const w16 = (a) => peek(m, a, 2)[0] | (peek(m, a + 1, 1)[0] << 8);
    const tag = JSON.stringify(text);
    if (want.err) { if (!r.carry || r.a !== want.err) bad.push(`${tag}: carry ${r.carry} a ${r.a}, wanted status ${want.err}`); continue; }
    if (r.carry) { bad.push(`${tag}: status ${r.a}, wanted ok`); continue; }
    const name = Buffer.from(peek(m, DB, 14)).toString('latin1').split('\0')[0];
    if (name !== want.name || peek(m, DB + want.name.length, 1)[0] !== 0) bad.push(`${tag}: name ${JSON.stringify(name)}, wanted ${want.name}`);
    if (peek(m, CELL.vol, 1)[0] !== want.vol) bad.push(`${tag}: volume ${peek(m, CELL.vol, 1)[0]}, wanted ${want.vol}`);
    if (want.kind !== undefined) {
      if (peek(m, CELL.kind, 1)[0] !== want.kind) bad.push(`${tag}: kind ${peek(m, CELL.kind, 1)[0]}`);
      if (want.start !== undefined && (w16(CELL.start) !== want.start || w16(CELL.len) !== want.len)) bad.push(`${tag}: start ${w16(CELL.start)} length ${w16(CELL.len)}`);
    }
    if (!peek(m, DB + 13, 4).every((v) => v === 0xEE)) bad.push(`${tag}: the guard bytes after DETOK_BUF's 13th byte changed`);
  }
  // P9.1: w: is a volume now (the name stays in the text, FN_P; the name checks are t2:p91-names): the parse is accepted and FS_VOLN is 2
  poke(m, K.NAME, [...Buffer.from('"w:x"'), 0]);
  { const r = K.call(FS_E_PARSE, { h: K.NAME >> 8, l: K.NAME & 255, a: 0x5A }); n++; if (r.carry || peek(m, CELL.vol, 1)[0] !== 2) bad.push(`"w:x": carry ${r.carry} a ${r.a} volume ${peek(m, CELL.vol, 1)[0]}, wanted ok and volume 2`); }
  // L5: a quote at the very end of the line, with a stale ':' just past the line's zero: still 14 (no closing quote), never 3 (the parse must not read past the zero)
  poke(m, K.NAME, [0x22, 0, 0x3A, 0x58, 0]);
  { const r = K.call(FS_E_PARSE, { h: K.NAME >> 8, l: K.NAME & 255, a: 0x5A }); n++; if (!r.carry || r.a !== 14) bad.push(`quote at the end + stale ':' : carry ${r.carry} a ${r.a}, wanted 14`); }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') + (bad.length > 4 ? ` (+${bad.length - 4})` : '') : `${n} texts: 8.3 names, c:/m: prefixes, default .BAS/.TAP, other prefixes and characters refused with 3, an open quote and every unknown qualifier with 14, CODE start/length parsed; no overrun past the 13th byte of DETOK_BUF` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p25-name');
