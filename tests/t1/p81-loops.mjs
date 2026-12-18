// P8.1 t1:p81-loops: the loops of bank 6's file words (banks/ln_words.inc, FS_WORD to FW_END). THE LISTING SCAN of out/build/banks/6/bank.lst: the backward jr/djnz are exactly those named in WANT, each in its
// routine (a plant of one more must fail the scan). Run cases through the entry FS_E_WORD ($2034): FW_DEC (the decimal of a 32-bit size: 0, 9, 10, 99, 65,536, 1,000,000,000, 4,294,967,295: at most 10 digits and 32 passes a digit),
// FW_FMT (a name of 1 and of 12 characters, padded to 13), an unknown operation (error 30) and FW_FREEH's limit (three user handles open: COPY gives 27, tested in t2:p83-three).
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, peek, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export function scan(text, lo, hi) {
  let parent = ''; const per = {};
  for (const raw of text.split('\n')) {
    if (raw.length < 24 || !/^[0-9A-F]{4}$/.test(raw.slice(6, 10))) continue;
    const addr = parseInt(raw.slice(6, 10), 16);
    const bytes = raw.slice(11, 23).trim().split(/\s+/).filter((x) => /^[0-9A-F]{2}$/.test(x)).map((x) => parseInt(x, 16)), src = raw.slice(24);
    const lab = /^([A-Za-z_.][\w.]*):?(\s|$)/.exec(src);
    if (lab && !/\b(EQU|MACRO|ENDM|DEFINE)\b/.test(src) && !lab[1].startsWith('.')) parent = lab[1];
    if (addr < lo || addr >= hi || bytes.length !== 2) continue;
    if ([0x18, 0x20, 0x28, 0x30, 0x38, 0x10].includes(bytes[0]) && bytes[1] >= 0x80) per[parent] = (per[parent] ?? 0) + 1;
  }
  return per;
}
export default async function run(ctx) {
  const bad = [], notes = [];
  const lst = Buffer.from(ctx.file('out/build/banks/6/bank.lst')).toString('latin1'), sym = Buffer.from(ctx.file('out/build/banks/6/bank.sym')).toString('latin1');
  const at = (n) => parseInt(new RegExp(`^${n}: EQU 0x([0-9A-Fa-f]+)`, 'm').exec(sym)?.[1] ?? 'x', 16);
  const lo = at('FS_WORD'), hi = at('FW_END');
  const per = scan(lst, lo, hi), WANT = { FW_COPY: 1, FW_FREEH: 1, FW_FMT: 2, FW_DEC: 3 };
  if (JSON.stringify(Object.entries(per).sort()) !== JSON.stringify(Object.entries(WANT).sort())) bad.push(`backward jumps ${JSON.stringify(per)}, wanted ${JSON.stringify(WANT)}`);
  const row = (addr, bytes, src) => `  9999${addr.toString(16).toUpperCase().padStart(4, '0')} ${bytes.padEnd(12)} ${src}`;   // a listing line: 6 columns of line number, the address, the bytes, the source
  const more = scan(lst + '\n' + row(lo + 3, '20 FA', 'jr nz,$-4') + '\n', lo, hi);
  if (Object.values(more).reduce((a, b) => a + b, 0) !== Object.values(per).reduce((a, b) => a + b, 0) + 1) bad.push('a planted backward jump was not seen by the scan');
  notes.push(`${Object.values(per).reduce((a, b) => a + b, 0)} backward jr/djnz in ${Object.keys(per).length} routines of FS_WORD..FW_END; a plant is seen`);
  const m = ctx.machine('full', { images: 'build', disk: diskHost().host }), S = (n) => ctx.sym('build-home', n), K = storageKit(m, S); K.boot();
  const CB = S('CHUNK_BUF'), OUT = S('DETOK_BUF');
  const fmt = (name, size) => {
    poke(m, CB, [...Buffer.from(name, 'latin1'), ...new Array(16 - name.length).fill(0)]);
    poke(m, CB + 12, [size & 255, (size >>> 8) & 255, (size >>> 16) & 255, (size >>> 24) & 255]);
    const r = K.call(0x2034, { a: 4, b: 0 });
    const t = Buffer.from(peek(m, OUT, 40)).toString('latin1'); return { r, text: t.slice(0, t.indexOf('\0')) };
  };
  for (const [name, size] of [['A', 0], ['B.C', 9], ['D', 10], ['E', 99], ['F.TXT', 65536], ['G', 1000000000], ['H', 4294967295], ['ABCDEFGH.TXT', 123456789]]) {
    const { r, text } = fmt(name, size), want = name.padEnd(13) + String(size);
    if (r.carry || text !== want) bad.push(`FMT ${name} ${size}: "${text}" want "${want}" carry ${r.carry}`);
    if (r.instr > 40000) bad.push(`FMT ${size}: ${r.instr} instructions`);
  }
  const u = K.call(0x2034, { a: 99 });
  if (!u.carry || u.a !== 30) bad.push(`unknown operation: ${JSON.stringify(u)}`);
  notes.push('FW_DEC and FW_FMT: 0, 9, 10, 99, 65,536, 10^9, 2^32-1 and a 12-character name exact, under 40,000 instructions; an unknown operation is 30');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p81-loops');
