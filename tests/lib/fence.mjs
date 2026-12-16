// P4.4 (docs/parts/P4.4.md 1.3 item 4, plan review M3): the phase fence. Bank 3 (compiler) and bank H (HOME chunk 1) share $2000-$3FFF, so an address cannot tell them apart:
// every opcode fetch in that window from the build's HOME or bank-3 image must be an instruction start (or the second opcode byte of a prefixed one) in THAT image's listing.
// A wrong-unit landing shows as a fetch that starts no instruction. Read-only: parses the listings of out/build once per process.
import { readFileSync, existsSync } from 'node:fs';
import { abs } from './inputs.mjs';

export const HOME_SRC = 'out/build/leapnext-0.rom', BANKS_SRC = 'out/build/leapnext-banks.bin', FENCED_BANK = 3, FENCED_BANKS = [2, 3, 4];   // P4.4-2: the editor is bank 4; P6.1 (bank-2 ruling): bank 2 holds the line store (routine code)
const DATA = /^(DB|DW|DD|DEFB|DEFW|DEFD|DS|DEFS|DM|DEFM|DZ|DC|BLOCK|ALIGN|INCBIN|BYTE|WORD|HEX|EQU)\b/i;
const cache = new Map();

export function starts(text) {
  const out = new Set();
  for (const raw of text.split('\n')) {
    const m = /^\s*\d+\+*\s*([0-9A-F]{4})\s+((?:[0-9A-F]{2}\s)+)\s*(?:>\s*)?(\S.*)$/.exec(raw.slice(0, 200));
    if (!m) continue;
    const src = m[3].replace(/^[A-Za-z_.@][\w.]*:?\s+(?=\S)/, (s) => (/^(ld|call|jp|jr|ret|rst|push|pop|inc|dec|add|sub|and|or|xor|cp|ex|out|in|di|ei|im|nop|halt|djnz|bit|res|set|sla|sra|srl|rl|rr|rlc|rrc|neg|cpl|scf|ccf|adc|sbc|reti|retn|ldir|lddr|cpir|rla|rra|rlca|rrca|daa|exx|outi|otir|outd|otdr|ini|inir|ind|indr|ldi|ldd|cpi|cpd|cpdr|rrd|rld)\s/i.test(s) ? s : '')).replace(/;.*$/, '').trim();
    if (!src || DATA.test(src)) continue;
    const a = parseInt(m[1], 16), first = parseInt(m[2], 16);
    out.add(a);
    if (first === 0xCB || first === 0xED || first === 0xDD || first === 0xFD) out.add(a + 1);
  }
  return out;
}
function setFor(key, path) {
  if (!cache.has(key)) cache.set(key, existsSync(abs(path)) ? starts(readFileSync(abs(path), 'latin1')) : null);
  return cache.get(key);
}
export function resetFence() { cache.clear(); homeSet = undefined; bankSets.clear(); }
// Which unit of the fence an image holds. The recorder asks this once per mapped chunk, not once per fetch: comparing the source path strings on every
// fetch made a fetch-heavy run take about twice as long.
export const fenceUnit = (img) => (img.src === HOME_SRC ? 'home' : img.src === BANKS_SRC ? 'bank3' : null);
let homeSet;   // undefined until the first fetch that needs the listing
const bankSets = new Map();
// unit: fenceUnit(img), not null; off: the offset inside the image; addr: the CPU address, inside $2000-$3FFF. -> a fault text or null.
export function fenceUnitFault(unit, off, addr) {
  let set;
  if (unit === 'home') {
    if (off !== addr) return null;   // so off >= $2000: HOME chunk 1
    set = homeSet === undefined ? (homeSet = setFor('home', 'out/build/home.lst')) : homeSet;
  } else {
    const bank = off >>> 13;
    if (!FENCED_BANKS.includes(bank)) return null;
    if (!bankSets.has(bank)) bankSets.set(bank, setFor(`bank${bank}`, `out/build/banks/${bank}/bank.lst`));
    set = bankSets.get(bank);
  }
  if (!set || set.has(addr)) return null;
  return `phase fence: opcode fetch at $${addr.toString(16).toUpperCase()} from ${unit === 'home' ? 'bank H (HOME chunk 1)' : `bank ${off >>> 13}`} starts no instruction of its listing`;
}
// img: the recorder's image { src }; off: the offset inside the image; addr: the CPU address. -> a fault text or null.
export function fenceFault(img, off, addr) {
  if (addr < 0x2000 || addr > 0x3FFF) return null;
  const unit = fenceUnit(img);
  return unit === null ? null : fenceUnitFault(unit, off, addr);
}
