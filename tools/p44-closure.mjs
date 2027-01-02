// P4.4 (docs/parts/P4.4.md 1.2, 1.3, 5.1): the T0 checks of the compile bank (bank 3), and their CLI.
//   node tools/p44-closure.mjs     prints the P4.4 checks over out/build (compile bank, compile fence, editor fence, no EXROM)
// compile bank: the entry table ($2010+3k) jumps to the named labels; the RST $08/$20 count of bank 3 is the allowed one; HOME reaches the table only by the slot-0 vectors and stubs.
// compile fence: the static closure of bank 3 leaves it only by slot 0, the gate (CALL FARCALL records) and the list below. The walk follows CALL/JP/JR/DJNZ/RST and fall-through;
// computed jumps, `jp (iy)` and the calculator's literal streams are not edges (the harness phase fence is the dynamic proof). Every 16-bit operand word (instruction bytes 1-2, or 2-3 after a
// prefix) and every DW word of bank 3 is checked: $2000-$3FFF must be in the bank's own image, $C000-$DFFF (the EXROM) is never named.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseListing } from './t0.mjs';

export const BANK_COMPILE = 3;
export const ENTRIES = ['LEX_NEXT_TOKEN', 'EMIT_BYTE', 'COMPILE_1ARG_STMT', 'COMPILER_INIT', 'COMPILER_INIT_SESSION_X', 'COMPILE_PROGRAM_X', 'CHUNK_REFILL', 'SYM_RESET_RELEASE', 'NAME_CMP_FOLD', 'B3_ERRLINE'];   // P6.2: three entries go through the exit stub / the release (the stub names)
export const RST_ALLOW = { 0x08: 122, 0x20: 149 };   // P12.7: +3 RST $08 (COMPILE_WINDOW consumes WINDOW, the SCROLL/PAN word, the comma after n), +2 RST $20 (its opcode and sub-code); P12.8b: +1 RST $08 (COMPILE_MOVE consumes MOVE), +1 RST $20 (its [125][$80]); night fix H: +1 RST $08 (COPY's comma before the picture number); P12.4: +1 RST $08 (COMPILE_PLAY consumes PLAY or a comma), +2 RST $20 (its opcode and string count); P12.5b S4: +2 RST $08 (a string FN's FN consumed in a string factor; the '=' of a string DEF FN body), +1 RST $20 (its [125][1]); P12.5b S2: +1 RST $08 (ARG_ARRAY consumes the array argument's name); P12.5b S1: +3 RST $20 (EMIT_STR_OP, the UNBIND sub-code, the COPY sub-code); P12.5b size pick 3: -4 RST $20 (CODE_CLOSE's far jump is written directly, in bank 2); P12.5 locals: +1 RST $08 (the ';'), +2 RST $20 (a local's PUSH_I8 0); P12.5: several parameters: +3 RST $08 (net: PARSE_HEAD and CALL_COMMON consume by hand), -2 RST $20 (net; EMIT_FLOAT_COPY's 3 included, the shared call and head code removes others); P12.5: +3 RST $20 (EMIT_FLOAT_COPY: PUSH_I8 0, ADD); P12.3: +5 RST $08 (COMPILE_WHEN: WHEN, ERROR, the ',', ELSE, END WHEN's WHEN) +5 RST $20 (c = 0: PUSH_I8 0 (2); STORE_VAR's two (EMIT_STORE_ID); the JMP to the end); P12.1 fix pass: +1 RST $08 (SELECT's REM skip); OD21-e: +2 RST $08 (INPUT a(i): the array name and its ')' ); OD21-c: +1 RST $08 (COMPILE_POW_TAIL consumes the '^') +2 RST $20 (its OP_CALL_FN and fn_index 49); P12.2: +6 RST $08 (SELECT's keyword, ON, '=' , ELSE, SELECT; the arm's END SELECT) +6 RST $20 (the selector's store, the item loads, the compares, JMPZ; SEL_REF's); P12.1: +3 RST $08 (REPEAT's keyword, END REPEAT's, the loop name's consume, less one in EXIT) +6 RST $20 (REPEAT's JMP top 4, the named EXIT's two FOR_POPs); P10.1: +1 each (COMPILE_SOUND is its own routine: the keyword, the opcode); P8.1: +2 RST $08 (COMPILE_FILES, COMPILE_DELETE: the keyword) +5 RST $20 (FILES: the empty literal 17, 0 and its opcode; DELETE's opcode; COPY's file form opcode); P7.2: +2 RST $08 (COMPILE_SPRITE: the keyword, f's comma) +1 RST $20 (its opcode); P7.1: +1 each (COMPILE_FLIP); P6.2b stage A: +1 RST $08 (the wide string read's token step) and +11 RST $20 (EMIT_WIDE 3, the wide DIM, DIM$ and FOR/NEXT tails, EMIT_WARR 4); P6.3 (106 / 99): block-IF recursion lost one RST $08 (the ELSE and ENDIF patch tails merged); +6 RST $20 (PLACEHOLDER_24 3 not 2, the far jump 4, NEXT's bank byte); P6.2b stage B: +1 RST $20 (the second FOR_POP of a wide NEXT); P6.5 e: -2 RST $08 (the statement list's colon, REM and label paths share one) and -21 more (EXPECT's consume is a jump to LEX_NEXT_TOKEN: 82)
// P4.4-2: the shell is HOME code, so HOME also gate-calls the shell's entries; the three slot-0 vector entries stay vector-only.
export const HOME_GATE_ENTRIES = ['COMPILER_INIT', 'COMPILER_INIT_SESSION_X', 'COMPILE_PROGRAM_X', 'CHUNK_REFILL', 'SYM_RESET_RELEASE', 'NAME_CMP_FOLD', 'B3_ERRLINE'];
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

