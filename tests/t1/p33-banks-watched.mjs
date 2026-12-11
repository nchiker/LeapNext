// P3.3 t1:p33-banks-watched (code review L1, plan review item 24): no instruction of bank 4 or bank 5 starts at a fetch-watched address of tools/watched-addresses.json in $2000-$3FFF (the 17 addresses),
// read from the listings out/build/banks/{4,5}/bank.lst by the scan of t1:p25-bank6-watched (copied here) (bank 6 has its own unit). Bank 4 ends at $258F after P3.3, 57 B below the watched $25C8; a plant of an
// instruction at $25C8 in each listing must be caught (the scan is what fails when a bank grows onto a watched address; the end address is reported).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';

// the scan of t1:p25-bank6-watched (copied: a unit may not import another unit): the instruction starts of a listing, data lines (DB/DW/DS/EQU) skipped
function scan(text, watched) {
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
  const bad = [], notes = [];
  const wl = JSON.parse(Buffer.from(ctx.file('tools/watched-addresses.json')).toString('utf8')).entries.map((e) => e.addr).filter((a) => a >= 0x2000 && a <= 0x3FFF);
  const watched = [...new Set(wl)].sort((a, b) => a - b);
  if (watched.length !== 17) bad.push(`${watched.length} watched addresses in $2000-$3FFF, expected 17`);
  for (const bank of [4, 5]) {
    const lst = Buffer.from(ctx.file(`out/build/banks/${bank}/bank.lst`)).toString('latin1');
    const r = scan(lst, watched);
    if (r.hits.length) bad.push(`bank ${bank}: an instruction starts at a watched address: ${r.hits.join(', ')}`);
    const planted = lst + '\n9999 25C8 00           nop\n';
    if (scan(planted, watched).hits.length === 0) bad.push(`bank ${bank}: the plant at $25C8 was not caught`);
    let top = 0; for (const raw of lst.split('\n')) { const m = /^\s*\d+\+*\s+([0-9A-F]{4})\s+((?:[0-9A-F]{2}\s)+)/.exec(raw.slice(0, 200)); if (m) top = Math.max(top, parseInt(m[1], 16) + m[2].trim().split(/\s+/).length); }
    notes.push(`bank ${bank}: ${r.count} instruction starts, none at the ${watched.length} watched addresses, ends at $${top.toString(16).toUpperCase()}, plant caught`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p33-banks-watched');
