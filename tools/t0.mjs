// P0.5: T0, the build checks (PLAN 1.8 R9). Pure functions over a loaded build; tools/build.mjs calls them.
// Each check returns { name, status: 'PASS' | 'FAIL' | 'INFO', detail }. INFO = the check is not active yet (ACTIVE_FROM) and its finding is reported only.
import { crc32 } from 'node:zlib';

export const HOME_SIZE = 16384, EX_SIZE = 8192, BANK_SIZE = 8192, MAX_BANKS = 8;
// A check becomes a gate in the part named here. `force` (selftest) turns one on early.
export const ACTIVE_FROM = { no0055: 'P2.1', watched: 'P1.1', shim: 'P1.1', wiring: 'P1.1', crossbank: 'P2.2', removed: 'P2.1' };
export const ACTIVE = { no0055: true, watched: true, shim: true, wiring: true, crossbank: false, removed: true };   // P1.1: the shim checks are gates; P2.1: no0055 (nothing is at $0055) and removed
const HEX = (n, w = 4) => '$' + n.toString(16).toUpperCase().padStart(w, '0');

// ---- the sjasmplus listing (layout of sjasmplus 1.23.1, the pinned version; tools/build.mjs refuses any other) ----
// A listing line is: line number, nesting marks (`+` per include level), the address, 13 columns of bytes (up to 4), a macro mark (`>` in a
// macro expansion, `~` in its definition), then the source text from 18 columns after the address, with the source's own indentation:
//     19    0054 AA           hex xor d        <- source column 0 is `h`: a label `hex`, then `xor d`
//   10002+0055 3E 01          ld a,1           <- 5-digit line numbers and include marks move nothing: the address is found by pattern
// A word at source column 0 is always a label (sjasmplus 1.23.1 treats `nop` there as a label, not an instruction), so a label exists
// exactly when column 0 is not blank; it ends at the first space or colon. The mnemonic is the next token. A line with bytes whose mnemonic
// is not a data directive is an instruction. A line with bytes and no source is a continuation of a data directive. Lines without bytes
// (comments, labels, EQU, ORG) are neither.
const LINE = /^( *\d+\+* *)([0-9A-F]{4})(?= |$)/;
const LOOKS_LIKE_CODE = /\s[0-9A-F]{4} [0-9A-F]{2}(?: [0-9A-F]{2}){0,3}\s{2,}\S/;   // an address and bytes that LINE did not accept: a layout we do not know
const DATA = new Set(['DB', 'DEFB', 'DW', 'DEFW', 'DS', 'DEFS', 'DD', 'DEFD', 'DM', 'DEFM', 'DZ', 'DC', 'BLOCK', 'ALIGN', 'INCBIN', 'INCHOB', 'INCTRD', 'DG', 'DEFG', 'DH', 'DEFH',
  'ABYTE', 'ABYTEC', 'ABYTEZ', 'BYTE', 'WORD', 'DWORD', 'D24', 'DEFD24', 'HEX', 'FPOS', 'SAVEBIN', 'DEFINE', 'EQU', 'DEFL', '=']);
const CONSTANT = new Set(['EQU', 'DEFL', '=']);   // a label on such a line is a value, not a place in the code
export function parseListing(text) {
  const out = [];
  out.unparsed = [];
  for (const raw of text.split('\n')) {
    if (raw === '' || raw[0] === '#') continue;
    const m = LINE.exec(raw);
    if (!m) { if (LOOKS_LIKE_CODE.test(raw.slice(0, 40))) out.unparsed.push(raw.slice(0, 70)); continue; }
    const ai = m[1].length, addr = parseInt(m[2], 16);
    const field = raw.slice(ai + 5, ai + 17), src = raw.slice(ai + 18);
    // A `~` where the bytes would be marks a macro DEFINITION line or a line in a skipped IF body: nothing is assembled there, so it holds no
    // label, no instruction and no address [final fix pass N7].
    if (field[0] === '~') continue;
    const bytes = /^[0-9A-F]{2}( |$)/.test(field) ? field.trim().split(/\s+/).filter((t) => /^[0-9A-F]{2}$/.test(t)).map((t) => parseInt(t, 16)) : [];
    const code = src.replace(/;.*$/, '');
    let label = null, rest = code;
    if (code.length && !/\s/.test(code[0])) { const lm = /^([^\s:]+):*/.exec(code); label = lm[1]; rest = code.slice(lm[0].length); }
    const toks = rest.trim().split(/\s+/).filter(Boolean);
    const mnemonic = toks.length ? toks[0].toUpperCase().replace(/^\./, '') : '';
    const operand = toks.slice(1).join(' ');
    const isInstr = bytes.length > 0 && mnemonic !== '' && !DATA.has(mnemonic);
    out.push({ line: parseInt(m[1], 10), addr, bytes, src: src.trim(), label, constant: CONSTANT.has(mnemonic), mnemonic, operand, isInstr });
  }
  return out;
}

