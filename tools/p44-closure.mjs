// P4.4 (docs/parts/P4.4.md 1.2, 1.3, 5.1): the T0 checks of the compile bank (bank 3), and their CLI.
//   node tools/p44-closure.mjs     prints both checks over out/build
// compile bank: the entry table ($2010+3k) jumps to the named labels; the RST $08/$20 count of bank 3 is the allowed one; HOME reaches the table only by the slot-0 vectors and stubs.
// compile fence: the static closure of bank 3 leaves it only by slot 0, the gate (CALL FARCALL records) and the list below. The walk follows CALL/JP/JR/DJNZ/RST and fall-through;
// computed jumps, `jp (iy)` and the calculator's literal streams are not edges (the harness phase fence is the dynamic proof). Every 16-bit operand word (instruction bytes 1-2, or 2-3 after a
// prefix) and every DW word of bank 3 is checked: $2000-$3FFF must be in the bank's own image, $C000-$DFFF (the EXROM) is never named.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseListing } from './t0.mjs';

export const BANK_COMPILE = 3;
export const ENTRIES = ['LEX_NEXT_TOKEN', 'EMIT_BYTE', 'COMPILE_1ARG_STMT', 'COMPILER_INIT', 'COMPILER_INIT_SESSION', 'COMPILE_PROGRAM', 'CHUNK_REFILL', 'SYM_RESET', 'NAME_CMP_FOLD'];
export const RST_ALLOW = { 0x08: 109, 0x20: 98 };
const SLOT = (k) => 0x2010 + 3 * k;
const symMap = (text) => new Map([...String(text).matchAll(/^(\S+?):* EQU 0x([0-9A-Fa-f]+)/gm)].map((m) => [m[1], parseInt(m[2], 16)]));
const word = (l, i = 1) => l.bytes[i] | (l.bytes[i + 1] << 8);
const hex = (n) => '$' + n.toString(16).toUpperCase().padStart(4, '0');
const result = (name, bad, ok) => ({ name, status: bad.length ? 'FAIL' : 'PASS', detail: bad.length ? bad.slice(0, 3).join('; ') + (bad.length > 3 ? ` (+${bad.length - 3} more)` : '') : ok });

// The offset of the 16-bit operand in an instruction's bytes, or null if it has none.
export function operandAt(by) {
  const o = by[0];
  if (o === 0xDD || o === 0xFD) return by.length === 4 && (by[1] === 0x21 || by[1] === 0x22 || by[1] === 0x2A) ? 2 : null;   // ld ix,nn / ld (nn),ix / ld ix,(nn)
  if (o === 0xED) return by.length === 4 && (by[1] & 0xC7) === 0x43 ? 2 : null;                                          // ld (nn),rr / ld rr,(nn)
  if (by.length !== 3) return null;
  return o === 0xCD || o === 0xC3 || (o & 0xC7) === 0xC2 || (o & 0xC7) === 0xC4 || (o & 0xCF) === 0x01 || o === 0x22 || o === 0x2A || o === 0x32 || o === 0x3A ? 1 : null;
}