// A far-call site of HOME (P4.4-2: `rst $30`, or `CALL FARCALL`), followed by its DB and DW lines.
export const isFarSite = (l) => l.isInstr && ((l.mnemonic === 'RST' && l.bytes[0] === 0xF7) || (l.mnemonic === 'CALL' && l.operand.trim() === 'FARCALL'));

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

// P4.4-2 step 4: the EXROM is retired. No listing's instruction names an address in $C000-$DFFF (plain RAM now), no paging name is left, and no write of $F4 can select a chunk.
const GONE = /^(V2_EXROM_\S*|BANK_PAGE_EXROM\S*|BANK_EXROM_DEPTH)$/;
// P4.4b: $C000-$DFFF is now the top of the run tables ($DC00) and the paged operand stack ($DC00-$DFFF). The only instructions that may name an address there are
// these, in HOME, by their exact text and value, and at most this many times each; a literal, another name, another listing or one more site still fails.
// P12.3: the second ld hl,VM_STACK_TOP is WHEN_TRAP's (rom/ln_when.asm): a caught error empties the operand stack.
export const RUN_REGION_SITES = [['ld hl,VM_STACK_TOP', 0xDFFF, 2], ['ld hl,RUN_TOP', 0xDC00, 3], ['ld de,RUN_TOP', 0xDC00, 1], ['ld hl,RUN_TOP', 0xDC00, 2, 'bank 0']];   // 4th field: the listing (default HOME). P6.2b stage B (size review L1): bank 0's carve and session move name the top of the run region twice (banks/ln_wide.inc)
export function checkNoExrom(b) {
  const bad = [], used = new Map();
  const lists = [['HOME', b.homeLst], ['EXROM', b.exromLst], ...(b.bankLsts ?? []).map((t, i) => [`bank ${i}`, t])];
  for (const [name, text] of lists) {
    let prev = null;
    for (const l of parseListing(text ?? '')) {
      if (!l.isInstr) continue;
      const at1 = operandAt(l.bytes), where = `${name} line ${l.line}: "${l.src.slice(0, 40)}"`;
      if (at1 !== null) {
        const nn = word(l, at1);
        if (nn >= 0xC000 && nn <= 0xDFFF) {
          const text1 = l.src.replace(/;.*$/, '').trim().replace(/\s+/g, ' '), site = RUN_REGION_SITES.find(([t, v, , w]) => t === text1 && v === nn && (w ?? 'HOME') === name);
          if (site) used.set(site, (used.get(site) ?? 0) + 1);
          if (!site || used.get(site) > site[2]) bad.push(`${where} names ${hex(nn)}, in the old EXROM range`);
        }
      }
      const [o, n] = l.bytes;
      if (o === 0xD3 && n === 0xF4) {
        const ok = prev && (prev.bytes[0] === 0xAF || (prev.bytes[0] === 0x3E && !(prev.bytes[1] & 0x40)));
        if (!ok) bad.push(`${where} writes $F4 without loading A with bit 6 clear just before`);
      }
      if ((o === 0x0E && n === 0xF4) || (o === 0x01 && n === 0xF4)) bad.push(`${where} loads port $F4 into C`);
      prev = l;
    }
  }
  for (const [name, text] of [['home.sym', b.homeSym], ['exrom.sym', b.exromSym], ...(b.bankSyms ?? []).map((t, i) => [`bank ${i}`, t])]) {
    for (const n of symMap(text ?? '').keys()) if (GONE.test(n)) bad.push(`${name} still defines ${n}`);
  }
  return result('no EXROM', bad, `${lists.length} listings: no instruction names $C000-$DFFF but the ${[...used.values()].reduce((a, n) => a + n, 0)} run-region site(s), no paging name, no $F4 write that selects chunk 6`);
}

