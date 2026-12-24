// P3.3 t1:p33-banks-watched (code review L1, plan review item 24; P4.4 adds bank 3, the compiler; P6.1 (bank-2 ruling) adds banks 0, 1 and 2): no instruction of banks 0-5 starts at a fetch-watched address of tools/watched-addresses.json in $2000-$3FFF (the 17 addresses),
// read from the listings out/build/banks/{4,5}/bank.lst by the scan of t1:p25-bank6-watched (copied here) (bank 6 has its own unit). Bank 4 ended at $258F after P3.3 and ends higher after P3.4 (the pixel code, across the watched
// $25C8, $25D4, $263E and, after the P3.4 fixes, $2AAD and $2AB0: operand bytes, no instruction start). P3.4 code review L5: the scan also refuses a CB/ED/DD/FD-prefixed instruction one byte below a
// watched address (bus.fetch runs for the second opcode byte too). Plants of both kinds at $25C8 must be caught (the end address is reported).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';

// the scan of t1:p25-bank6-watched (copied: a unit may not import another unit): the instruction starts of a listing, data lines (DB/DW/DS/EQU) skipped
function scan(text, watched) {
  const hits = [], starts = new Map(), pre = new Map();
  for (const raw of text.split('\n')) {
    const m = /^\s*\d+\+*\s*([0-9A-F]{4})\s+((?:[0-9A-F]{2}\s)+)\s*(\S.*)$/.exec(raw.slice(0, 200));
    if (!m) continue;
    const src = m[3].replace(/^[A-Za-z_.][\w.]*:\s*/, '');
    if (/^(DB|DW|DEFB|DEFW|DS|DEFS|DM)\b/i.test(src) || /\bEQU\b/.test(src)) continue;
    starts.set(parseInt(m[1], 16), src); pre.set(parseInt(m[1], 16), parseInt(m[2].trim().split(/\s+/)[0], 16));
  }
  for (const a of watched) {
    if (starts.has(a)) hits.push(`$${a.toString(16)} ${starts.get(a)}`);
    if ([0xCB, 0xED, 0xDD, 0xFD].includes(pre.get(a - 1))) hits.push(`$${(a - 1).toString(16)} ${starts.get(a - 1)} (prefix: the second opcode byte is fetched at $${a.toString(16)})`);
  }
  return { hits, count: starts.size };
}