export function checkCompileBank(b) {
  const bank = b.banks.subarray(BANK_COMPILE * 8192, (BANK_COMPILE + 1) * 8192), bad = [];
  const sym = symMap(b.bankSyms?.[BANK_COMPILE] ?? '');
  ENTRIES.forEach((n, k) => {
    const o = SLOT(k) - 0x2000, to = bank[o + 1] | (bank[o + 2] << 8);
    if (bank[o] !== 0xC3 || to !== sym.get(n)) bad.push(`entry ${hex(SLOT(k))} is not JP ${n} (${bank[o].toString(16)} ${hex(to)})`);
  });
  const lines = parseListing(b.bankLsts?.[BANK_COMPILE] ?? ''), got = {};
  for (const l of lines) if (l.isInstr && l.mnemonic === 'RST') { const v = l.bytes[0] & 0x38; got[v] = (got[v] ?? 0) + 1; }
  for (const v of new Set([...Object.keys(got), ...Object.keys(RST_ALLOW)].map(Number))) if ((got[v] ?? 0) !== (RST_ALLOW[v] ?? 0)) bad.push(`bank 3 has ${got[v] ?? 0} RST ${hex(v)}, allowed ${RST_ALLOW[v] ?? 0}`);
  // HOME reaches the table only from the slot-0 vectors ($0008, $0020) and the COMPILE_PAUSE stub
  const home = parseListing(b.homeLst ?? ''), vec = new Map([[0x0008, SLOT(0)], [0x0020, SLOT(1)]]);
  const found = new Set();
  for (const l of home) {
    if (!l.isInstr || !/^B3_E_/.test(l.operand.split(',').pop().trim())) continue;
    found.add(l.addr);
  }
  for (const [a, t] of vec) { const l = home.find((x) => x.isInstr && x.addr === a); if (!l || l.mnemonic !== 'JP' || word(l) !== t) bad.push(`HOME ${hex(a)} is not JP ${hex(t)}`); }
  for (const a of found) if (a >= 0x2000) bad.push(`HOME ${hex(a)} names a bank-3 entry outside slot 0`);
  if (found.size !== 3) bad.push(`HOME has ${found.size} instructions naming a bank-3 entry, expected 3 (RST $08, RST $20, COMPILE_PAUSE)`);
  return result('compile bank', bad, `${ENTRIES.length} entry slots to their labels; RST $08 x ${RST_ALLOW[8]}, RST $20 x ${RST_ALLOW[0x20]}; HOME reaches the table only from slot 0`);
}