// P4.4-2: the editor runs in bank 4 (HOME chunk 1 is hidden while it does). Nothing in bank 4 names $2000-$3FFF outside the bank (instruction operands and DW words; the far-call records are judged by their bank byte), its gate calls into HOME are the key wait, the shell's two hooks and (P4.7b) the three shell routines paging uses, and the slot-0 code it calls reaches no chunk 1.
export const BANK_EDITOR = 4;
// P6.1 (bank-2 ruling): the line store's far entries (bank 2, include/ln_srcapi.inc): bank 4 names them only inside a CALL FARCALL / DB 2 / DW record.
export const SRC_BANK = 2, SRC_ENTRIES = [0x2016, 0x2019, 0x201C, 0x201F, 0x2022, 0x2025];
export const EDITOR_HOME_TARGETS = ['IO_READ_KEY', 'V2_STATUS_NUM', 'V2_NAV', 'V2_NAV_COMMIT'];
export function checkEditorFence(b) {
  const bad = [];
  const bankLines = parseListing(b.bankLsts?.[BANK_EDITOR] ?? ''), homeLines = parseListing(b.homeLst ?? ''), homeSym = symMap(b.homeSym ?? '');
  const here = new Set(bankLines.filter((l) => l.bytes.length && !l.constant).map((l) => l.addr));
  const allowed = new Set(EDITOR_HOME_TARGETS.map((n) => homeSym.get(n))), roots = new Set();
  let gates = 0, srcCalls = 0, words = false;   // words: inside a DW directive (as in the compile fence)
  for (let i = 0; i < bankLines.length; i++) {
    const l = bankLines[i];
    if (l.mnemonic !== '') words = l.mnemonic === 'DW' || l.mnemonic === 'DEFW' || l.mnemonic === 'WORD';
    if (!l.isInstr) {
      if (words) for (let k = 0; k + 1 < l.bytes.length; k += 2) {
        const v = word(l, k);
        if (SRC_ENTRIES.includes(v) && !(l.line > 0 && bankLines[i - 1]?.bytes?.length === 1 && bankLines[i - 1].bytes[0] === SRC_BANK)) bad.push(`bank 4 line ${l.line}: a DW word ${hex(v)} names a line-store entry outside a CALL FARCALL record`);
        if (v >= 0x2000 && v <= 0x3FFF && !here.has(v)) bad.push(`bank 4 line ${l.line}: a DW word ${hex(v)}, in HOME chunk 1 and not in this bank`);
        else if (v >= 0xC000 && v <= 0xDFFF) bad.push(`bank 4 line ${l.line}: a DW word ${hex(v)}, in the old EXROM range`);
      }
      continue;
    }
    if (l.mnemonic === 'RST' && (l.bytes[0] & 0x38) === 0x28) bad.push(`bank 4 line ${l.line}: RST $28 (the calculator is HOME chunk 1, hidden while bank 4 runs)`);   // P4.4-2 code review L2
    if (l.mnemonic === 'CALL' && l.operand.trim() === 'FARCALL') {
      const db = bankLines.slice(i + 1).filter((x) => x.bytes.length);
      if (db[0]?.bytes[0] === 0xFF) { gates++; if (!allowed.has(word(db[1], 0))) bad.push(`bank 4 line ${l.line}: a gate call into HOME at ${hex(word(db[1], 0))}, not one of ${EDITOR_HOME_TARGETS.join(', ')}`); }
      else if (db[0]?.bytes[0] === SRC_BANK) { srcCalls++; if (!SRC_ENTRIES.includes(word(db[1], 0)) && ![0x2010, 0x2013].includes(word(db[1], 0))) bad.push(`bank 4 line ${l.line}: a gate call into bank ${SRC_BANK} at ${hex(word(db[1], 0))}, not a line-store entry or the names lookup ($2010, $2013)`); }   // P6.1 (bank-2 ruling)
      i += 2; continue;
    }
    const at1 = operandAt(l.bytes);
    if (at1 === null) continue;
    const o = l.bytes[0], nn = word(l, at1);
    if (SRC_ENTRIES.includes(nn)) bad.push(`bank 4 line ${l.line}: "${l.src.slice(0, 40)}" names the line-store entry ${hex(nn)} outside a CALL FARCALL record (bank-2 ruling)`);
    if (nn >= 0x2000 && nn <= 0x3FFF && !here.has(nn)) bad.push(`bank 4 line ${l.line}: "${l.src.slice(0, 40)}" reaches ${hex(nn)}, not in this bank`);
    if ((o === 0xCD || o === 0xC3 || (o & 0xC7) === 0xC2 || (o & 0xC7) === 0xC4) && nn < 0x2000) roots.add(nn);
  }
  const n = slot0Closure(homeLines, homeSym, roots, 'bank 4', () => false, bad);
  return result('editor fence', bad, `bank 4 leaves itself only by slot 0 (${n} instructions walked) and the gate (${gates} gate calls into bank H: the key wait, the shell's hooks and paging; ${srcCalls} into the line store, bank ${SRC_BANK})`);
}

