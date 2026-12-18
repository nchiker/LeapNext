// P9.1 t1:p91-regs: the register numbers of bank 6's network module (banks/ln_net.inc, FN_NAME to FN_LINK: the P9.1 part, P9.2's link routines are t1:p92-regs): the constants N_* of the listing equal the part's NET table (vendored core/net-part.js, through hw-net); every `out ($27),a`
// is directly after `ld a,n` with n one of the registers the module uses ($D1-$D7 and the version $D0), never $32 (the gate's) nor a storage register; no out (c) or block out (only INIR after one select, which reads).
// The command numbers NC_* equal NET_COMMAND (OPEN_WEB 1, OPEN_WEB_TEXT 2, CLOSE 6, ABORT 7). Plants of $32 and $C1 must be flagged. Read from out/build/banks/6/bank.lst and bank.sym.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { NET, NET_COMMAND } from '../lib/p91.mjs';

const OK = new Set([0xD0, 0xD1, 0xD2, 0xD3, 0xD4, 0xD5, 0xD6, 0xD7]);
export function scan(text, lo, hi) {
  const rows = [], bad = [];
  for (const raw of text.split('\n')) {
    if (raw.length < 24 || !/^[0-9A-F]{4}$/.test(raw.slice(6, 10))) continue;
    const addr = parseInt(raw.slice(6, 10), 16), bytes = raw.slice(11, 23).trim().split(/\s+/).filter((x) => /^[0-9A-F]{2}$/.test(x)).map((x) => parseInt(x, 16));
    if (addr >= lo && addr < hi && bytes.length) rows.push({ addr, bytes });
  }
  rows.forEach((r, i) => {
    if (r.bytes.length === 2 && r.bytes[0] === 0xD3 && r.bytes[1] === 0x27) { const p = rows[i - 1]; if (!p || p.bytes[0] !== 0x3E || !OK.has(p.bytes[1])) bad.push(`$${r.addr.toString(16)} not after ld a,n of a net register`); }
    if (r.bytes[0] === 0xED && [0x41, 0x49, 0x51, 0x59, 0x61, 0x69, 0x71, 0x79, 0xA3, 0xB3, 0xAB, 0xBB].includes(r.bytes[1])) bad.push(`$${r.addr.toString(16)} an out (c) or block out`);
  });
  return { sites: rows.filter((r) => r.bytes.length === 2 && r.bytes[0] === 0xD3 && r.bytes[1] === 0x27).length, bad };
}
export default async function run(ctx) {
  const bad = [];
  const lst = Buffer.from(ctx.file('out/build/banks/6/bank.lst')).toString('latin1'), sym = Buffer.from(ctx.file('out/build/banks/6/bank.sym')).toString('latin1');
  const at = (n) => parseInt(new RegExp(`^${n}: EQU 0x([0-9A-Fa-f]+)`, 'm').exec(sym)?.[1] ?? 'x', 16);
  const lo = at('FN_NAME'), hi = at('FN_LINK'), r = scan(lst, lo, hi);
  bad.push(...r.bad);
  if (r.sites < 14) bad.push(`only ${r.sites} register selects: the scan is blind`);
  for (const [n, v] of [['N_VER', NET.version], ['N_STAT', NET.status], ['N_CMD', NET.command], ['N_ERR', NET.error], ['N_HAND', NET.handle], ['N_AVL', NET.availLow], ['N_AVH', NET.availHigh], ['N_DATA', NET.data]]) if (at(n) !== v) bad.push(`${n} is ${at(n)}, the part's is ${v}`);
  for (const [n, v] of [['NC_WEBR', NET_COMMAND.openWeb], ['NC_WEBT', NET_COMMAND.openWebText], ['NC_CLOSE', NET_COMMAND.close], ['NC_ABORT', NET_COMMAND.abort]]) if (at(n) !== v) bad.push(`${n} is ${at(n)}, the part's is ${v}`);
  const row = (addr, bytes, src) => `  9999${addr.toString(16).toUpperCase().padStart(4, '0')} ${bytes.padEnd(12)} ${src}`;
  for (const [v, tag] of [[0x32, '$32'], [0xC1, '$C1']]) {
    const planted = lst + '\n' + row(lo + 1, `3E ${v.toString(16).toUpperCase()}`, `ld a,${tag}`) + '\n' + row(lo + 3, 'D3 27', 'out (FS_SEL),a') + '\n';
    if (scan(planted, lo, hi).bad.length === 0) bad.push(`a select of ${tag} planted was not flagged`);
  }
  const planted2 = lst + '\n' + row(lo + 1, 'ED B3', 'otir') + '\n';
  if (scan(planted2, lo, hi).bad.length === 0) bad.push('a planted otir was not flagged');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : `${r.sites} register selects in FN_NAME..FN_LINK, each after ld a,n of $D0-$D7; the N_* and NC_* constants equal NET and NET_COMMAND; plants of $32, $C1 and an OTIR flagged` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p91-regs');