export default async function run(ctx) {
  const bad = [], notes = [];
  const wl = JSON.parse(Buffer.from(ctx.file('tools/watched-addresses.json')).toString('utf8')).entries.map((e) => e.addr).filter((a) => a >= 0x2000 && a <= 0x3FFF);
  const watched = [...new Set(wl)].sort((a, b) => a - b);
  if (watched.length !== 17) bad.push(`${watched.length} watched addresses in $2000-$3FFF, expected 17`);
  for (const bank of [0, 1, 2, 3, 4, 5]) {
    const lst = Buffer.from(ctx.file(`out/build/banks/${bank}/bank.lst`)).toString('latin1');
    const r = scan(lst, watched);
    if (r.hits.length) bad.push(`bank ${bank}: an instruction starts at a watched address: ${r.hits.join(', ')}`);
    const planted = lst + '\n9999 25C8 00           nop\n';
    if (scan(planted, watched).hits.length === 0) bad.push(`bank ${bank}: the plant at $25C8 was not caught`);
    if (scan(lst + '\n9999 25C7 CB 00        rlc b\n', watched).hits.length === 0) bad.push(`bank ${bank}: the prefixed plant at $25C7 was not caught`);
    let top = 0; for (const raw of lst.split('\n')) { const m = /^\s*\d+\+*\s*([0-9A-F]{4})\s+((?:[0-9A-F]{2}\s)+)/.exec(raw.slice(0, 200)); if (m) top = Math.max(top, parseInt(m[1], 16) + m[2].trim().split(/\s+/).length); }
    notes.push(`bank ${bank}: ${r.count} instruction starts, none at the ${watched.length} watched addresses, ends at $${top.toString(16).toUpperCase()}, plants caught (instruction start, prefix one below)`);
  }
  // P6.2b stage 0 (P6.4 review M-3): bank 0 ends in the entry block $3FF6-$3FFE (HOME names it; P6.6 2.2: P6.6b: the symbol walk entry $3FD2 is the lowest of the block (the warm-start entry is $3FD8)); no watched address lies in $3FF0-$3FFF (the block and the room for later entries), and the last code byte of bank 0 is below it
  {
    const lst = Buffer.from(ctx.file('out/build/banks/0/bank.lst')).toString('latin1'), r = scan(lst, watched), hi = watched.filter((a) => a >= 0x3FD2);
    if (hi.length) bad.push(`watched address(es) in the bank-0 entry block area $3FD2-$3FFF: ${hi.map((a) => a.toString(16)).join(',')}`);
    const bin = ctx.file('out/build/banks/0/bank.bin'); let end = 0x1FD2; while (end > 0 && bin[end - 1] === 0xFF) end--;
    if (r.hits.length) bad.push('bank 0 entry block: an instruction starts at a watched address');
    // P12.5 (owner, 2026-12-22): the growth cap of S1 (2,200 B as renewed by P12.3) is replaced by a floor: bank 0 keeps at least 1,500 B free below the entry block, what step 9b needs and more.
    const freeOf = (image) => { let e = 0x1FD2; while (e > 0 && image[e - 1] === 0xFF) e--; return 0x1FD2 - e; };
    const free = freeOf(bin);
    if (free < 1500) bad.push(`bank 0 has ${free} B free below the entry block, under the 1,500 B floor (P12.5)`);
    const planted = Uint8Array.from(bin); planted[0x1FD2 - 1400] = 0;   // control: a bank with 1,399 B free is reported
    if (!(freeOf(planted) < 1500)) bad.push('control: a bank 0 with under 1,500 B free was not reported');
    notes.push(`bank 0: entry block $3FD2-$3FFE, last code byte below it at $${(0x2000 + end - 1).toString(16)}; ${free} B free (floor 1,500)`);
  }
  // P6.3 (D-N8, plan review L4): HOME chunk 1's new code (rom/ln_codebank.asm: VM_JMP3 .. the end of V2_CODE_HOME) is in slot 1 as well: no instruction of it starts at a watched address either (named range; its first and last
  // addresses come from home.sym; the listing lines outside it are not scanned)
  {
    const sym = (n) => { const m = new RegExp(`^${n}: EQU 0x([0-9A-Fa-f]+)`, 'm').exec(Buffer.from(ctx.file('out/build/home.sym')).toString('utf8')); if (!m) throw new Error(`no symbol ${n}`); return parseInt(m[1], 16); };
    const lo = sym('VM_JMP3'), hi = sym('VM_PARAM_ID') + 20;   // P6.4: the spill's HOME stubs follow V2_CODE_HOME; P12.3: rom/ln_when.asm follows them, VM_PARAM_ID is its last routine
    const text = Buffer.from(ctx.file('out/build/home.lst')).toString('latin1').split('\n').filter((raw) => { const m = /^\s*\d+\+*\s*([0-9A-F]{4})\s/.exec(raw.slice(0, 200)); if (!m) return false; const a = parseInt(m[1], 16); return a >= lo && a < hi; }).join('\n');
    const r = scan(text, watched);
    if (r.count < 50) bad.push(`HOME chunk 1: only ${r.count} instruction starts in $${lo.toString(16)}-$${hi.toString(16)}`);
    if (r.hits.length) bad.push(`HOME chunk 1: an instruction starts at a watched address: ${r.hits.join(', ')}`);
    if (scan(text + '\n9999 25C8 00           nop\n', watched).hits.length === 0) bad.push('HOME chunk 1: the plant at $25C8 was not caught');
    notes.push(`HOME chunk 1 (VM_JMP3..VM_PARAM_ID, $${lo.toString(16)}-$${hi.toString(16)}): ${r.count} instruction starts, none at a watched address`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p33-banks-watched');