// The addresses the CPU M1-fetches (a "fetch" fires the doors) for one listed instruction: its start; the byte after a CB/ED/DD/FD prefix
// (the core fetches it with m1(): z80.js:58-64, 435, 465, 988-990; the d and op bytes of DDCB/FDCB are plain reads); and, for HALT, the next
// address, which a halted CPU fetches on every 4 T cycle with the PC already past the HALT (z80.js:268, 978-981). Any per-address rule on
// fetches uses this helper, not the instruction start alone.
export function fetchAddresses(l) {
  const out = [l.addr];
  const first = l.bytes[0];
  if (first === 0xCB || first === 0xED || first === 0xDD || first === 0xFD || first === 0x76) out.push((l.addr + 1) & 0xFFFF);
  return out;
}


// ---- P2.1 (plan review finding 3): the removed names ----
// tools/removed-symbols.json lists, by intent, the names that left (features: the census's lists; also_lost: the names the census does not name, in groups with a reason; locals).
// (a) no listed name is defined in home.sym or exrom.sym; (b) every Leap symbol the build no longer has is listed, or is a local `name.x` of a listed name;
// (c) no byte-bearing listing line (not a `~` line: a macro body or a skipped IF) names a listed name as a whole word outside a string literal or comment.
// A later part that brings a name back takes it off the file in its own note (the file's `note`).
const symNames = (text) => { const out = new Set(); for (const line of String(text).split('\n')) { const t = line.trim().split(/\s+/); if (t.length >= 3 && t[1] === 'EQU') out.add(t[0].replace(/:+$/, '')); } return out; };
export function checkRemoved(b, force) {
  const active = force || ACTIVE.removed, R = b.removed;
  const res = (bad, ok) => ({ name: 'removed names', status: bad.length ? (active ? 'FAIL' : 'INFO') : 'PASS', detail: bad.length ? bad.slice(0, 3).join('; ') + (bad.length > 3 ? ` (+${bad.length - 3} more)` : '') + (active ? '' : ` (gate from ${ACTIVE_FROM.removed})`) : ok });
  if (!R || !b.homeSym || !b.exromSym || !b.leapNames) return res(['tools/removed-symbols.json, the build symbols or Leap\'s symbols are missing'], '');
  const listed = new Map();
  for (const [f, names] of Object.entries(R.features)) for (const n of names) listed.set(n, f);
  for (const g of R.also_lost) for (const n of g.names) listed.set(n, 'also_lost');
  for (const n of R.locals) listed.set(n, 'local');
  const built = new Set([...symNames(b.homeSym), ...symNames(b.exromSym)]), bad = [];
  for (const n of built) { const f = listed.get(n) ?? (n.includes('.') ? listed.get(n.split('.')[0]) : undefined); if (f !== undefined) bad.push(`(a) ${n} (${f}) is defined in a build .sym`); }
  let lost = 0;
  for (const n of b.leapNames) if (!built.has(n)) { lost++; if (!listed.has(n) && !(n.includes('.') && listed.has(n.split('.')[0]))) bad.push(`(b) ${n} is in Leap's symbols, not in the build, and on no list`); }
  const words = [...listed.keys()].filter((n) => !n.includes('.'));
  const rx = new RegExp(`(?<![A-Za-z0-9_.])(${words.map((w) => w.replace(/[$]/g, '\\$&')).join('|')})(?![A-Za-z0-9_])`);
  for (const [which, lst] of [['home.lst', b.homeLst], ['exrom.lst', b.exromLst ?? '']]) {
    for (const l of parseListing(lst)) {
      if (!l.bytes.length) continue;
      const code = l.src.replace(/"[^"]*"|'[^']*'/g, '""').replace(/;.*$/, '');
      const m = rx.exec(code);
      if (m) { bad.push(`(c) ${which} line ${l.line}: "${l.src.slice(0, 40)}" names ${m[1]}`); break; }
    }
  }
  return res(bad, `${listed.size} listed names absent from the build; ${lost} Leap symbols lost, all listed or locals of a listed name; no byte-bearing line names one`);
}

