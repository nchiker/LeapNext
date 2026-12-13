// P4.4 (docs/parts/P4.4.md 1.3 item 4, plan review M3): the phase fence. Bank 3 (compiler) and bank H (HOME chunk 1) share $2000-$3FFF, so an address cannot tell them apart:
// every opcode fetch in that window from the build's HOME or bank-3 image must be an instruction start (or the second opcode byte of a prefixed one) in THAT image's listing.
// A wrong-unit landing shows as a fetch that starts no instruction. Read-only: parses the listings of out/build once per process.
import { readFileSync, existsSync } from 'node:fs';
import { abs } from './inputs.mjs';

export const HOME_SRC = 'out/build/leapnext-0.rom', BANKS_SRC = 'out/build/leapnext-banks.bin', FENCED_BANK = 3;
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
export function resetFence() { cache.clear(); }
// img: the recorder's image { src }; off: the offset inside the image; addr: the CPU address. -> a fault text or null.
export function fenceFault(img, off, addr) {
  if (addr < 0x2000 || addr > 0x3FFF) return null;
  let set = null, unit = null;
  if (img.src === HOME_SRC && off >= 0x2000) { set = setFor('home', 'out/build/home.lst'); unit = 'bank H (HOME chunk 1)'; if (off !== addr) return null; }
  else if (img.src === BANKS_SRC && (off >>> 13) === FENCED_BANK) { set = setFor('bank3', `out/build/banks/${FENCED_BANK}/bank.lst`); unit = 'bank 3'; }
  if (!set || set.has(addr)) return null;
  return `phase fence: opcode fetch at $${addr.toString(16).toUpperCase()} from ${unit} starts no instruction of its listing`;
}
