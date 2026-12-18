// P8.2 t1:p82-regs: every `out ($27),a` of the picture module of bank 6 (FWP_PALIN to FWP_END, banks/ln_pic.inc) is directly after `ld a,n` with n one of the video registers it uses ($41 $42 $43 $47 $48 $5B $5C) or the storage part's XOR
// register $CC, never $32 (the gate's); no out (c) or block out except the one OTIR after the palette / record select (T0's R3 rows are the other half). Plants of $32 and $50 are flagged. Read from out/build/banks/6/bank.lst.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';

const OK = new Set([0x41, 0x42, 0x43, 0x47, 0x48, 0x5B, 0x5C, 0xCC]);
export function scan(text, lo, hi) {
  const rows = [], bad = [];
  for (const raw of text.split('\n')) {
    if (raw.length < 24 || !/^[0-9A-F]{4}$/.test(raw.slice(6, 10))) continue;
    const addr = parseInt(raw.slice(6, 10), 16), bytes = raw.slice(11, 23).trim().split(/\s+/).filter((x) => /^[0-9A-F]{2}$/.test(x)).map((x) => parseInt(x, 16));
    if (addr >= lo && addr < hi && bytes.length) rows.push({ addr, bytes });
  }
  rows.forEach((r, i) => { if (r.bytes.length === 2 && r.bytes[0] === 0xD3 && r.bytes[1] === 0x27) { const p = rows[i - 1]; if (!p || p.bytes[0] !== 0x3E || !OK.has(p.bytes[1])) bad.push(`$${r.addr.toString(16)} not after ld a,a listed register`); } });
  return { sites: rows.filter((r) => r.bytes.length === 2 && r.bytes[0] === 0xD3 && r.bytes[1] === 0x27).length, bad };
}
export default async function run(ctx) {
  const bad = [];
  const lst = Buffer.from(ctx.file('out/build/banks/6/bank.lst')).toString('latin1'), sym = Buffer.from(ctx.file('out/build/banks/6/bank.sym')).toString('latin1');
  const at = (n) => parseInt(new RegExp(`^${n}: EQU 0x([0-9A-Fa-f]+)`, 'm').exec(sym)?.[1] ?? 'x', 16);
  const lo = at('FWP_PALIN'), hi = at('FWP_END'), r = scan(lst, lo, hi);
  bad.push(...r.bad);
  if (r.sites < 12) bad.push(`only ${r.sites} register selects: the scan is blind`);
  const row = (addr, bytes, src) => `  9999${addr.toString(16).toUpperCase().padStart(4, '0')} ${bytes.padEnd(12)} ${src}`;
  for (const [v, tag] of [[0x32, '$32'], [0x50, '$50']]) {
    const planted = lst + '\n' + row(lo + 1, `3E ${v.toString(16).toUpperCase()}`, `ld a,${tag}`) + '\n' + row(lo + 3, 'D3 27', 'out (FS_SEL),a') + '\n';
    if (scan(planted, lo, hi).bad.length === 0) bad.push(`a select of ${tag} planted was not flagged`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : `${r.sites} register selects in FWP_PALIN..FWP_END, each after ld a,n of a listed register; plants of $32 and $50 flagged` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p82-regs');
