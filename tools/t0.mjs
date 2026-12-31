// P0.5: T0, the build checks (PLAN 1.8 R9). Pure functions over a loaded build; tools/build.mjs calls them.
// Each check returns { name, status: 'PASS' | 'FAIL' | 'INFO', detail }. INFO = the check is not active yet (ACTIVE_FROM) and its finding is reported only.
import { crc32 } from 'node:zlib';
import { checkCompileBank, checkCompileFence, checkEditorFence, checkNamesBankFence, checkNoExrom, BANK_COMPILE, RST_ALLOW } from './p44-closure.mjs';

const BANK_EDITOR = 4;   // P4.4-2
export const HOME_SIZE = 16384, EX_SIZE = 8192, BANK_SIZE = 8192, MAX_BANKS = 8;
// A check becomes a gate in the part named here. `force` (selftest) turns one on early.
export const ACTIVE_FROM = { no0055: 'P2.1', watched: 'P1.1', shim: 'P1.1', wiring: 'P1.1', crossbank: 'P2.2', r3: 'P2.2', removed: 'P2.1', compilebank: 'P4.4', compilefence: 'P4.4', editorfence: 'P4.4', namesfence: 'P6.1', noexrom: 'P4.4' };
export const ACTIVE = { no0055: true, watched: true, shim: true, wiring: true, crossbank: true, r3: true, removed: true, compilebank: true, compilefence: true, editorfence: true, namesfence: true, noexrom: true };   // P1.1: the shim checks are gates; P2.1: no0055 (nothing is at $0055) and removed; P2.2: crossbank and r3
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
// (a) no listed name is defined in home.sym, exrom.sym or the compile bank's bank.sym; (b) every Leap symbol the build no longer has is listed, or is a local `name.x` of a listed name;
// (c) no byte-bearing listing line (not a `~` line: a macro body or a skipped IF) names a listed name as a whole word outside a string literal or comment.
// A later part that brings a name back takes it off the file in its own note (the file's `note`).
const symNames = (text) => { const out = new Set(); for (const line of String(text).split('\n')) { const t = line.trim().split(/\s+/); if (t.length >= 3 && t[1] === 'EQU') out.add(t[0].replace(/:+$/, '')); } return out; };
export function checkRemoved(b, force) {
  const active = force || ACTIVE.removed, R = b.removed;
  const res = (bad, ok) => ({ name: 'removed names', status: bad.length ? (active ? 'FAIL' : 'INFO') : 'PASS', detail: bad.length ? bad.slice(0, 3).join('; ') + (bad.length > 3 ? ` (+${bad.length - 3} more)` : '') + (active ? '' : ` (gate from ${ACTIVE_FROM.removed})`) : ok });
  if (!R || !b.homeSym || b.exromSym === undefined || !b.leapNames) return res(['tools/removed-symbols.json, the build symbols or Leap\'s symbols are missing'], '');
  const listed = new Map();
  for (const [f, names] of Object.entries(R.features)) for (const n of names) listed.set(n, f);
  for (const g of R.also_lost) for (const n of g.names) listed.set(n, 'also_lost');
  for (const n of R.locals) listed.set(n, 'local');
  const built = new Set([...symNames(b.homeSym), ...symNames(b.exromSym), ...symNames(b.bankSyms?.[BANK_COMPILE] ?? ''), ...symNames(b.bankSyms?.[BANK_EDITOR] ?? '')]), bad = [];   // P4.4: the compiler's labels are in bank 3, the editor's in bank 4
  for (const n of built) { const f = listed.get(n) ?? (n.includes('.') ? listed.get(n.split('.')[0]) : undefined); if (f !== undefined) bad.push(`(a) ${n} (${f}) is defined in a build .sym`); }
  let lost = 0;
  for (const n of b.leapNames) if (!built.has(n)) { lost++; if (!listed.has(n) && !(n.includes('.') && listed.has(n.split('.')[0]))) bad.push(`(b) ${n} is in Leap's symbols, not in the build, and on no list`); }
  const words = [...listed.keys()].filter((n) => !n.includes('.'));
  const rx = new RegExp(`(?<![A-Za-z0-9_.])(${words.map((w) => w.replace(/[$]/g, '\\$&')).join('|')})(?![A-Za-z0-9_])`);
  for (const [which, lst] of [['home.lst', b.homeLst], ['exrom.lst', b.exromLst ?? ''], ['bank 3', b.bankLsts?.[BANK_COMPILE] ?? ''], ['bank 4', b.bankLsts?.[BANK_EDITOR] ?? ''], ['bank 0', b.bankLsts?.[0] ?? ''], ['bank 1', b.bankLsts?.[1] ?? ''], ['bank 2', b.bankLsts?.[2] ?? '']]) {   // P6.1 (bank-2 ruling): banks 0-2 too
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
  const need = /^APP_BANKS_NEEDED: EQU 0x([0-9A-Fa-f]+)/m.exec(b.homeSym ?? '') ?? /^BANKS_NEEDED: EQU 0x([0-9A-Fa-f]+)/m.exec(b.homeSym ?? ''), nb = b.banks.length / BANK_SIZE;   // P2.3: the shim's bank-count floor is the number of bank sources
  if (!need) bad.push('BANKS_NEEDED is missing from home.sym (the shim\'s bank-count floor, ln_names.inc)');   // P2.3 code review L5: a missing symbol fails, it does not pass
  else if (parseInt(need[1], 16) !== nb) bad.push(`BANKS_NEEDED is ${parseInt(need[1], 16)}, the build has ${nb} bank(s) (the shim's floor in ln_names.inc)`);
  return { name: 'bank headers', status: bad.length ? 'FAIL' : 'PASS', detail: bad.length ? bad.join('; ') : `${b.banks.length / BANK_SIZE} headers ok, build id ${b.json.build_id}` };
}
export const bankCrcs = (banks) => Array.from({ length: Math.floor(banks.length / BANK_SIZE) }, (_, i) => crc32(banks.subarray(i * BANK_SIZE, (i + 1) * BANK_SIZE)).toString(16).padStart(8, '0'));
// P2.3 code review L5: tools/make-names.mjs --check (the registry files equal what tools/names.json generates, and the built rows equal Leap's tables). build.mjs runs it and hands the result in b.registry.
export function checkRegistry(b) {
  const r = b.registry;
  if (!r) return { name: 'registry', status: 'FAIL', detail: 'make-names --check was not run' };
  return { name: 'registry', status: r.code === 0 ? 'PASS' : 'FAIL', detail: r.code === 0 ? 'ln_names.inc and ln_names_rows.inc equal what tools/names.json generates (make-names --check)' : `make-names --check exit ${r.code}: ${String(r.text).trim().split('\n').slice(0, 3).join(' / ')}` };
}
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
// $1A45 is a watched fetch address that stays live after the shim (tools/watched-addresses.json: a fetch there changes command scratch byte 0 from 1 or 3 to 4).
// No instruction may fetch it. A gate from step 1 of OD20 (RUNBOOK 12.3), when the P2.1 address pins that held Leap's code there were removed.
export function check1A45(b) {
  const hits = parseListing(b.homeLst).filter((l) => l.isInstr && fetchAddresses(l).includes(0x1A45));
  return { name: 'no instruction at $1A45', status: hits.length ? 'FAIL' : 'PASS', detail: hits.length ? `instruction fetches $1A45 (line ${hits[0].line}: ${hits[0].src}, at ${HEX(hits[0].addr)})` : 'no instruction fetches $1A45' };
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
// ---- crossbank (R9, PLAN 1.6; P2.2 gate): three parts over the listings ----
// (0) A CALL or JP nn in a bank listing whose nn is in $2000-$3FFF must target the same bank (banks reach each other only through the gate, R3).
// A direct transfer into $2000-$3FFF always lands in the bank that is running, so the danger is a name that belongs to ANOTHER bank's layout:
// every bank has the same JP table at $2010+3k (PLAN 1.2). So the operand must be a name defined as a LABEL in this bank's listing (EQU, DEFL
// and `=` constants excluded; `.local` names resolve under the last non-local label), and that label's address must be nn. Number literals fail.
// JR/DJNZ cannot leave the bank; RST targets slot 0; JP (HL)/(IX)/(IY) cannot be checked statically.
// (a) Site form [P2.2 note, T0 crossbank (a)]: in the HOME, EXROM and bank listings every byte-bearing line that names FARCALL as a whole word (outside a
//     comment or string) is an unconditional `CALL FARCALL` followed by a DB line and a DW line. `CALL cc,FARCALL`, `JP FARCALL`, `LD HL,FARCALL` fail.
// (b) Site values, from the bytes: bank < N (the number of bank listings) or $FF. A command bank's target is an entry-table address of that bank
//     ($2010 + 3k whose bytes are `JP nn`, nn the value of a label of that bank); target $FF is the address of a code LABEL of HOME (a label of home.lst
//     that is not an EQU/DEFL/= constant, below $4000; code review L2b: not a RAM address or a constant that merely equals a symbol value).
//     Code review L2a: a line whose CALL/JP/LD/DW operand EQUALS FARCALL's value is a site whatever name it uses (`FCALIAS EQU FARCALL` / `CALL Z,FCALIAS`).
// (c) No `RST $00 $08 $10 $18 $20 $30` in a bank listing (G2, G2b); `RST $28` and `RST $38` are not rejected (G2b: a review item).
const FARCALL_WORD = /(?<![A-Za-z0-9_.])FARCALL(?![A-Za-z0-9_])/;
const codeOf = (l) => { let c = l.src.replace(/"[^"]*"|'[^']*'/g, '""').replace(/;.*$/, ''); if (l.label) c = c.slice(c.indexOf(l.label) + l.label.length).replace(/^:+/, ''); return c; };
const symValue = (text, name) => { for (const line of String(text ?? '').split('\n')) { const m = /^(\S+?):* EQU 0x([0-9A-Fa-f]+)/.exec(line.trim()); if (m && m[1] === name) return parseInt(m[2], 16); } return undefined; };
// a CALL/JP/LD whose 16-bit operand, or a DW word, equals `v` (the value of FARCALL), under any name
const holdsWord = (l, v) => v !== undefined && l.bytes.length >= 2 && (
  (l.isInstr && ['CALL', 'JP', 'LD'].includes(l.mnemonic) && ((l.bytes.length === 3 && (l.bytes[1] | (l.bytes[2] << 8)) === v) || (l.bytes.length === 4 && (l.bytes[2] | (l.bytes[3] << 8)) === v)))
  || ((l.mnemonic === 'DW' || l.mnemonic === 'DEFW') && l.bytes.some((_, k) => k % 2 === 0 && (l.bytes[k] | ((l.bytes[k + 1] ?? 0) << 8)) === v)));
const symValues = (text) => { const out = new Set(); for (const line of String(text).split('\n')) { const m = /^\S+?:* EQU 0x([0-9A-Fa-f]+)/.exec(line.trim()); if (m) out.add(parseInt(m[1], 16)); } return out; };
const BANNED_RST = new Set([0x00, 0x08, 0x10, 0x18, 0x20, 0x30]);
// the labels of one bank listing (name -> address, .local resolved) and its JP instructions by address
function bankLayout(lines) {
  const defined = new Map(), jps = new Map();
  let parent = '';
  for (const l of lines) {
    if (l.label !== null && !l.constant) { if (l.label.startsWith('.')) defined.set(parent + l.label, l.addr); else { parent = l.label; defined.set(l.label, l.addr); } }
    if (l.isInstr && l.mnemonic === 'JP' && l.bytes.length === 3 && l.bytes[0] === 0xC3) jps.set(l.addr, l.bytes[1] | (l.bytes[2] << 8));
  }
  return { defined, jps };
}
export function checkCrossBank(b, force) {
  const bad = [], banks = b.bankLsts ?? [];
  const parsedBanks = banks.map((t) => parseListing(t)), layouts = parsedBanks.map(bankLayout);
  parsedBanks.forEach((lines, i) => {
    const { defined } = layouts[i];
    let parent = '';
    for (const l of lines) {
      if (l.label !== null && !l.constant && !l.label.startsWith('.')) parent = l.label;
      // P4.4: bank 3's RST $08/$20 are allowed and counted by 'compile bank'
      if (l.isInstr && l.mnemonic === 'RST' && BANNED_RST.has(l.bytes[0] & 0x38) && !(i === BANK_COMPILE && (l.bytes[0] & 0x38) in RST_ALLOW)) { bad.push(`bank ${i} line ${l.line}: RST ${HEX(l.bytes[0] & 0x38, 2)} is not allowed in a bank (c)`); continue; }
      if (!l.isInstr || (l.mnemonic !== 'CALL' && l.mnemonic !== 'JP')) continue;
      const op = l.operand.split(',').pop().trim();
      if (op.startsWith('(') || l.bytes.length !== 3) continue;               // JP (HL), JP (IX): no nn
      const nn = l.bytes[1] | (l.bytes[2] << 8);
      if (nn < 0x2000 || nn > 0x3FFF) continue;
      if (op === 'FARCALL') continue;                                           // the site check below judges it
      const name = op.startsWith('.') ? parent + op : op;
      if (!defined.has(name) || defined.get(name) !== nn) bad.push(`bank ${i} line ${l.line}: ${l.mnemonic} ${op} (${HEX(nn)}) is not a label of this bank`);
    }
  });
  // (a) and (b): every FARCALL site
  const farVal = symValue(b.homeSym, 'FARCALL');
  // the $FF targets: the address of a code label of HOME (not a constant, not RAM), taken from home.lst
  const homeVals = new Set(b.homeLst ? [...bankLayout(parseListing(b.homeLst)).defined.values()].filter((a) => a < 0x4000) : []);
  const counts = { HOME: 0, EXROM: 0, banks: 0 };
  const scan = (name, lines, key) => {
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      // P4.4-2: in HOME and the EXROM `RST $30` ($F7) is a far-call site too (the vector at $0030 is `jp FARCALL`); a bank keeps CALL FARCALL ((c) bans its RST $30).
      const rst = key !== 'banks' && l.isInstr && l.mnemonic === 'RST' && l.bytes[0] === 0xF7;
      if (!l.bytes.length || !(rst || FARCALL_WORD.test(codeOf(l)) || holdsWord(l, farVal))) continue;
      if (key === 'HOME' && l.addr === 0x30 && l.mnemonic === 'JP' && l.bytes.length === 3 && (l.bytes[1] | (l.bytes[2] << 8)) === farVal) continue;   // the vector itself
      const where = `${name} line ${l.line}`;
      const unconditional = rst || (l.isInstr && l.mnemonic === 'CALL' && l.operand.trim() === 'FARCALL');
      if (!unconditional) { bad.push(`${where}: "${l.src.slice(0, 40)}" names FARCALL but is not an unconditional CALL FARCALL (a)`); continue; }
      const rest = []; for (let j = i + 1; j < lines.length && rest.length < 2; j++) if (lines[j].bytes.length) rest.push(lines[j]);
      if (rest.length < 2 || rest[0].mnemonic !== 'DB' || rest[0].bytes.length !== 1 || rest[1].mnemonic !== 'DW' || rest[1].bytes.length !== 2) { bad.push(`${where}: CALL FARCALL is not followed by a DB line and a DW line (a)`); continue; }
      counts[key]++;
      const bank = rest[0].bytes[0], target = rest[1].bytes[0] | (rest[1].bytes[1] << 8);
      if (bank === 0xFF) { if (!homeVals.has(target)) bad.push(`${where}: bank $FF target ${HEX(target)} is not the address of a code label of HOME (b)`); }
      else if (bank >= banks.length) bad.push(`${where}: bank ${bank} but there are ${banks.length} bank listings (b)`);
      else {
        const { defined, jps } = layouts[bank], to = jps.get(target);
        if (target < 0x2010 || (target - 0x2010) % 3 !== 0 || to === undefined) bad.push(`${where}: target ${HEX(target)} is not an entry-table address (JP nn at $2010+3k) of bank ${bank} (b)`);
        else if (![...defined.values()].includes(to)) bad.push(`${where}: entry ${HEX(target)} of bank ${bank} jumps to ${HEX(to)}, not a label of that bank (b)`);
      }
    }
  };
  // P4.4-2: the RST $30 vector in the HOME image is `jp FARCALL`
  if (b.home && farVal !== undefined && !(b.home[0x30] === 0xC3 && (b.home[0x31] | (b.home[0x32] << 8)) === farVal)) bad.push(`HOME $0030 is not JP FARCALL ${HEX(farVal)} (b)`);
  scan('HOME', parseListing(b.homeLst ?? ''), 'HOME');
  scan('EXROM', parseListing(b.exromLst ?? ''), 'EXROM');
  parsedBanks.forEach((lines, i) => scan(`bank ${i}`, lines, 'banks'));
  const active = force || ACTIVE.crossbank;
  const none = banks.length === 0;
  return { name: 'no cross-bank CALL/JP', status: bad.length ? (active ? 'FAIL' : 'INFO') : 'PASS', detail: bad.length ? bad.slice(0, 3).join('; ') + (bad.length > 3 ? ` (+${bad.length - 3} more)` : '') + (active ? '' : ` (gate from ${ACTIVE_FROM.crossbank})`) : none ? 'no bank listings' : `${banks.length} bank listings, no cross-bank transfer; FARCALL sites: ${counts.banks} in banks, ${counts.HOME} in HOME, ${counts.EXROM} in EXROM; no banned RST` };
}

// ---- r3 (PLAN 1.8 R3, P2.2): the register pair ($27 select, $2F data) is written only by slot 0 and the shim ----
// Matched at the instruction's opcode position on instruction lines (data lines are skipped), not as raw byte pairs.
// (A) immediate forms: `out ($27),a` / `out ($2F),a` (D3 27 / D3 2F), `ld c,$27|$2F` (0E 27 / 0E 2F), `ld bc,nn` with C = $27|$2F (01 27 xx / 01 2F xx):
//     only at HOME addresses < $2000 or in SHIM_START..SHIM_END; never in EXROM, the banks, or HOME chunk 1 outside the shim.
// (B) run-time forms: every `out (c),r` (ED 41/49/51/59/61/69/71/79) and OUT block instruction (OUTI ED A3, OTIR ED B3, OUTD ED AB, OTDR ED BB) in
//     EXROM, the banks and HOME chunk 1 must be in a named allowance (listing, enclosing top-level label, exact count, reason, the part that removes
//     or guards it). An allowance must also show `ld a,n` with n != $32 directly before each `out ($27),a` inside it (A-forms in an allowance included).
// `ld a,$32` alone is not flagged (it occurs in HOME chunk 1 for other reasons). A run-time port built by `ld a,n / ld c,a` is not seen (Risk 6).
export const R3_ALLOW = [
  { listing: 'home', label: 'AY_BEEP_PLAY', count: 5, reason: 'AY data port (PORT_AY_DATA) in the beep player', part: 'none planned (not the register pair)' },
  { listing: 'home', label: 'BUILTIN_FN_STICK', count: 0, reason: 'AY data port (PORT_AY_DATA) read of the joystick', part: 'none planned (not the register pair)' },
  { listing: 'home', label: 'OP_OUT', count: 0, reason: 'the BASIC OUT statement: a run-time user port, so OUT 39,n / OUT 47,n can reach the pair', part: 'P4.5 (PLAN 1.7: an error for a port whose low byte is $27 or $2F)' },
  // P2.4: the storage driver (bank 6) is the one user of the pair outside slot 0: one row per enclosing top-level label (the check keys an allowance by listing kind and label,
  // so one row cannot carry the counts). `banks` matches every bank, not bank 6 alone: banks 0-5 hold no port code (a known limit). Count = OUT (C)/block sites: only FS_WRITE's OTIR.
  // The register numbers ($C0-$CD) of each out ($27),a are checked by t1:p24-loops (checkR3 tests only ld a,n with n != $32).
  ...['FS_RD_STAT', 'FS_RD_ERR', 'FS_WR_CMD', 'FS_SELH', 'FS_NAME', 'FS_VOL', 'FS_OPEN', 'FS_AVAIL', 'FS_READ', 'FS_WRITE', 'FS_PRESENT'].map((label) => ({
    listing: 'banks', label, count: label === 'FS_WRITE' ? 1 : 0, reason: 'the storage part registers $C0-$CF (select $27, data $2F); the only driver', part: 'none (P2.4 driver; P4.5 keeps the OUT guard)' })),
  // P3.1: the text driver's cold half (bank 4): one row per enclosing top-level label that selects or writes the video registers ($41-$57), by constant only (t1:p31-regs checks the numbers).
  // No OUT (C) or block-out site: the pattern bytes go out by `outi` only in slot 0 (exempt); bank 4 reads the answer with INIR, which is not an output.
  ...['B4_INIT', 'B4_SETMODE', 'B4_WINCOL', 'B4_CLS', 'B4_SCROLL', 'B4_ROWFILL', 'B4_STATUS'].map((label) => ({
    listing: 'banks', label, count: 0, reason: 'the SCLD 2 video registers $41-$57 (select $27, data $2F); the text driver', part: 'none (P3.1 driver; P4.5 keeps the OUT guard)' })),
  // P3.3: the mode switch, the palette (registers $42/$43), the wide status bar and cell drawer (bank 4) and the wide print and PALETTE (bank 5): one row per enclosing label, no OUT (C) or block-out site (the pattern bytes go out by `ld a,(hl) / out`).
  // P3.4: the pixel code of bank 4: one row per enclosing label that selects or writes the video registers (no OUT (C) or block-out site; the coordinates go out by `ld a,(nn) / out`).
  ...['PX_INK', 'PX_POINT', 'B4_POINT', 'B4_ATTR', 'B4_LINES'].map((label) => ({
    listing: 'banks', label, count: 0, reason: 'the SCLD 2 video registers $41-$57 (select $27, data $2F); the pixel driver (commands 7 and 8, questions $80 and $81)', part: 'none (P3.4; P4.5 keeps the OUT guard)' })),
  // P3.5: the graphics statements of bank 5 (and the shared pixel primitives, now in bank 5 too): one row per enclosing label, no OUT (C) or block-out site.
  ...['B5_WCOL', 'B5_COPY', 'B5_FILL', 'B5_CIRCLE'].map((label) => ({
    listing: 'banks', label, count: 0, reason: 'the SCLD 2 video registers $41-$57 (select $27, data $2F); the graphics statements', part: 'none (P3.5; P4.5 keeps the OUT guard)' })),
  // P12.7: user windows (bank 5, banks/ln_uwin.inc): $50-$55 by constant; B5_BOX4A is B5_BOX4's body under its second label. No OUT (C) or block-out site.
  ...['UW_SEL', 'UW_IDX', 'UW_PIDX', 'UW_CMD', 'UW_PAINT', 'UW_KEEP', 'UW_SAVE', 'UW_OPENW', 'UW_CLOSE1', 'UW_LSCROLL', 'UW_SCROLL', 'UW_OUTX8', 'UW_PRINT', 'B5_BOX4A'].map((label) => ({
    listing: 'banks', label, count: 0, reason: 'the SCLD 2 parameter, command, window and record registers $50-$55 (select $27, data $2F), by constant: user windows', part: 'none (P12.7; P4.5 keeps the OUT guard)' })),
  ...['B4_MODE', 'B4_PALRESET', 'B4_WINCOLW', 'B4_STATUS_W', 'B4_WCELL', 'B5_PALETTE', 'B5_CELL'].map((label) => ({
    listing: 'banks', label, count: 0, reason: 'the SCLD 2 video registers $41-$57 and the palette $42/$43 (select $27, data $2F); the modes part', part: 'none (P3.3; P4.5 keeps the OUT guard)' })),
  // P4.7a: the 64-column editor's drawing (bank 4): the box, the two halves of the cell drawer, the cursor. No OUT (C) or block-out site (the pattern bytes go out by `ld a,(hl) / out`, the answer comes in by INIR).
  ...['B4_BOXW', 'B4_WCELLP', 'B4_WCELLT', 'B4_ASK_CELL', 'B4_BOXH', 'B4_COPY_ROWS', 'B4_PIXELS'].map((label) => ({
    listing: 'banks', label, count: 0, reason: 'the SCLD 2 video registers $41-$57 (select $27, data $2F); the 64-column editor', part: 'none (P4.7a; P4.5 keeps the OUT guard)' })),
  // P6.1 (plan review M4): the line store's DMA driver (bank 2, banks/ln_src.inc): the DMA registers $F1-$F3 through the pair, by constant only, each out ($27),a directly after ld a,n; no OUT (C) or block-out site.
  // P7.1: the motion registers ($46 $47 $64-$6B) and the drawn picture: B5_MOTION, D6's picture-1 clear (B4_ED_LEAVE, HOME's MOT_SET_DRAWN). No OUT (C) or block-out site.
  { listing: 'home', label: 'MOT_SET_DRAWN', count: 0, reason: 'video register $47 (the drawn picture), by constant', part: 'none (P7.1; OP_MODE is HOME code)' },
  ...['B5_MOTION', 'B4_ED_LEAVE'].map((label) => ({
    listing: 'banks', label, count: 0, reason: 'the SCLD 2 video registers (select $27, data $2F); the pictures part', part: 'none (P7.1)' })),
  // P8.1: the file words' register writes in bank 6 (FS_WORD, include banks/ln_words.inc): the part's argument ($C8-$CB, FW_ARG) and the INFO result read (FW_FREE's RDREG). No OUT (C) or block-out site.
  ...['FW_ARG', 'FW_FREE'].map((label) => ({ listing: 'banks', label, count: 0, reason: 'the storage part registers $C0-$CF (select $27, data $2F); the file words', part: 'none (P8.1 driver words)' })),
  // P8.2: the picture files in bank 6 (banks/ln_pic.inc): the video registers $41 $42 $43 $47 $48 $5B $5C and the part's $CC, by constant (t1:p82-regs); no OUT (C) or block-out site except inir/otir after one select.
  ...['FWP_PALOUT', 'FWP_RECOUT'].map((label) => ({ listing: 'banks', label, count: 1, reason: 'the SCLD 2 palette / cell record data register after one select: one OTIR (R5)', part: 'none (P8.2)' })),
  ...['FWP_PALIN', 'FWP_RECIN', 'FWP_RDMODE', 'FWP_RDDRAWN', 'FWP_RDBASE', 'FWP_WRBASE', 'FWP_PIDX', 'FWP_RIDX', 'FWP_CLRX', 'FWP_RDX'].map((label) => ({ listing: 'banks', label, count: 0, reason: 'the SCLD 2 video registers and the storage part XOR register (select $27, data $2F); the picture files', part: 'none (P8.2)' })),
  // P9.1: the network part's registers $D0-$D9 in bank 6 (banks/ln_net.inc): one row per enclosing label that selects or writes them, by constant (t1:p91-regs checks the numbers); no OUT (C) or block-out site (INIR only).
  ...['FN_SELH', 'FN_WR_CMD', 'FN_WAIT', 'FN_ERR', 'FN_AVAIL', 'FN_OPENED', 'FN_OPEN', 'FN_READ', 'FN_CLOSEU', 'FN_ABORTALL', 'FN_EOF', 'FN_WRITE', 'FN_NETID'].map((label) => ({
    listing: 'banks', label, count: 0, reason: 'the network part registers $D0-$D9 (select $27, data $2F); the only user', part: 'none (P9.1; P9.2 adds FN_EOF, FN_WRITE, FN_NETID: the link)' })),
  // P10.1: the hardware words (bank 5, banks/ln_hw.inc): DMA STOP, AY 2 and the speed by constant; B5_HW's SOUND chip 2 selects a run-time register by OUT (C): two sites (t1:p101-regs checks the rest).
  // P12.4: PLAY's player (bank 1, banks/ln_play.inc): the second AY. PL_AY selects a run-time register (the voice's): two OUT (C) sites.
  // PL_TICK and PL_EVENT select AY 2 $80-$8A by the voice in hand: `runtime` = how many out ($27),a in the label take a computed A, exactly (never $32: $80 + a voice number).
  { listing: 'banks', label: 'PL_TICK', count: 0, runtime: 1, reason: 'AY 2 volume register $88 + voice (select $27, data $2F), in the interrupt', part: 'none (P12.4)' },
  { listing: 'banks', label: 'PL_EVENT', count: 0, runtime: 3, reason: 'AY 2 period $80 + 2 voice (two registers), mixer $87 and volume $88 + voice, in the interrupt', part: 'none (P12.4)' },
  // P12.8b: MOVE s(,) (bank 1, banks/ln_sprs.inc): the sprite registers $60 / $61 / $64 by constant only (no OUT (C) or block-out site).
  { listing: 'banks', label: 'B1_SPRS', count: 0, reason: 'video registers $60 / $61 / $62 / $64 (select $27, data $2F): MOVE s(,)', part: 'none (P12.8b)' },
  { listing: 'banks', label: 'PL_AY', count: 2, reason: 'AY 2 register $80 + r (select $27, data $2F) of PLAY: the voice is a run-time value, so an OUT (C) pair', part: 'none (P12.4)' },
  { listing: 'banks', label: 'B5_HW', count: 2, reason: 'AY 2 register $80 + r (select $27, data $2F) of SOUND chip,r,v: r is a run-time value (0-15, checked), so an OUT (C) pair', part: 'none (P10.1)' },
  ...['B5_HW_SOFT', 'B5_HW_SPDBACK', 'B5_HW_RESET', 'B5_AY2_OFF', 'B5_HW_PEND', 'B5_END2'].map((label) => ({ listing: 'banks', label, count: 0, reason: 'DMA STOP $F1, AY 2 $87-$8A and $8D and the speed $08 (select $27, data $2F), by constant: the VM exits and NEW', part: 'none (P10.1)' })),
  // P10.2: SPEED and CBEEP (bank 5, B5_HW_MORE and B5_CBEEP: the speed $08 and its ceiling $09, by constant) and SPEED() and MAXSPEED() (HOME, ln_modes.asm: reads of $08 and $09); no OUT (C) or block-out site.
  ...['B5_HW_MORE', 'B5_CBEEP'].map((label) => ({ listing: 'banks', label, count: 0, reason: 'the speed $08 and its ceiling $09 (select $27, data $2F), by constant: SPEED n and CBEEP', part: 'none (P10.2)' })),
  ...['BUILTIN_FN_SPEED', 'BUILTIN_FN_MAXSPEED'].map((label) => ({ listing: 'home', label, count: 0, reason: 'a read of $08 or $09 by constant: SPEED() and MAXSPEED()', part: 'none (P10.2)' })),
  { listing: 'banks', label: 'B5_SHCLR', count: 0, reason: 'cold start: the SCLD 2 parameter and command registers $50 $51 $52 (select $27, data $2F), by constant: GRAB of shapes 0-255', part: 'none (SC17)' },
  // P10.3: REG (B5_HW_P103: the register number is a run-time value, checked by the guard: one OUT (C) site), MEMCOPY (B5_MEMCOPY: the DMA registers $F1-$F3 by constant, the descriptor bytes through $2F) and KEY() (HOME, BUILTIN_FN_KEY: register $20 + (n >> 3), one OUT (C) site).
  { listing: 'banks', label: 'B5_HW_P103', count: 1, reason: 'REG r,v: register r is a run-time value 0-255 outside the refused ranges $10-$1F, $30-$3F, $4A, $F0-$FF, so an OUT (C) select; the guard and the write are one routine', part: 'none (P10.3)' },
  { listing: 'banks', label: 'B5_MEMCOPY', count: 0, reason: 'MEMCOPY: the DMA registers $F1-$F3 by constant (SRC_DMA\'s loop and its descriptor)', part: 'none (P10.3)' },
  { listing: 'home', label: 'BUILTIN_FN_KEY', count: 1, reason: 'KEY(n): register $20 + (n >> 3) is a run-time value (n 0-30, checked), so an OUT (C) select; the data is read', part: 'none (P10.3)' },
  // MENU (bank 5, banks/ln_menu.inc): the board's menu register $0A, by constant; no OUT (C) or block-out site.
  ...['B5_MENUQ', 'B5_MENUGO'].map((label) => ({ listing: 'banks', label, count: 0, reason: 'the board menu register $0A (select $27, data $2F), by constant: MENU and BREAK on the app list', part: 'none (menu)' })),
  { listing: 'banks', label: 'SRC_DMA', count: 0, reason: 'the DMA registers $F1-$F3 (select $27, data $2F); the line store moves its tails and halves by place and address (DMA.md)', part: 'none (P6.1; the first and only user of the DMA)' },
];
const OUT_C = new Set([0x41, 0x49, 0x51, 0x59, 0x61, 0x69, 0x71, 0x79]), OUT_BLK = new Set([0xA3, 0xB3, 0xAB, 0xBB]);
export function checkR3(b, force) {
  const active = force || ACTIVE.r3, bad = [], allow = b.r3Allow ?? R3_ALLOW, used = allow.map(() => 0), runtime = allow.map(() => 0);
  const s = b.shim, inShim = (a) => s && a >= s.start && a <= s.end;
  const lists = [['home', 'HOME', b.homeLst ?? ''], ['exrom', 'EXROM', b.exromLst ?? ''], ...(b.bankLsts ?? []).map((t, i) => [`bank${i}`, `bank ${i}`, t])];
  let sitesA = 0, sitesB = 0;
  for (const [kind, name, text] of lists) {
    const lines = parseListing(text);
    let parent = '', prev = null;
    for (const l of lines) {
      if (l.label !== null && !l.constant && !l.label.startsWith('.')) parent = l.label;
      if (!l.isInstr) continue;
      const by = l.bytes, where = `${name} line ${l.line} (${HEX(l.addr)} ${l.src.slice(0, 30)})`;
      const idx = allow.findIndex((x) => x.listing === (kind.startsWith('bank') ? 'banks' : kind) && x.label === parent);
      const isOutN = (by[0] === 0xD3 && (by[1] === 0x27 || by[1] === 0x2F)), isLdC = (by[0] === 0x0E && (by[1] === 0x27 || by[1] === 0x2F)), isLdBC = (by[0] === 0x01 && (by[1] === 0x27 || by[1] === 0x2F));
      const slot0 = kind === 'home' && (l.addr < 0x2000 || inShim(l.addr));
      if (isOutN || isLdC || isLdBC) {
        sitesA++;
        if (!slot0 && idx < 0) bad.push(`${where}: writes or loads the register pair outside slot 0 and the shim (A)`);
        if (isOutN && by[1] === 0x27 && !slot0 && idx >= 0) {
          const p = prev, ok = p && p.bytes.length === 2 && p.bytes[0] === 0x3E && p.bytes[1] !== 0x32;
          if (!ok && ++runtime[idx] > (allow[idx].runtime ?? 0)) bad.push(`${where}: an allowance's out ($27),a is not directly preceded by ld a,n with n != $32`);
        }
      }
      const isOutC = by[0] === 0xED && (OUT_C.has(by[1]) || OUT_BLK.has(by[1]));
      if (isOutC && !slot0 && !(kind === 'home' && l.addr < 0x2000)) {
        sitesB++;
        if (idx < 0) bad.push(`${where}: OUT (C)/OUT block outside a named allowance (B)`); else used[idx]++;
      }
      prev = l;
    }
  }
  allow.forEach((x, i) => { if (runtime[i] < (x.runtime ?? 0)) bad.push(`allowance ${x.listing}:${x.label} expects ${x.runtime} computed out ($27),a, found ${runtime[i]}`); });
  allow.forEach((x, i) => { if (used[i] !== x.count) bad.push(`allowance ${x.listing}:${x.label} expects ${x.count} OUT (C)/block site(s), found ${used[i]}`); });
  return { name: 'R3 register pair', status: bad.length ? (active ? 'FAIL' : 'INFO') : 'PASS', detail: bad.length ? bad.slice(0, 3).join('; ') + (bad.length > 3 ? ` (+${bad.length - 3} more)` : '') + (active ? '' : ` (gate from ${ACTIVE_FROM.r3})`) : `register-pair writes only in slot 0 and the shim; ${sitesB} OUT (C)/block site(s) in ${allow.length} named allowances` };
}
export function runT0(b, { force = [] } = {}) {
  return [checkSizes(b), checkHeaders(b), checkCrc(b), checkListings(b), check0055(b, force.includes('no0055')), check1A45(b), checkWatched(b, force.includes('watched')),
    checkShimContainment(b, force.includes('shim')), checkShimWiring(b, force.includes('wiring')), checkCrossBank(b, force.includes('crossbank')), checkR3(b, force.includes('r3')), ...[['compilebank', checkCompileBank], ['compilefence', checkCompileFence], ['editorfence', checkEditorFence], ['namesfence', checkNamesBankFence], ['noexrom', checkNoExrom]].map(([k, f]) => { const r = f(b); return r.status === 'FAIL' && !(ACTIVE[k] || force.includes(k)) ? { ...r, status: 'INFO' } : r; }), checkRemoved(b, force.includes('removed')), checkRegistry(b)];
}