// P6.1 (bank-2 ruling): bank 2 (the names bank) now holds the line store, routine code. The editor fence's method on bank 2, with no HOME gate targets: it leaves itself only by slot 0 and by CALL FARCALL / DB 0 to
// the manager's two source entries; no operand or DW word reaches another bank's address; its slot-0 closure reaches no HOME chunk 1 and no EXROM range.
export const NAMES_BANK = 2, NAMES_MGR_TARGETS = ['MGR_E_CLAIM_SRC', 'MGR_E_RELEASE_ONE', 'MGR_E_CLAIM_CODE', 'MGR_E_RELEASE_CODE', 'MGR_E_RELEASE', 'MGR_E_SRC_TAKE', 'MGR_E_TAKE', 'MGR_E_CSW_FIRST', 'MGR_E_CSW_NEXT', 'ARR_E_DIM', 'ARR_E_STAGE', 'ARR_E_COMMIT', 'STR_E_GROW', 'MGR_E_CLAIM_CSP'];   // P12.5b pick 3: the code banks' claim; pick 4: their release and the compile banks'; P6.6 2.2: warm start takes a recovered source block
// P6.6b: the session file's per-variable code (banks/ln_sess.inc) reads and writes its file and uses bank 6's .ARR code: bank 6, these entries only
export const NAMES_STORE_TARGETS = { FS_E_WRITE: 0x201C, FS_E_SF: 0x2037 };
export function checkNamesBankFence(b) {
  const bad = [], MGR = { MGR_E_CLAIM_SRC: 0x20C4, MGR_E_RELEASE_ONE: 0x20C7, MGR_E_CLAIM_CODE: 0x20CA, MGR_E_RELEASE_CODE: 0x20CD, MGR_E_RELEASE: 0x208B, MGR_E_SRC_TAKE: 0x3FD8, MGR_E_TAKE: 0x2082, MGR_E_CSW_FIRST: 0x3FD2, MGR_E_CSW_NEXT: 0x3FD5, ARR_E_DIM: 0x2094, ARR_E_STAGE: 0x20AF, ARR_E_COMMIT: 0x20B2, STR_E_GROW: 0x20BE, MGR_E_CLAIM_CSP: 0x2088 };   // P6.6b: the session file's load
  const GATE = { 0: Object.values(MGR), 6: Object.values(NAMES_STORE_TARGETS) };
  const bankLines = parseListing(b.bankLsts?.[NAMES_BANK] ?? ''), homeLines = parseListing(b.homeLst ?? ''), homeSym = symMap(b.homeSym ?? '');
  const here = new Set(bankLines.filter((l) => l.bytes.length && !l.constant).map((l) => l.addr)), roots = new Set();
  let calls = 0, words = false;
  for (let i = 0; i < bankLines.length; i++) {
    const l = bankLines[i];
    if (l.mnemonic !== '') words = l.mnemonic === 'DW' || l.mnemonic === 'DEFW' || l.mnemonic === 'WORD';
    if (!l.isInstr) {
      if (words) for (let k = 0; k + 1 < l.bytes.length; k += 2) {
        const v = word(l, k);
        if (v >= 0x2000 && v <= 0x3FFF && !here.has(v)) bad.push(`bank 2 line ${l.line}: a DW word ${hex(v)}, in another bank and not in this one`);
        else if (v >= 0xC000 && v <= 0xDFFF) bad.push(`bank 2 line ${l.line}: a DW word ${hex(v)}, in the old EXROM range`);
      }
      continue;
    }
    if (l.mnemonic === 'RST' && (l.bytes[0] & 0x38) === 0x28) bad.push(`bank 2 line ${l.line}: RST $28`);
    if (l.mnemonic === 'CALL' && l.operand.trim() === 'FARCALL') {
      const db = bankLines.slice(i + 1).filter((x) => x.bytes.length);
      calls++;
      if (!GATE[db[0]?.bytes[0]]?.includes(word(db[1], 0))) bad.push(`bank 2 line ${l.line}: a gate call into bank ${db[0]?.bytes[0]} at ${hex(word(db[1], 0))}, not one of ${NAMES_MGR_TARGETS.join(', ')} (bank 0) or ${Object.keys(NAMES_STORE_TARGETS).join(', ')} (bank 6)`);
      i += 2; continue;
    }
    const at1 = operandAt(l.bytes);
    if (at1 === null) continue;
    const o = l.bytes[0], nn = word(l, at1);
    if (nn >= 0x2000 && nn <= 0x3FFF && !here.has(nn)) bad.push(`bank 2 line ${l.line}: "${l.src.slice(0, 40)}" reaches ${hex(nn)}, not in this bank`);
    if ((o === 0xCD || o === 0xC3 || (o & 0xC7) === 0xC2 || (o & 0xC7) === 0xC4) && nn < 0x2000) roots.add(nn);
  }
  const n = slot0Closure(homeLines, homeSym, roots, 'bank 2', () => false, bad);
  return result('names bank fence', bad, `bank 2 leaves itself only by slot 0 (${n} instructions walked) and ${calls} gate calls to the manager (bank 0) and the file code (bank 6); its slot-0 closure reaches no HOME chunk 1`);
}