export function checkCompileFence(b) {
  const bad = [];
  const bankLines = parseListing(b.bankLsts?.[BANK_COMPILE] ?? ''), homeLines = parseListing(b.homeLst ?? '');
  const own = symMap(b.bankSyms?.[BANK_COMPILE] ?? ''), homeSym = symMap(b.homeSym ?? '');
  const ownCode = new Set(bankLines.filter((l) => l.isInstr).map((l) => l.addr));
  const guard = homeSym.get('NUM_PARSE_GUARD');
  // every operand of a bank-3 instruction or DW: a value in $2000-$3FFF must be in this bank; a FARCALL record is judged by its bank byte
  const roots = new Set();
  const here = new Set(bankLines.filter((l) => l.bytes.length && !l.constant).map((l) => l.addr));   // code and data addresses of this bank (an EQU value is not one)
  const inExrom = (a) => a >= 0xC000 && a <= 0xDFFF;
  const judge = (l, nn) => {
    if (nn >= 0x2000 && nn <= 0x3FFF && !here.has(nn)) bad.push(`bank 3 line ${l.line}: "${l.src.slice(0, 40)}" reaches ${hex(nn)}, not in this bank`);
    else if (inExrom(nn)) bad.push(`bank 3 line ${l.line}: "${l.src.slice(0, 40)}" names ${hex(nn)}, in the EXROM range`);
  };
  let words = false;   // inside a DW directive (its continuation lines have bytes and no source)
  for (let i = 0; i < bankLines.length; i++) {
    const l = bankLines[i];
    if (l.isInstr && l.mnemonic === 'CALL' && l.operand.trim() === 'FARCALL') {
      const db = bankLines.slice(i + 1).filter((x) => x.bytes.length);
      if (db[0]?.bytes[0] === 0xFF && word(db[1], 0) !== guard) bad.push(`bank 3 line ${l.line}: a gate call into HOME other than NUM_PARSE_GUARD (${hex(word(db[1], 0))})`);
      i += 2; continue;
    }
    if (l.mnemonic !== '') words = l.mnemonic === 'DW' || l.mnemonic === 'DEFW' || l.mnemonic === 'WORD';
    if (!l.isInstr) {
      if (words) for (let k = 0; k + 1 < l.bytes.length; k += 2) judge(l, word(l, k));
      continue;
    }
    const at1 = operandAt(l.bytes);
    if (at1 === null) continue;
    const o = l.bytes[0], nn = word(l, at1), transfer = o === 0xCD || o === 0xC3 || (o & 0xC7) === 0xC2 || (o & 0xC7) === 0xC4;
    judge(l, nn);
    if (transfer && nn < 0x2000) roots.add(nn);
    else if (transfer && nn >= 0xE000) bad.push(`bank 3 line ${l.line}: a transfer to RAM ${hex(nn)}`);
  }
  // HOME names that bank 3 sees (the generated include): slot 0 or fixed addresses only, except the guard
  for (const m of String(b.bank3Inc ?? '').matchAll(/^(\w+) EQU \$([0-9A-Fa-f]+)$/gm)) {
    const v = parseInt(m[2], 16);
    if (v >= 0x2000 && v <= 0x3FFF && m[1] !== 'NUM_PARSE_GUARD') bad.push(`v2_bank3.inc ${m[1]} is ${hex(v)}, in HOME chunk 1`);
  }
  // closure through slot 0
  const at = new Map(homeLines.filter((l) => l.isInstr).map((l) => [l.addr, l]));
  const stop = new Set([homeSym.get('FARCALL'), homeSym.get('GATE_ERR')]), seen = new Set(), todo = [...roots].map((a) => [a, 'bank 3']);
  while (todo.length) {
    const [a, from] = todo.pop();
    if (seen.has(a) || stop.has(a) || a >= 0xE000) continue;
    seen.add(a);
    if (a >= 0xC000) { bad.push(`slot-0 closure reaches the EXROM range at ${hex(a)} (from ${from})`); continue; }
    if (a >= 0x2000) { if (!ENTRIES.some((_, k) => SLOT(k) === a)) bad.push(`slot-0 closure reaches HOME chunk 1 at ${hex(a)} (from ${from})`); continue; }
    const l = at.get(a);
    if (!l) continue;
    const o = l.bytes[0], here = hex(a);
    if (o === 0xCD || o === 0xC3 || (o & 0xC7) === 0xC2 || (o & 0xC7) === 0xC4) todo.push([word(l), here]);
    else if (o === 0x10 || o === 0x18 || (o & 0xE7) === 0x20) todo.push([(a + 2 + (l.bytes[1] << 24 >> 24)) & 0xFFFF, here]);
    else if ((o & 0xC7) === 0xC7) todo.push([o & 0x38, here]);
    if (!(o === 0xC9 || o === 0xC3 || o === 0x18 || o === 0xE9 || (o === 0xED && (l.bytes[1] === 0x4D || l.bytes[1] === 0x45)) || ((o === 0xDD || o === 0xFD) && l.bytes[1] === 0xE9))) todo.push([a + l.bytes.length, here]);
  }
  // step 3: bank H's code (the float core, format, float fn and array service moved there) enters bank 3 through the gate at one place only, the array service's name compare
  let gated = 0;
  for (let i = 0; i < homeLines.length; i++) {
    const l = homeLines[i];
    if (!(l.isInstr && l.mnemonic === 'CALL' && l.operand.trim() === 'FARCALL')) continue;
    const db = homeLines.slice(i + 1).filter((x) => x.bytes.length);
    if (db[0]?.bytes[0] !== BANK_COMPILE) continue;
    gated++;
    if (word(db[1], 0) !== SLOT(ENTRIES.indexOf('NAME_CMP_FOLD'))) bad.push(`HOME line ${l.line}: a gate call into the compile bank other than NAME_CMP_FOLD (${hex(word(db[1], 0))})`);
  }
  return result('compile fence', bad, `bank 3 closure leaves it only by slot 0 (${seen.size} instructions walked) and the gate; ${gated} HOME gate site(s) into it (NAME_CMP_FOLD)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {   // the build's files read directly: importing build.mjs would build
  const rd = (p) => readFileSync(new URL(`../out/build/${p}`, import.meta.url), 'utf8');
  const banks = readFileSync(new URL('../out/build/leapnext-banks.bin', import.meta.url)), idx = [...Array(banks.length / 8192).keys()];
  const b = { banks, homeLst: rd('home.lst'), homeSym: rd('home.sym'), bank3Inc: rd('v2_bank3.inc'), bankLsts: idx.map((i) => rd(`banks/${i}/bank.lst`)), bankSyms: idx.map((i) => rd(`banks/${i}/bank.sym`)) };
  let fail = 0;
  for (const r of [checkCompileBank(b), checkCompileFence(b)]) { console.log(`${r.status} ${r.name}: ${r.detail}`); if (r.status === 'FAIL') fail++; }
  process.exit(fail ? 1 : 0);
}