// ---- the checks ----
export function checkSizes(b) {
  const bad = [];
  if (b.home.length !== HOME_SIZE) bad.push(`HOME ${b.home.length} != ${HOME_SIZE}`);
  if (b.ex.length !== EX_SIZE) bad.push(`EXROM ${b.ex.length} != ${EX_SIZE}`);
  const n = b.banks.length / BANK_SIZE;
  if (b.banks.length === 0 || b.banks.length % BANK_SIZE) bad.push(`banks ${b.banks.length} B is not a non-zero multiple of ${BANK_SIZE}`);
  else if (n > MAX_BANKS) bad.push(`${n} banks > ${MAX_BANKS}`);
  return { name: 'sizes', status: bad.length ? 'FAIL' : 'PASS', detail: bad.length ? bad.join('; ') : `HOME ${b.home.length}, EXROM ${b.ex.length}, ${n} banks x ${BANK_SIZE}` };
}
// Header at $2000 of each bank: "LN", format 1, bank number = index, the build id's first two bytes (then a JP table from $2010).
export function checkHeaders(b) {
  const bad = [], id = Buffer.from(b.json.build_id, 'hex');
  for (let i = 0; i * BANK_SIZE < b.banks.length; i++) {
    const h = b.banks.subarray(i * BANK_SIZE, i * BANK_SIZE + 6);
    if (h.length < 6) { bad.push(`bank ${i}: header cut`); continue; }
    if (h[0] !== 0x4C || h[1] !== 0x4E) bad.push(`bank ${i}: signature ${h[0]?.toString(16)} ${h[1]?.toString(16)} is not "LN"`);
    if (h[2] !== 1) bad.push(`bank ${i}: format ${h[2]} != 1`);
    if (h[3] !== i) bad.push(`bank ${i}: bank number ${h[3]}`);
    if (h[4] !== id[0] || h[5] !== id[1]) bad.push(`bank ${i}: build id ${h[4].toString(16)}${h[5].toString(16)} != ${b.json.build_id.slice(0, 4)}`);
  }
  return { name: 'bank headers', status: bad.length ? 'FAIL' : 'PASS', detail: bad.length ? bad.join('; ') : `${b.banks.length / BANK_SIZE} headers ok, build id ${b.json.build_id}` };
}
export const bankCrcs = (banks) => Array.from({ length: Math.floor(banks.length / BANK_SIZE) }, (_, i) => crc32(banks.subarray(i * BANK_SIZE, (i + 1) * BANK_SIZE)).toString(16).padStart(8, '0'));
export function checkCrc(b) {
  const got = bankCrcs(b.banks), want = b.json.banks.map((x) => x.crc32), bad = [];
  if (got.length !== want.length) bad.push(`${got.length} banks, build.json has ${want.length}`);
  got.forEach((c, i) => { if (c !== want[i]) bad.push(`bank ${i}: crc ${c} != ${want[i]}`); });
  return { name: 'per-bank CRC', status: bad.length ? 'FAIL' : 'PASS', detail: bad.length ? bad.join('; ') : got.map((c, i) => `bank ${i} ${c}`).join(', ') };
}
// The checks below read listings. If a listing has lines that look like code but do not parse (a layout we do not know), they would see
// nothing, so that is a failure of its own, whatever the gates say [P0.5 code review F1, F5].
export function checkListings(b) {
  const bad = [], parts = [['HOME', b.homeLst], ...(b.bankLsts ?? []).map((t, i) => [`bank ${i}`, t])];
  let n = 0;
  for (const [name, text] of parts) {
    const ls = parseListing(text), withBytes = ls.filter((l) => l.bytes.length).length;
    n += withBytes;
    if (ls.unparsed.length) bad.push(`${name}: ${ls.unparsed.length} code-looking line(s) not parsed, e.g. "${ls.unparsed[0]}"`);
    if (withBytes === 0) bad.push(`${name}: no line with bytes parsed`);
  }
  return { name: 'listings parse', status: bad.length ? 'FAIL' : 'PASS', detail: bad.length ? bad.join('; ') : `${parts.length} listings, ${n} lines with bytes, none unparsed` };
}
// No instruction fetches $0055 (the door at $0055 would fire): not at its start, not as the second byte of a prefixed instruction, and not as
// the byte after a HALT. (A DB byte there that is run as an opcode cannot be seen statically: the T2 count of $0055 fetches is the authority.)
export function check0055(b, force) {
  const hits = parseListing(b.homeLst).filter((l) => l.isInstr && fetchAddresses(l).includes(0x55));
  const found = hits.length ? `instruction fetches $0055 (line ${hits[0].line}: ${hits[0].src}, at ${HEX(hits[0].addr)})` : 'no instruction fetches $0055';
  const active = force || ACTIVE.no0055;
  return { name: 'no instruction at $0055', status: hits.length ? (active ? 'FAIL' : 'INFO') : 'PASS', detail: active ? found : `${found} (gate from ${ACTIVE_FROM.no0055})` };
}
// The addresses run before the shim maps slot 0 are $0000-$0003 and SHIM_START..SHIM_END. None may be a watched fetch address.
export function checkWatched(b, force) {
  const active = force || ACTIVE.watched;
  const s = b.shim;
  if (!s) return { name: 'watched address before the shim', status: active ? 'FAIL' : 'INFO', detail: `no SHIM_START/SHIM_END symbols (gate from ${ACTIVE_FROM.watched})` };
  const run = new Set([0, 1, 2, 3]);
  for (let a = s.start; a <= s.end; a++) run.add(a);
  const hits = b.watched.entries.filter((e) => e.kind === 'fetch' && run.has(e.addr));
  const detail = hits.length ? hits.slice(0, 4).map((e) => `${e.name} ${HEX(e.addr)}`).join(', ') + ' is run before the shim' : `shim ${HEX(s.start)}-${HEX(s.end)} and $0000-$0003 hit no watched address`;
  return { name: 'watched address before the shim', status: hits.length ? (active ? 'FAIL' : 'INFO') : 'PASS', detail };
}
// The shim's range is trusted by checkWatched: so the code in it must not leave it before slot 0 is mapped (P1.1 gate). Statically the "before the
// $19 write" point is not visible, so the rule is on the whole shim: every CALL/JP/JR/DJNZ/RST target stays in SHIM_START..SHIM_END or $0000-$0003,
// except the LAST transfer in the shim, the final continuation JP, which must be an unconditional JP nn. Transfers whose target a listing cannot
// give are refused outright: RET, RETI, RETN (the target is on the stack) and JP (HL)/(IX)/(IY) (the target is a register) [final fix pass N8].
export function checkShimContainment(b, force) {
  const active = force || ACTIVE.shim, s = b.shim;
  if (!s) return { name: 'shim containment', status: active ? 'FAIL' : 'INFO', detail: `no SHIM_START/SHIM_END symbols (gate from ${ACTIVE_FROM.shim})` };
  const inside = (a) => (a >= s.start && a <= s.end) || a <= 3;
  const moves = parseListing(b.homeLst).filter((l) => l.isInstr && l.addr >= s.start && l.addr <= s.end && l.bytes.length && /^(CALL|JP|JR|DJNZ|RST|RET|RETI|RETN)$/.test(l.mnemonic))
    .map((l) => {
      const op = l.operand.split(',').pop().trim();
      let to = null, why = null;
      if (l.mnemonic === 'RST') to = l.bytes[0] & 0x38;
      else if (l.mnemonic === 'JR' || l.mnemonic === 'DJNZ') to = (l.addr + 2 + ((l.bytes[l.bytes.length - 1] << 24) >> 24)) & 0xFFFF;
      else if (l.mnemonic === 'RET' || l.mnemonic === 'RETI' || l.mnemonic === 'RETN') why = `${l.mnemonic} takes its target from the stack`;
      else if (op.startsWith('(')) why = `${l.mnemonic} ${op} takes its target from a register`;
      else if (l.bytes.length === 3) to = l.bytes[1] | (l.bytes[2] << 8);
      else why = `${l.mnemonic} ${l.operand}: target not readable from the listing`;
      return { l, to, why };
    }).sort((x, y) => x.l.addr - y.l.addr);
  const last = moves.length ? moves[moves.length - 1] : null;
  const bad = moves.filter((x) => x.why !== null || (x !== last && !inside(x.to)));
  const finalJp = last && last.why === null && last.l.mnemonic === 'JP' && !inside(last.to);
  if (finalJp && last.l.operand.includes(',')) bad.push({ l: last.l, to: last.to, why: `the final JP is conditional (${last.l.operand}): it must be an unconditional JP nn` });
  else if (last && last.why === null && !inside(last.to) && last.l.mnemonic !== 'JP') bad.push(last);
  const lastNote = finalJp && !bad.includes(last) && !last.l.operand.includes(',') ? ` (final JP to ${HEX(last.to)} allowed)` : '';
  const detail = bad.length ? bad.slice(0, 3).map((x) => `${HEX(x.l.addr)} ${x.why ?? `${x.l.mnemonic} -> ${HEX(x.to)} leaves the shim`}`).join('; ') : `${moves.length} transfer(s) in the shim stay inside it${lastNote}`;
  return { name: 'shim containment', status: bad.length ? (active ? 'FAIL' : 'INFO') : 'PASS', detail: bad.length && !active ? `${detail} (gate from ${ACTIVE_FROM.shim})` : detail };
}
// P1.1: the shim is wired as the note says. HOME starts `DI; JP SHIM_START`; the copy loop is exactly one `LDIR` (ED B0) so the footprint rule's
// range (start, end] is right; the shim ends inside HOME chunk 1 (<= $3FFF); and its last JP is an unconditional `JP V2_COLD_START` [P1.1 plan review finding 10].
export function checkShimWiring(b, force) {
  const active = force || ACTIVE.wiring, s = b.shim;
  const status = (bad) => (bad.length ? (active ? 'FAIL' : 'INFO') : 'PASS');
  if (!s || s.copyStart === undefined || s.copyEnd === undefined || b.coldStart === undefined || b.coldStart === null) {
    return { name: 'shim wiring', status: active ? 'FAIL' : 'INFO', detail: `no SHIM_START/SHIM_END/SHIM_COPY_START/SHIM_COPY_END/V2_COLD_START symbols (gate from ${ACTIVE_FROM.wiring})` };
  }
  const h = b.home, bad = [];
  if (h[0] !== 0xF3 || h[1] !== 0xC3 || (h[2] | (h[3] << 8)) !== s.start) bad.push(`HOME $0000-$0003 is ${[...h.subarray(0, 4)].map((x) => x.toString(16).toUpperCase().padStart(2, '0')).join(' ')}, not DI; JP ${HEX(s.start)} (SHIM_START)`);
  if (h[s.copyStart] !== 0xED || h[s.copyStart + 1] !== 0xB0) bad.push(`the copy loop at ${HEX(s.copyStart)} is not ED B0 (LDIR)`);
  if (s.copyEnd !== s.copyStart + 2) bad.push(`SHIM_COPY_END ${HEX(s.copyEnd)} is not SHIM_COPY_START + 2`);
  if (s.end > 0x3FFF) bad.push(`SHIM_END ${HEX(s.end)} is above $3FFF`);
  if (s.start > s.end || s.copyStart < s.start || s.copyEnd > s.end + 1) bad.push('SHIM_START..SHIM_END does not hold the copy loop');
  const jps = parseListing(b.homeLst).filter((l) => l.isInstr && l.addr >= s.start && l.addr <= s.end && l.mnemonic === 'JP' && l.bytes.length === 3 && !l.operand.startsWith('(')).sort((x, y) => x.addr - y.addr);
  const last = jps[jps.length - 1];
  if (!last) bad.push('no JP in the shim');
  else {
    const to = last.bytes[1] | (last.bytes[2] << 8);
    if (last.operand.includes(',')) bad.push(`the last JP (${HEX(last.addr)}) is conditional (${last.operand})`);
    else if (to !== b.coldStart) bad.push(`the last JP (${HEX(last.addr)}) goes to ${HEX(to)}, not V2_COLD_START ${HEX(b.coldStart)}`);
    else if (h[last.addr] !== 0xC3 || (h[last.addr + 1] | (h[last.addr + 2] << 8)) !== to) bad.push(`the HOME image at ${HEX(last.addr)} is not the listed JP ${HEX(to)}`);
  }
  return { name: 'shim wiring', status: status(bad), detail: bad.length ? bad.slice(0, 3).join('; ') + (active ? '' : ` (gate from ${ACTIVE_FROM.wiring})`) : `DI; JP ${HEX(s.start)}; LDIR at ${HEX(s.copyStart)}; shim ${HEX(s.start)}-${HEX(s.end)}; final JP to V2_COLD_START ${HEX(b.coldStart)}` };
}
// A CALL or JP nn in a bank listing whose nn is in $2000-$3FFF must target the same bank (banks reach each other only through the gate, R3).
// A direct transfer into $2000-$3FFF always lands in the bank that is running, so the danger is a name that belongs to ANOTHER bank's layout:
// every bank has the same JP table at $2010+3k (PLAN 1.2). So the operand must be a name defined as a LABEL in this bank's listing (EQU, DEFL
// and `=` constants excluded; `.local` names resolve under the last non-local label), and that label's address must be nn. Number literals fail.
// JR/DJNZ cannot leave the bank; RST targets slot 0; JP (HL)/(IX)/(IY) cannot be checked statically.
// TBD (the far-call code, PLAN 1.6, does not exist yet): a `CALL FARCALL` followed by `DB b` and `DW a` (and the `RST $30` form of P4) must have
// `a` in bank b's entry table, taken from bank b's .sym. It is added with the far-call macro, in the part that creates it.
export function checkCrossBank(b, force) {
  const bad = [];
  (b.bankLsts ?? []).forEach((text, i) => {
    const lines = parseListing(text);
    const defined = new Map();   // full label name -> address
    let parent = '';
    for (const l of lines) {
      if (l.label === null || l.constant) continue;
      if (l.label.startsWith('.')) defined.set(parent + l.label, l.addr);
      else { parent = l.label; defined.set(l.label, l.addr); }
    }
    parent = '';
    for (const l of lines) {
      if (l.label !== null && !l.constant && !l.label.startsWith('.')) parent = l.label;
      if (!l.isInstr || (l.mnemonic !== 'CALL' && l.mnemonic !== 'JP')) continue;
      const op = l.operand.split(',').pop().trim();
      if (op.startsWith('(') || l.bytes.length !== 3) continue;               // JP (HL), JP (IX): no nn
      const nn = l.bytes[1] | (l.bytes[2] << 8);
      if (nn < 0x2000 || nn > 0x3FFF) continue;
      const name = op.startsWith('.') ? parent + op : op;
      if (!defined.has(name) || defined.get(name) !== nn) bad.push(`bank ${i} line ${l.line}: ${l.mnemonic} ${op} (${HEX(nn)}) is not a label of this bank`);
    }
  });
  const active = force || ACTIVE.crossbank;
  const none = (b.bankLsts ?? []).length === 0;
  return { name: 'no cross-bank CALL/JP', status: bad.length ? (active ? 'FAIL' : 'INFO') : 'PASS', detail: bad.length ? bad.slice(0, 3).join('; ') + (active ? '' : ` (gate from ${ACTIVE_FROM.crossbank})`) : none ? 'no bank listings' : `${b.bankLsts.length} bank listings, no cross-bank transfer` };
}
export function runT0(b, { force = [] } = {}) {
  return [checkSizes(b), checkHeaders(b), checkCrc(b), checkListings(b), check0055(b, force.includes('no0055')), checkWatched(b, force.includes('watched')),
    checkShimContainment(b, force.includes('shim')), checkShimWiring(b, force.includes('wiring')), checkCrossBank(b, force.includes('crossbank')), checkRemoved(b, force.includes('removed'))];
}
