// P2.5 T1 t1:p25-bank6-watched: no instruction of bank 6 starts at a fetch-watched address of tools/watched-addresses.json in $2000-$3FFF (the 17 addresses; $2000 is the header, data). Read from the listing
// out/build/banks/6/bank.lst. Two plants must fail the scan: an instruction listed at $25C8 (a watched address), and at $2AAD. A DB/DW/DS line is data and is not an instruction. Also: the entry table's
// 13 JPs at $2010 + 3k (P8.1: the 13th is FS_WORD at $2034), and the bank ends below $2AAD or has no instruction at it.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';

export function scan(text, watched) {
  const hits = [], starts = new Map();
  for (const raw of text.split('\n')) {
    const m = /^\s*\d+\+*\s+([0-9A-F]{4})\s+((?:[0-9A-F]{2}\s)+)\s*(\S.*)$/.exec(raw.slice(0, 200));
    if (!m) continue;
    const src = m[3].replace(/^[A-Za-z_.][\w.]*:\s*/, '');
    if (/^(DB|DW|DEFB|DEFW|DS|DEFS|DM)\b/i.test(src) || /\bEQU\b/.test(src)) continue;
    starts.set(parseInt(m[1], 16), src);
  }
  for (const a of watched) if (starts.has(a)) hits.push(`$${a.toString(16)} ${starts.get(a)}`);
  return { hits, count: starts.size };
}

export default async function run(ctx) {
  const lst = Buffer.from(ctx.file('out/build/banks/6/bank.lst')).toString('latin1');
  const wl = JSON.parse(Buffer.from(ctx.file('tools/watched-addresses.json')).toString('utf8')).entries.map((e) => e.addr).filter((a) => a >= 0x2000 && a <= 0x3FFF);
  const watched = [...new Set(wl)].sort((a, b) => a - b), bad = [];
  if (watched.length !== 17) bad.push(`${watched.length} watched addresses in $2000-$3FFF, expected 17`);
  const r = scan(lst, watched);
  if (r.hits.length) bad.push(`an instruction starts at a watched address: ${r.hits.join(', ')}`);
  for (const [a, tag] of [[0x25C8, 'plant $25C8'], [0x2AAD, 'plant $2AAD']]) {
    const planted = lst + `\n9999 ${a.toString(16).toUpperCase().padStart(4, '0')} 00           nop\n`.replace(/^9999/, '9999');
    if (scan(planted, watched).hits.length === 0) bad.push(`${tag} was not caught`);
  }
  const tab = []; for (let k = 0; k < 13; k++) { const m = new RegExp(`^\\s*\\d+\\+*\\s+${(0x2010 + 3 * k).toString(16).toUpperCase()}\\s+C3`, 'm').exec(lst); tab.push(!!m); }
  if (!tab.every(Boolean)) bad.push(`the entry table is not 13 JPs at $2010 + 3k (${tab.map((x) => (x ? 1 : 0)).join('')})`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `${r.count} instruction starts in bank 6: none at the ${watched.length} watched addresses; 2 plants caught; 13 JPs in the entry table` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p25-bank6-watched');