// The closure of `roots` through slot 0: it must reach neither HOME chunk 1 (except where `entry` says) nor the old EXROM range. -> the number of addresses walked.
function slot0Closure(homeLines, homeSym, roots, who, entry, bad) {
  const at = new Map(homeLines.filter((l) => l.isInstr).map((l) => [l.addr, l]));
  const stop = new Set([homeSym.get('FARCALL'), homeSym.get('GATE_ERR')]), seen = new Set(), todo = [...roots].map((a) => [a, who]);
  while (todo.length) {
    const [a, from] = todo.pop();
    if (seen.has(a) || stop.has(a) || a >= 0xE000) continue;
    seen.add(a);
    if (a >= 0xC000) { bad.push(`slot-0 closure reaches the EXROM range at ${hex(a)} (from ${from})`); continue; }
    if (a >= 0x2000) { if (!entry(a)) bad.push(`slot-0 closure reaches HOME chunk 1 at ${hex(a)} (from ${from})`); continue; }
    const l = at.get(a);
    if (!l) continue;
    const o = l.bytes[0], here = hex(a);
    if (isFarSite(l)) { todo.push([a + l.bytes.length + 3, here]); continue; }   // the gate is not walked; the code goes on past the record
    if (o === 0xCD || o === 0xC3 || (o & 0xC7) === 0xC2 || (o & 0xC7) === 0xC4) todo.push([word(l), here]);
    else if (o === 0x10 || o === 0x18 || (o & 0xE7) === 0x20) todo.push([(a + 2 + (l.bytes[1] << 24 >> 24)) & 0xFFFF, here]);
    else if ((o & 0xC7) === 0xC7) todo.push([o & 0x38, here]);
    if (!(o === 0xC9 || o === 0xC3 || o === 0x18 || o === 0xE9 || (o === 0xED && (l.bytes[1] === 0x4D || l.bytes[1] === 0x45)) || ((o === 0xDD || o === 0xFD) && l.bytes[1] === 0xE9))) todo.push([a + l.bytes.length, here]);
  }
  return seen.size;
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
    if (nn === 0x2002 && /\bSEL_NAME\b/.test(l.src)) return;   // P12.5b pick 6: SEL_NAME is the bank header's format byte (ASSERTed 1 in banks 2 and 3), by name only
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
  const walked = slot0Closure(homeLines, homeSym, roots, 'bank 3', (x) => ENTRIES.some((_, k) => SLOT(k) === x), bad);
  // bank H's code (float core, array service, and from P4.4-2 the shell) enters bank 3 through the gate only at the listed entries
  let gated = 0;
  for (let i = 0; i < homeLines.length; i++) {
    const l = homeLines[i];
    if (!isFarSite(l)) continue;
    const db = homeLines.slice(i + 1).filter((x) => x.bytes.length);
    if (db[0]?.bytes[0] !== BANK_COMPILE) continue;
    gated++;
    if (!HOME_GATE_ENTRIES.some((n) => word(db[1], 0) === SLOT(ENTRIES.indexOf(n)))) bad.push(`HOME line ${l.line}: a gate call into the compile bank at an entry HOME may not use (${hex(word(db[1], 0))})`);
  }
  return result('compile fence', bad, `bank 3 closure leaves it only by slot 0 (${walked} instructions walked) and the gate; ${gated} HOME gate site(s) into it (the shell's entries and NAME_CMP_FOLD)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {   // the build's files read directly: importing build.mjs would build
  const rd = (p) => readFileSync(new URL(`../out/build/${p}`, import.meta.url), 'utf8');
  const banks = readFileSync(new URL('../out/build/leapnext-banks.bin', import.meta.url)), idx = [...Array(banks.length / 8192).keys()];
  const b = { banks, homeLst: rd('home.lst'), homeSym: rd('home.sym'), exromLst: rd('exrom.lst'), exromSym: rd('exrom.sym'), bank3Inc: rd('v2_bank3.inc'), bankLsts: idx.map((i) => rd(`banks/${i}/bank.lst`)), bankSyms: idx.map((i) => rd(`banks/${i}/bank.sym`)) };
  let fail = 0;
  for (const r of [checkCompileBank(b), checkCompileFence(b), checkEditorFence(b), checkNoExrom(b)]) { console.log(`${r.status} ${r.name}: ${r.detail}`); if (r.status === 'FAIL') fail++; }
  process.exit(fail ? 1 : 0);
}
