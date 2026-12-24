// P6.2b t1:p62b-id-sites (docs/parts/P6.2b.md 6.1, stage A step 1): the census of every one-byte id and count site, scanned from the ASSEMBLED LISTINGS (as t2:p64-pointer-list). It freezes
//  (1) FROZEN: every use, by (listing, enclosing label, symbol), of the id and count symbols below: the compiler's 17 find/lookup call sites and the symbol-table routines, the run-time address routines,
//      the count cells (SYM_COUNTS, SYM_COUNTS_H, RT_NUM_COUNT, RT_STR_COUNT) and the block copies. A new use anywhere (stage B, P6.5, P6.6) fails this unit until the part's note classifies it;
//  (2) CALLEES: the callee map of review H1: for each narrow id-bearing handler the routines it calls directly (CALL / JP / JR to a label outside its own body, one level) with the region of the target
//      (slot 0 / HOME below $2000, or chunk 1 at $2000 and above) -- what a stage-B wide handler running in bank 0 may not call;
//  (3) the $FF array-id census (review L5): the lines of the array routines that compare an index with 255 or test the wrap of `inc a`; the unit pins their list.
// P62B_DUMP=1 prints the three tables for the note. Control: a planted extra use is seen.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';

const SYMS = ['CSYM_FIND_OR_CREATE', 'STRSYM_FIND_OR_CREATE', 'ARRSYM_GET', 'ARRSYM_LOOKUP', 'STRARRSYM_LOOKUP', 'SYM_FOC', 'SYM_ADD', 'SYM_FIND', 'SYM_TAKE_ID',
  'SYM_COUNTS', 'SYM_COUNTS_H', 'SESS_SAVE', 'SESS_SAVE_H', 'SYM_BLOCK_LEN', 'SESS_SAVE_OFS', 'SYM_ID_NEW', 'RT_NUM_COUNT', 'RT_STR_COUNT', 'EMIT_WIDE', 'EMIT_WARR', 'EMIT_PARAM_OP', 'HEAD_ADD', 'HEAD_ID',
  'PROC_PARAM_INDEX_TMP', 'FOR_LOOP_VAR_INDEX', 'CSTK_FRAME_LEN', 'VM_SYM_ADDR', 'VM_FLOAT_ADDR', 'VM_STR_ADDR', 'VM_FLOAT_PUSH_OPERAND', 'VM_PUSH_STR_RESULT', 'VM_STORE_VAR_BY_INDEX', 'STR_VAR', 'STR_LOC',
  'STR_STORE', 'ARR_B_LOCATOR', 'ACACHE_GET', 'VM_FIND_FOR', 'VM_CARVE_PTRS'];
const LISTINGS = ['out/build/home.lst', 'out/build/exrom.lst', ...Array.from({ length: 7 }, (_, i) => `out/build/banks/${i}/bank.lst`)];
const RE = new RegExp(`(?<![A-Za-z0-9_.])(${SYMS.join('|')})(?![A-Za-z0-9_])`, 'g');
const LINE = /^\s*\d+\+* ([0-9A-F]{4}) /;

export function scan(text) {
  const counts = new Map();
  let top = '', cur = '';
  for (const raw of text.split('\n')) {
    if (!LINE.test(raw)) continue;
    let src = raw.slice(24);
    const lab = /^([A-Za-z_.][A-Za-z0-9_.]*):/.exec(src);
    if (lab) { if (lab[1].startsWith('.')) cur = top + lab[1]; else { top = lab[1]; cur = top; } }
    const semi = src.indexOf(';'); if (semi >= 0) src = src.slice(0, semi);
    if (/\bequ\b/i.test(src) || /^\s*ASSERT\b/i.test(src)) continue;
    for (const m of src.matchAll(RE)) { const key = `${cur}|${m[1]}`; counts.set(key, (counts.get(key) ?? 0) + 1); }
  }
  return counts;
}

// the callee map: handler label -> its top-level body in home.lst (up to the next top-level label). D: = a label outside the body that a CALL / JP / JR / DJNZ names (with its region: HOME below $2000, chunk1 at $2000
// and above), F: = the body falls through into the next top-level label, GATE = an `rst $30`. C1: = every chunk-1 routine reachable from the handler through HOME routines (a HOME routine's own bodies are
// followed; a chunk-1 routine is a leaf of the walk): what a stage-B wide handler running in bank 0 (HOME below $2000 only is visible there) must not reach directly (review H1).
const HANDLERS = ['OP_LOAD_VAR', 'OP_STORE_VAR', 'OP_PUSH_I16', 'OP_STORE_STR_VAR', 'OP_FOR_INIT', 'OP_FOR_NEXT', 'OP_PARAM_BIND', 'OP_PARAM_UNBIND', 'OP_INPUT_NUM', 'OP_INPUT_STR', 'OP_ARR_LOAD', 'OP_ARR_STORE',
  'OP_STRARR_LOAD', 'OP_STRARR_STORE', 'ARR_OP_DIM', 'ARR_OP_DIM_STR', 'ARR_OP_LOADN', 'ARR_OP_STOREN', 'ARR_OP_DIMN'];
export function calleeMap(text, symMap) {
  const bodies = new Map(), order = [];
  let top = '';
  for (const raw of text.split('\n')) {
    if (!LINE.test(raw)) continue;
    let src = raw.slice(24);
    const lab = /^([A-Za-z_][A-Za-z0-9_]*):/.exec(src);
    if (lab) { top = lab[1]; if (!bodies.has(top)) { bodies.set(top, []); order.push(top); } }
    const semi = src.indexOf(';'); if (semi >= 0) src = src.slice(0, semi);
    if (top && src.trim() && !/^\s*(ASSERT|IF|IFDEF|ELSE|ENDIF|DS|DB|DW|ORG|INCLUDE|DEFINE|DUP|EDUP)\b/i.test(src.replace(/^[A-Za-z_.][A-Za-z0-9_.]*:/, ''))) bodies.get(top).push(src.replace(/^[A-Za-z_.][A-Za-z0-9_.]*:\s*/, ''));
  }
  const edges = (name) => {
    const body = bodies.get(name), set = new Set();
    for (const src of body) {
      const m = /^\s*(call|jp|jr|djnz)\s+(?:(?:nz|z|nc|c|po|pe|p|m),\s*)?([A-Za-z_][A-Za-z0-9_]*)\s*$/i.exec(src);
      if (m && m[2] !== name && bodies.has(m[2]) && !/^(nz|z|nc|c)$/i.test(m[2])) set.add(m[2]);
      if (/^\s*rst\s+\$?30\b/i.test(src)) set.add('GATE');
    }
    const last = body.filter((x) => /^\s*[a-z]/i.test(x)).slice(-1)[0] ?? '';
    if (!/^\s*(jp|jr)\s+[A-Za-z_.]|^\s*ret\s*$|^\s*jp\s+\(/i.test(last) && order.indexOf(name) + 1 < order.length) set.add('F:' + order[order.indexOf(name) + 1]);
    return set;
  };
  const out = {}, reach = new Set();
  Object.defineProperty(out, 'reach', { value: reach, enumerable: false });
  for (const h of HANDLERS) {
    if (!bodies.has(h)) { out[h] = ['(no such label in home.lst)']; continue; }
    const direct = new Set(), c1 = new Set(), seen = new Set([h]);
    const queue = [[h, true]];
    while (queue.length) {
      const [n, first] = queue.shift();
      for (const e of edges(n)) {
        const t = e.startsWith('F:') ? e.slice(2) : e;
        if (e === 'GATE') { if (first) direct.add('GATE'); continue; }
        const a = symMap.get(t);
        if (first) direct.add(`${e.startsWith('F:') ? 'F:' : ''}${t}@${a === undefined ? '?' : a < 0x2000 ? 'HOME' : 'chunk1'}`);
        if (a !== undefined && a >= 0x2000) { c1.add(t); continue; }
        if (!seen.has(t)) { seen.add(t); reach.add(t); queue.push([t, false]); }
      }
    }
    out[h] = ['D:' + [...direct].sort().join(' '), 'C1:' + [...c1].sort().join(' ')];
  }
  return out;
}

// the $FF census: array routines, lines with `cp $FF` / `cp 255` / `cp 0FFh` or an `inc a` directly followed by a zero test
const ARRAY_LABEL = /^(OP_ARR|OP_STRARR|ARR_|ACACHE_|OP_DIMN|ARR_OP)/;
export function ffCensus(text) {
  const hits = [];
  let top = '', prev = '';
  for (const raw of text.split('\n')) {
    if (!LINE.test(raw)) continue;
    let src = raw.slice(24);
    const lab = /^([A-Za-z_][A-Za-z0-9_]*):/.exec(src); if (lab) top = lab[1];
    const semi = src.indexOf(';'); if (semi >= 0) src = src.slice(0, semi);
    if (!ARRAY_LABEL.test(top)) { prev = ''; continue; }
    if (/\bcp\s+(\$FF|255|0FFh|0xFF)\b/i.test(src)) hits.push(`${top}: ${src.trim()}`);
    if (/\bjr\s+(z|nz)\b|\bjp\s+(z|nz)\b/i.test(src) && /\binc\s+a\b/i.test(prev)) hits.push(`${top}: inc a / ${src.trim()}`);
    prev = src.trim() ? src : prev;
  }
  return hits;
}


// S4 (size review, finding H1; it REPLACES D-W1's dynamic check, which was never built (code review L4)): the TRANSITIVE reach of every HOME routine that bank-0 code calls directly. Bank 0 runs in slot 1, so only HOME below $2000 is mapped: a direct callee, and everything it can reach by
// CALL / JP / JR / DJNZ or by falling through its end (RST edges are NOT followed: the slot-0 vectors $08/$10/$20/$28 are not labelled routines; code review L4: no direct callee uses them today, the planted-fault controls below keep the walk honest; the gate `rst $30` is a gate call by design), must stay below $2000 -- the only ways out are FARCALL (a gate call) and GATE_ERR (the error exit). EQU aliases are not routine ends.
// Returns the violations as text: "root -> ... -> target @addr".
const BANK0_OK = new Set(['FARCALL', 'GATE_ERR']);
export function bank0Reach(bank0Text, homeText, symMap) {
  const bodies = new Map(), order = [];
  let top = '';
  for (const raw of homeText.split('\n')) {
    if (!LINE.test(raw)) continue;
    let src = raw.slice(24);
    const lab = /^([A-Za-z_][A-Za-z0-9_]*):/.exec(src);
    const isEqu = /\bequ\b/i.test(src);
    if (lab && !isEqu) { top = lab[1]; if (!bodies.has(top)) { bodies.set(top, []); order.push(top); } }
    const semi = src.indexOf(';'); if (semi >= 0) src = src.slice(0, semi);
    if (isEqu) continue;
    if (top && src.trim() && !/^\s*(ASSERT|IF|IFDEF|ELSE|ENDIF|DS|DB|DW|ORG|INCLUDE|DEFINE|DUP|EDUP)\b/i.test(src.replace(/^[A-Za-z_.][A-Za-z0-9_.]*:/, ''))) bodies.get(top).push(src.replace(/^[A-Za-z_.][A-Za-z0-9_.]*:\s*/, ''));
  }
  const edge = (src) => /^\s*(call|jp|jr|djnz)\s+(?:(?:nz|z|nc|c|po|pe|p|m),\s*)?([A-Za-z_][A-Za-z0-9_]*)\s*$/i.exec(src)?.[2];
  const succ = (n) => {
    const body = bodies.get(n) ?? [], out = new Set();
    for (const src of body) { const t = edge(src); if (t && t !== n && !/^(nz|z|nc|c)$/i.test(t)) out.add(t); }
    const last = body.filter((x) => /^\s*[a-z]/i.test(x)).slice(-1)[0] ?? '';
    if (!/^\s*(jp|jr)\s+[A-Za-z_.(]|^\s*ret\s*$|^\s*jp\s+\(/i.test(last) && order.indexOf(n) + 1 < order.length) out.add(order[order.indexOf(n) + 1]);
    return out;
  };
  // the roots: names bank-0 code calls or jumps to that are HOME symbols (not defined in bank 0)
  const roots = new Set();
  for (const raw of bank0Text.split('\n')) {
    if (!LINE.test(raw)) continue;
    let src = raw.slice(24); const semi = src.indexOf(';'); if (semi >= 0) src = src.slice(0, semi);
    const t = edge(src.replace(/^[A-Za-z_.][A-Za-z0-9_.]*:\s*/, ''));
    if (t && symMap.has(t) && symMap.get(t) < 0x4000 && !new RegExp(`^${t}:`, 'm').test(bank0Text.split('\n').map((l) => l.slice(24)).join('\n'))) roots.add(t);
  }
  const viol = [];
  const slot1 = (a) => a >= 0x2000 && a < 0x4000;   // slot 1: what bank 0 hides (RAM and the lower slots are unaffected)
  const owner = (r) => { if (bodies.has(r)) return r; const a = symMap.get(r); let best = null; for (const b of bodies.keys()) { const x = symMap.get(b); if (x !== undefined && x <= a && (best === null || x > symMap.get(best))) best = b; } return best; };   // an EQU alias (VM_SYM_ADDR16 = VM_SYM_ADDR + 3) walks its routine
  for (const r0 of [...roots].sort()) {
    if (BANK0_OK.has(r0)) continue;
    const r = owner(r0);
    const seen = new Map([[r, null]]), queue = [r];
    if (slot1(symMap.get(r0) ?? 0)) { viol.push(`${r0} @${symMap.get(r0).toString(16)} (called directly)`); continue; }
    while (queue.length) {
      const n = queue.shift();
      for (const t of succ(n)) {
        const a = symMap.get(t);
        if (BANK0_OK.has(t) || seen.has(t) || a === undefined) continue;
        seen.set(t, n);
        if (slot1(a)) { const path = [t]; for (let x = n; x; x = seen.get(x)) path.unshift(x); viol.push(`${path.join(' -> ')} @${a.toString(16)}`); continue; }
        queue.push(t);
      }
    }
  }
  return { roots: [...roots].sort(), viol };
}

const FROZEN = {
  "home.lst|OP_PLAY.l|VM_STR_ADDR": 1,   // P12.4: PLAY copies each string; A = the string index popped from the operand stack (one byte, as at the other string-value uses), BC saved around the call
  // P12.5b size pick 6: SYM_ADD and SYM_TAKE_ID moved to bank 2 (banks/ln_symadd.inc); in bank 3 rom/exrom_v2_symtab.asm was a second-level include the scan does not read, so they were not listed before; the uses are unchanged
  "banks/2/bank.lst|SYM_ADD_X|SYM_COUNTS_H": 2,
  "banks/2/bank.lst|SYM_ADD_X|SYM_COUNTS": 1,
  "banks/2/bank.lst|SYM_ADD_X.done|SYM_ID_NEW": 1,
  "banks/2/bank.lst|SYM_TAKE_ID_X|SYM_COUNTS_H": 2,
  "banks/2/bank.lst|SYM_TAKE_ID_X|SYM_COUNTS": 2,
  "banks/2/bank.lst|SYM_TAKE_ID_X|SYM_ID_NEW": 2,
  "banks/2/bank.lst|SYM_TAKE_ID_X.carry|SYM_COUNTS_H": 2,
  "banks/2/bank.lst|SYM_RESET_X|SYM_COUNTS_H": 2,   // P12.5b size pick 4: SYM_RESET moved to bank 2 (banks/ln_compcold.inc). In bank 3 it sat in a second-level include, which this scan's line pattern does not read, so it was not listed before; the use is unchanged
  "banks/0/bank.lst|ARR_B_BIND.put|ARR_B_LOCATOR": 1,
  "banks/0/bank.lst|ARR_B_DIM.zeroed|ARR_B_LOCATOR": 1,
  "banks/0/bank.lst|ARR_B_FIND.sym|ARR_B_LOCATOR": 1,
  "banks/0/bank.lst|ARR_B_LOAD.hl|ARR_B_LOCATOR": 1,
  "banks/0/bank.lst|ARR_B_LOCATOR|ARR_B_LOCATOR": 1,
  "banks/0/bank.lst|ARR_B_OWN|ARR_B_LOCATOR": 1,
  "banks/0/bank.lst|W_ARR.sf|VM_FLOAT_ADDR": 1,
  "banks/0/bank.lst|W_STORE_N_CORE.f|VM_FLOAT_ADDR": 1,
  "banks/3/bank.lst|COMPILE_ARRAY_ASSIGN|ARRSYM_LOOKUP": 1,
  "banks/3/bank.lst|COMPILE_ASSIGN_CONTINUED.len_ok|CSYM_FIND_OR_CREATE": 1,
  "banks/3/bank.lst|COMPILE_ASSIGN_CONTINUED.wide_store|EMIT_WIDE": 1,
  "banks/3/bank.lst|COMPILE_DIMN|ARRSYM_LOOKUP": 1,
  "banks/3/bank.lst|COMPILE_FACTOR.peek|ARRSYM_LOOKUP": 1,
  "banks/3/bank.lst|COMPILE_FOR.emit_init|CSTK_FRAME_LEN": 1,
  "banks/3/bank.lst|COMPILE_FOR.emit_init|EMIT_WIDE": 1,
  "banks/3/bank.lst|COMPILE_FOR.emit_init|FOR_LOOP_VAR_INDEX": 1,
  "banks/3/bank.lst|COMPILE_FOR|CSTK_FRAME_LEN": 1,
  "banks/3/bank.lst|COMPILE_FOR|CSYM_FIND_OR_CREATE": 1,
  "banks/3/bank.lst|COMPILE_FOR|FOR_LOOP_VAR_INDEX": 1,
  "banks/3/bank.lst|COMPILE_IDENT_LOAD.len_ok|CSYM_FIND_OR_CREATE": 1,
  "banks/3/bank.lst|COMPILE_INPUT.num_len_ok|CSYM_FIND_OR_CREATE": 1,
  "banks/3/bank.lst|COMPILE_INPUT.str_len_ok|EMIT_WIDE": 1,
  "banks/3/bank.lst|COMPILE_INPUT.str_len_ok|STRSYM_FIND_OR_CREATE": 1,
  "banks/3/bank.lst|COMPILE_NEXT.bare|EMIT_WIDE": 1,
  "banks/3/bank.lst|COMPILE_NEXT.bare|FOR_LOOP_VAR_INDEX": 1,
  "banks/3/bank.lst|COMPILE_NEXT.have_var|CSTK_FRAME_LEN": 1,
  "banks/3/bank.lst|COMPILE_NEXT.have_var|CSYM_FIND_OR_CREATE": 1,
  "banks/3/bank.lst|COMPILE_NEXT.no_exits|CSTK_FRAME_LEN": 1,
  "banks/3/bank.lst|COMPILE_NEXT|CSTK_FRAME_LEN": 1,
  "banks/3/bank.lst|COMPILE_STRARR_ASSIGN|STRARRSYM_LOOKUP": 1,
  "banks/3/bank.lst|COMPILE_STR_ASSIGN_CONTINUED.wide_store|EMIT_WIDE": 1,
  "banks/3/bank.lst|COMPILE_STR_ASSIGN_CONTINUED|STRSYM_FIND_OR_CREATE": 1,
  "banks/3/bank.lst|COMPILE_STR_FACTOR.len_ok|STRSYM_FIND_OR_CREATE": 1,
  "banks/3/bank.lst|COMPILE_STR_FACTOR.plen_ok|STRARRSYM_LOOKUP": 1,
  "banks/3/bank.lst|COMPILE_STR_FACTOR.wide_str|EMIT_WIDE": 1,
  "banks/3/bank.lst|EMIT_ARRN_OPERAND|EMIT_WARR": 1,
  "banks/3/bank.lst|EMIT_ARR_OPERAND|EMIT_WARR": 1,
  "banks/3/bank.lst|EMIT_PARAM_OP.wide|EMIT_WIDE": 1,
  "banks/3/bank.lst|EMIT_PARAM_OP|EMIT_PARAM_OP": 1,
  "banks/3/bank.lst|EMIT_WARR|EMIT_WARR": 1,
  "banks/3/bank.lst|EMIT_WIDE|EMIT_WIDE": 1,
  "home.lst|ACACHE_GET|ACACHE_GET": 1,
  "home.lst|ARR_GEN1|ACACHE_GET": 1,
  "home.lst|ARR_LOADF|RT_NUM_COUNT": 1,
  "home.lst|ARR_LOADF|VM_FLOAT_ADDR": 1,
  "home.lst|ARR_MULTI|ACACHE_GET": 1,
  "home.lst|ARR_OP_DIMN|ACACHE_GET": 1,
  "home.lst|ARR_STOREF|VM_FLOAT_ADDR": 1,
  "home.lst|BUILTIN_FN_ABS.float|VM_FLOAT_ADDR": 1,
  "home.lst|BUILTIN_FN_ABS.have_sign|VM_FLOAT_PUSH_OPERAND": 1,
  "home.lst|BUILTIN_FN_CASE.done|VM_PUSH_STR_RESULT": 1,
  "home.lst|BUILTIN_FN_CASE|VM_STR_ADDR": 1,
  "home.lst|FW_QUOTE|VM_STR_ADDR": 1,
  "home.lst|OP_FILES|VM_STR_ADDR": 1,
  "home.lst|OP_FPRINT|VM_STR_ADDR": 1,
  "home.lst|BUILTIN_FN_OPEN|VM_STR_ADDR": 1,
  "home.lst|BUILTIN_FN_FLINE.e|VM_PUSH_STR_RESULT": 1,
  "home.lst|BUILTIN_FN_CHR|VM_PUSH_STR_RESULT": 1,
  "home.lst|BUILTIN_FN_CODE|VM_STR_ADDR": 1,
  "home.lst|BUILTIN_FN_INKEY|VM_PUSH_STR_RESULT": 1,
  "home.lst|BUILTIN_FN_INSTR|VM_STR_ADDR": 1,
  "home.lst|BUILTIN_FN_LEFT.left_done|VM_PUSH_STR_RESULT": 1,
  "home.lst|BUILTIN_FN_LEFT|VM_STR_ADDR": 1,
  "home.lst|BUILTIN_FN_LEN|VM_STR_ADDR": 1,
  "home.lst|BUILTIN_FN_MID.mid_done|VM_PUSH_STR_RESULT": 1,
  "home.lst|BUILTIN_FN_MID.mid_start_set|VM_STR_ADDR": 1,
  "home.lst|BUILTIN_FN_RIGHT.right_done|VM_PUSH_STR_RESULT": 1,
  "home.lst|BUILTIN_FN_RIGHT|VM_STR_ADDR": 1,
  "home.lst|BUILTIN_FN_SGN|VM_FLOAT_ADDR": 1,
  "home.lst|BUILTIN_FN_STR.str_done|VM_PUSH_STR_RESULT": 1,
  "home.lst|BUILTIN_FN_VAL|VM_STR_ADDR": 1,
  "home.lst|INPUT_STR_DONE.nb|RT_STR_COUNT": 1,
  "home.lst|OP_ADD_VAR_VAR.var|VM_SYM_ADDR": 1,
  "home.lst|OP_CMP_VAR_JMPZ|VM_SYM_ADDR": 1,
  "home.lst|OP_FOR_INIT.fresh|VM_STORE_VAR_BY_INDEX": 1,
  "home.lst|OP_FOR_INIT|VM_FIND_FOR": 1,
  "home.lst|OP_FOR_NEXT.calc_add|VM_FLOAT_PUSH_OPERAND": 1,
  "home.lst|OP_FOR_NEXT.calc_add|VM_STORE_VAR_BY_INDEX": 1,
  "home.lst|OP_FOR_NEXT.general|VM_FIND_FOR": 1,
  "home.lst|OP_FOR_NEXT|VM_SYM_ADDR": 1,
  "home.lst|OP_LOAD_VAR|VM_SYM_ADDR": 1,
  "home.lst|OP_PARAM_BIND|VM_FLOAT_ADDR": 1,
  "home.lst|OP_PARAM_BIND|VM_SYM_ADDR": 1,
  "home.lst|OP_PARAM_UNBIND|VM_FLOAT_ADDR": 1,
  "home.lst|OP_PARAM_UNBIND|VM_SYM_ADDR": 1,
  "home.lst|OP_STORE_STR_VAR|STR_STORE": 1,
  "home.lst|OP_STR_CONCAT|VM_STR_ADDR": 1,
  "home.lst|STRARR_STORE_V|VM_STR_ADDR": 1,
  "home.lst|STR_LOC|STR_LOC": 1,
  "home.lst|STR_STORE.copy|VM_STR_ADDR": 1,
  "home.lst|STR_STORE|STR_STORE": 1,
  "home.lst|STR_STORE|VM_STR_ADDR": 1,
  "home.lst|STR_TO_TEMP|RT_STR_COUNT": 1,
  "home.lst|STR_TO_TEMP|VM_STR_ADDR": 2,
  "home.lst|STR_VAR|STR_VAR": 1,
  "home.lst|V2_RUN_IMMEDIATE.session|SESS_SAVE": 1,
  "home.lst|V2_RUN_IMMEDIATE.session|SESS_SAVE_H": 1,
  "home.lst|V2_RUN_IMMEDIATE.session|SYM_BLOCK_LEN": 1,
  "home.lst|V2_RUN_IMMEDIATE.session|SYM_COUNTS": 1,
  "home.lst|V2_RUN_IMMEDIATE.session|SYM_COUNTS_H": 1,
  "home.lst|V2_SESSION_UNDO|SESS_SAVE_H": 1,
  "home.lst|V2_SESSION_UNDO|SYM_BLOCK_LEN": 1,
  "home.lst|V2_SESSION_UNDO|SYM_COUNTS_H": 1,
  "home.lst|VM_ADD_VAR|VM_SYM_ADDR": 1,
  "home.lst|VM_CARVE_PTRS|VM_CARVE_PTRS": 1,
  "home.lst|VM_CARVE_TABLES|VM_CARVE_PTRS": 1,
  "home.lst|VM_FIND_FOR|VM_FIND_FOR": 1,
  "home.lst|VM_FLOAT_ADDR|VM_FLOAT_ADDR": 1,
  "home.lst|VM_FLOAT_PUSH_FIRST|VM_FLOAT_PUSH_OPERAND": 1,
  "home.lst|VM_FLOAT_PUSH_OPERAND.is_float|VM_FLOAT_ADDR": 1,
  "home.lst|VM_FLOAT_PUSH_OPERAND|VM_FLOAT_PUSH_OPERAND": 1,
  "home.lst|VM_FLOAT_PUSH_TAGGED|VM_FLOAT_PUSH_OPERAND": 1,
  "home.lst|VM_FLOAT_STORE_RESULT|RT_NUM_COUNT": 1,
  "home.lst|VM_FLOAT_STORE_RESULT|VM_FLOAT_ADDR": 1,
  "home.lst|VM_FLOAT_TEST_ZERO.float|VM_FLOAT_ADDR": 1,
  "home.lst|VM_FOR_LOAD_VA|VM_SYM_ADDR": 1,
  "home.lst|VM_FOR_PAST.calc|VM_FLOAT_PUSH_OPERAND": 1,
  "home.lst|VM_FOR_POP5_AT.float|VM_FLOAT_ADDR": 1,
  "home.lst|VM_INPUT_STORE_N|VM_STORE_VAR_BY_INDEX": 1,
  "home.lst|VM_INPUT_STORE_S|STR_STORE": 1,
  "home.lst|VM_NUM_TO_TEXT.float|VM_FLOAT_ADDR": 1,
  "home.lst|VM_NUM_TO_TEXT.positive|VM_FLOAT_PUSH_OPERAND": 1,
  "home.lst|VM_NUM_TO_TEXT.push_positive|VM_FLOAT_PUSH_OPERAND": 1,
  "home.lst|VM_PUSH_STR_RESULT|VM_PUSH_STR_RESULT": 1,
  "home.lst|VM_STORE_VAR_BY_INDEX.float_store|VM_FLOAT_ADDR": 2,
  "home.lst|VM_STORE_VAR_BY_INDEX.float_store|VM_SYM_ADDR": 1,
  "home.lst|VM_STORE_VAR_BY_INDEX|VM_STORE_VAR_BY_INDEX": 1,
  "home.lst|VM_STORE_VAR_BY_INDEX|VM_SYM_ADDR": 1,
  "home.lst|VM_STORE_VAR_LOOP|VM_STORE_VAR_BY_INDEX": 1,
  "home.lst|VM_STR_ADDR_B|RT_STR_COUNT": 1,
  "home.lst|VM_STR_ADDR_B|STR_LOC": 1,
  "home.lst|VM_STR_ADDR_B|VM_STR_ADDR": 1,
  "home.lst|VM_STR_ADDR|RT_STR_COUNT": 1,
  "home.lst|VM_STR_ADDR|STR_VAR": 1,
  "home.lst|VM_STR_ADDR|VM_STR_ADDR": 1,
  "home.lst|VM_STR_ALLOC_TEMP|RT_STR_COUNT": 1,
  "home.lst|VM_STR_ALLOC_TEMP|VM_STR_ADDR": 1,
  "home.lst|VM_STR_POP_COMPARE|VM_STR_ADDR": 1,
  "home.lst|VM_SYM_ADDR|VM_SYM_ADDR": 1,
  "home.lst|VM_POP_ADDR.float|VM_FLOAT_ADDR": 1,   // P12.1/P12.2/OD21-e (step 7): renewed from P62B_DUMP=1; REPEAT, SELECT, one-line IF and INPUT a(i) use the compile stack and id routines
  "banks/3/bank.lst|COMPILE_INPUT.num_emit|EMIT_WIDE": 1,   // P12.1/P12.2/OD21-e (step 7): renewed from P62B_DUMP=1; REPEAT, SELECT, one-line IF and INPUT a(i) use the compile stack and id routines
  "banks/3/bank.lst|COMPILE_INPUT.array|ARRSYM_LOOKUP": 1,   // P12.1/P12.2/OD21-e (step 7): renewed from P62B_DUMP=1; REPEAT, SELECT, one-line IF and INPUT a(i) use the compile stack and id routines
  "banks/3/bank.lst|COMPILE_INPUT.arr_found|CSYM_FIND_OR_CREATE": 1,   // P12.1/P12.2/OD21-e (step 7): renewed from P62B_DUMP=1; REPEAT, SELECT, one-line IF and INPUT a(i) use the compile stack and id routines
  "banks/3/bank.lst|COMPILE_IF.oneline|CSTK_FRAME_LEN": 1,   // P12.1/P12.2/OD21-e (step 7): renewed from P62B_DUMP=1; REPEAT, SELECT, one-line IF and INPUT a(i) use the compile stack and id routines
  "banks/3/bank.lst|CSTK_KIND|CSTK_FRAME_LEN": 1,   // P12.1/P12.2/OD21-e (step 7): renewed from P62B_DUMP=1; REPEAT, SELECT, one-line IF and INPUT a(i) use the compile stack and id routines
  "banks/3/bank.lst|CSTK_OUT|CSTK_FRAME_LEN": 1,   // P12.1/P12.2/OD21-e (step 7): renewed from P62B_DUMP=1; REPEAT, SELECT, one-line IF and INPUT a(i) use the compile stack and id routines
  "banks/3/bank.lst|CSTK_CLOSE|CSTK_FRAME_LEN": 1,   // P12.1/P12.2/OD21-e (step 7): renewed from P62B_DUMP=1; REPEAT, SELECT, one-line IF and INPUT a(i) use the compile stack and id routines
  "banks/3/bank.lst|LOOP_NAME.ok|CSYM_FIND_OR_CREATE": 1,   // P12.1/P12.2/OD21-e (step 7): renewed from P62B_DUMP=1; REPEAT, SELECT, one-line IF and INPUT a(i) use the compile stack and id routines
  "banks/3/bank.lst|COMPILE_REPEAT|CSTK_FRAME_LEN": 1,   // P12.1/P12.2/OD21-e (step 7): renewed from P62B_DUMP=1; REPEAT, SELECT, one-line IF and INPUT a(i) use the compile stack and id routines
  "banks/3/bank.lst|SEL_REF|CSYM_FIND_OR_CREATE": 1,   // P12.1/P12.2/OD21-e (step 7): renewed from P62B_DUMP=1; REPEAT, SELECT, one-line IF and INPUT a(i) use the compile stack and id routines
  "banks/3/bank.lst|SEL_REF.wide|EMIT_WIDE": 1,   // P12.1/P12.2/OD21-e (step 7): renewed from P62B_DUMP=1; REPEAT, SELECT, one-line IF and INPUT a(i) use the compile stack and id routines
  "banks/3/bank.lst|CSTK_RESTORE|FOR_LOOP_VAR_INDEX": 1,   // P12.1/P12.2/OD21-e (step 7): renewed from P62B_DUMP=1; REPEAT, SELECT, one-line IF and INPUT a(i) use the compile stack and id routines
  "home.lst|VM_FF_OTHER|VM_FIND_FOR": 1,   // P12.3: renewed from P62B_DUMP=1; WHEN ERROR uses the compile stack and id routines; VM_FF_OTHER steps FOR over a T_WHEN
  "banks/3/bank.lst|WHEN_HIDDEN|CSYM_FIND_OR_CREATE": 1,   // P12.3: renewed from P62B_DUMP=1; WHEN ERROR uses the compile stack and id routines; VM_FF_OTHER steps FOR over a T_WHEN
  "banks/3/bank.lst|EMIT_STORE_ID.wide|EMIT_WIDE": 1,   // P12.3: renewed from P62B_DUMP=1; WHEN ERROR uses the compile stack and id routines; VM_FF_OTHER steps FOR over a T_WHEN
  "banks/3/bank.lst|COMPILE_WHEN|CSTK_FRAME_LEN": 1,   // P12.3: renewed from P62B_DUMP=1; WHEN ERROR uses the compile stack and id routines; VM_FF_OTHER steps FOR over a T_WHEN
  "banks/3/bank.lst|PROC_BODY|CSTK_FRAME_LEN": 1,   // P12.5: renewed from P62B_DUMP=1; the list head (LIST_FRAME, PARSE_HEAD, HEAD_*) replaces COMPILE_PROC / COMPILE_DEF_FN's one-parameter cells
    "banks/3/bank.lst|LIST_FRAME|PROC_PARAM_INDEX_TMP": 3,   // P12.5b S2: LIST_FRAME parks and restores the enclosing block (was PROC_BODY's park)
  "banks/3/bank.lst|COMPILER_INIT_COMMON|PROC_PARAM_INDEX_TMP": 1,   // P12.5b S2: 0 = no PROC body
  "banks/3/bank.lst|HEAD_ROLE|PROC_PARAM_INDEX_TMP": 1,   // P12.5b S3: DIM asks whether a name is a parameter or a local
  "banks/3/bank.lst|PARSE_HEAD.kind|SYM_FOC": 1,   // P12.5b S1: a head name's kind picks the symbol kind; the string bind; the signature
  "banks/3/bank.lst|EMIT_BINDS.sub|EMIT_WIDE": 1,   // P12.5b S1: a head name's kind picks the symbol kind; the string bind; the signature
  "banks/3/bank.lst|HEAD_DEFINE.sig|HEAD_ID": 1,   // P12.5b S1: a head name's kind picks the symbol kind; the string bind; the signature
  "banks/3/bank.lst|HEAD_DEFINE.done|PROC_PARAM_INDEX_TMP": 1,   // P12.5b S1: a head name's kind picks the symbol kind; the string bind; the signature
  "banks/3/bank.lst|PARSE_HEAD.err|PROC_PARAM_INDEX_TMP": 1,   // P12.5: renewed from P62B_DUMP=1; the list head (LIST_FRAME, PARSE_HEAD, HEAD_*) replaces COMPILE_PROC / COMPILE_DEF_FN's one-parameter cells
  "banks/3/bank.lst|HEAD_ADD|PROC_PARAM_INDEX_TMP": 1,   // P12.5: renewed from P62B_DUMP=1; the list head (LIST_FRAME, PARSE_HEAD, HEAD_*) replaces COMPILE_PROC / COMPILE_DEF_FN's one-parameter cells
  "banks/3/bank.lst|HEAD_ADD.store|PROC_PARAM_INDEX_TMP": 1,   // P12.5: renewed from P62B_DUMP=1; the list head (LIST_FRAME, PARSE_HEAD, HEAD_*) replaces COMPILE_PROC / COMPILE_DEF_FN's one-parameter cells
  "banks/3/bank.lst|HEAD_ID|PROC_PARAM_INDEX_TMP": 1,   // P12.5: renewed from P62B_DUMP=1; the list head (LIST_FRAME, PARSE_HEAD, HEAD_*) replaces COMPILE_PROC / COMPILE_DEF_FN's one-parameter cells
  "banks/3/bank.lst|EMIT_UNBINDS|PROC_PARAM_INDEX_TMP": 1,   // P12.5: renewed from P62B_DUMP=1; the list head (LIST_FRAME, PARSE_HEAD, HEAD_*) replaces COMPILE_PROC / COMPILE_DEF_FN's one-parameter cells
  "banks/3/bank.lst|EMIT_UNBINDS.loop|EMIT_PARAM_OP": 1,   // P12.5: renewed from P62B_DUMP=1; the list head (LIST_FRAME, PARSE_HEAD, HEAD_*) replaces COMPILE_PROC / COMPILE_DEF_FN's one-parameter cells
  "banks/3/bank.lst|HEAD_DEFINE|PROC_PARAM_INDEX_TMP": 1,   // P12.5: renewed from P62B_DUMP=1; the list head (LIST_FRAME, PARSE_HEAD, HEAD_*) replaces COMPILE_PROC / COMPILE_DEF_FN's one-parameter cells
  "banks/3/bank.lst|PARSE_HEAD.semi|PROC_PARAM_INDEX_TMP": 1,   // P12.5 locals
  "banks/3/bank.lst|EMIT_BINDS.bind|EMIT_PARAM_OP": 1,   // P12.5 locals
  "banks/3/bank.lst|EMIT_BINDS.loop|HEAD_ID": 1,   // P12.5 review L2: HEAD_ADD and HEAD_ID carry the id in BC, so their callers are watched
  "banks/3/bank.lst|EMIT_UNBINDS.loop|HEAD_ID": 1,   // P12.5 review L2: HEAD_ADD and HEAD_ID carry the id in BC, so their callers are watched
  "banks/3/bank.lst|HEAD_ADD|HEAD_ADD": 1,   // P12.5 review L2: HEAD_ADD and HEAD_ID carry the id in BC, so their callers are watched
  "banks/3/bank.lst|HEAD_ID|HEAD_ID": 1,   // P12.5 review L2: HEAD_ADD and HEAD_ID carry the id in BC, so their callers are watched
  "banks/0/bank.lst|W_VLOC|ARR_B_LOCATOR": 1,   // P12.5b S2: array parameters: DIM and a head share ARRSYM_GET; an array argument is looked up and pushed by id; opcode 125's array locator
  "banks/3/bank.lst|PARSE_HEAD.add|HEAD_ADD": 1,   // P12.5b S2: array parameters: DIM and a head share ARRSYM_GET; an array argument is looked up and pushed by id; opcode 125's array locator
  "banks/3/bank.lst|DIM_SYM|ARRSYM_GET": 1,   // P12.5b S2: array parameters: DIM and a head share ARRSYM_GET; an array argument is looked up and pushed by id; opcode 125's array locator
  "banks/3/bank.lst|HEAD_ARR|ARRSYM_GET": 1,   // P12.5b S2: array parameters: DIM and a head share ARRSYM_GET; an array argument is looked up and pushed by id; opcode 125's array locator
  "banks/3/bank.lst|ARG_ARRAY|ARRSYM_LOOKUP": 1,   // P12.5b S2: array parameters: DIM and a head share ARRSYM_GET; an array argument is looked up and pushed by id; opcode 125's array locator
  "banks/3/bank.lst|ARG_ARRAY.found|EMIT_WIDE": 1,   // P12.5b S2: array parameters: DIM and a head share ARRSYM_GET; an array argument is looked up and pushed by id; opcode 125's array locator
};
// P6.2b stage B (as built): bank 0 gained ARR_B_LOAD.hl (the wide scratch-entry entry), W_ARR.sf / W_STORE_N_CORE.f (float address by id16: VM_FLOAT_ADDR+3); HOME lost VM_CARVE_PTRS / VM_INIT_SESSION
// bodies to bank 0 (stubs now: W_CARVE / W_SESSION read the counts) and gained the INPUT store stubs; COMPILE_NEXT.one_pop is the second FOR_POP of a wide NEXT (S2).
// P12.7 (user windows): VM_ADVANCE_OUTPUT_ROW calls VM_SCROLL_NL (chunk 1) in place of GFX_SCROLL_OUTPUT_UP, so OP_INPUT_STR's C1 list gains it; OP_INPUT_STR does not run in bank 0
// P12.1 (OD21-f, step 7): OP_INPUT_NUM and OP_INPUT_STR gain the call to VM_INPUT_BACK (HOME, DELETE in INPUT); the rest is unchanged
// P12.3: the narrow handlers gained their chunk-1 tag-4 slow paths (FOR_DROP, VM_FF_OTHER, VM_CSU_OTHER) and BIND its id tail (VM_PARAM_ID); bank 0 has wide walkers of its own and calls none of them
const FROZEN_CALLEES = {
  "OP_LOAD_VAR": [
    "D:VM_PUSH@HOME VM_SYM_ADDR@HOME",
    "C1:VM_ERR_COMMON"
  ],
  "OP_STORE_VAR": [
    "D:F:VM_STORE_VAR_LOOP@HOME",
    "C1:"
  ],
  "OP_PUSH_I16": [
    "D:PUSH_INT_CONTINUE@HOME",
    "C1:VM_ERR_COMMON"
  ],
  "OP_STORE_STR_VAR": [
    "D:STR_STORE@chunk1",
    "C1:STR_STORE"
  ],
  "OP_FOR_INIT": [
    "D:FOR_DROP@chunk1 OP_JMP@HOME SPILL_FOR@chunk1 VM_CS_ALLOC@HOME VM_FIND_FOR@HOME VM_FOR_PAST@HOME VM_FOR_POP5_AT@HOME VM_FOR_VAR@HOME VM_SKIP3@HOME VM_STORE_VAR_BY_INDEX@HOME",
    "C1:CALC_INT_TO_FP CALC_SP_TO_NEXT_FREE_PTR FOR_DROP SPILL_FOR VM_ERR_COMMON VM_FF_OTHER VM_JMP3"
  ],
  "OP_FOR_NEXT": [
    "D:MATH_COMPARE16@HOME VM_CALC_ADD_STUB@HOME VM_ERR_CALL_STACK_UNDERFLOW@chunk1 VM_FIND_FOR@HOME VM_FLOAT_PUSH_OPERAND@HOME VM_FLOAT_PUSH_RAW@HOME VM_FLOAT_STORE_RESULT@HOME VM_FN_FAR@chunk1 VM_FN_NEAR@chunk1 VM_FOR_LOAD_VA@HOME VM_FOR_PAST@HOME VM_FOR_VAR@HOME VM_STORE_VAR_BY_INDEX@HOME VM_SYM_ADDR@HOME",
    "C1:CALC_INT_TO_FP CALC_SP_TO_NEXT_FREE_PTR VM_ERR_CALL_STACK_UNDERFLOW VM_ERR_COMMON VM_ERR_STACK_OVERFLOW VM_FF_OTHER VM_FN_FAR VM_FN_NEAR"
  ],
  "OP_PARAM_BIND": [
    "D:VM_FLOAT_ADDR@HOME VM_PARAM_SAVE_PUSH@HOME VM_STORE_VAR_LOOP@HOME VM_SYM_ADDR@HOME",
    "C1:SPILL_PSP VM_PARAM_ID"
  ],
  "OP_PARAM_UNBIND": [
    "D:ARR_REMAP_A@HOME F:ARR_RESET@HOME VM_ERR_ARRAY_BOUNDS@chunk1 VM_FLOAT_ADDR@HOME VM_PARAM_SAVE_POP@HOME VM_SYM_ADDR@HOME",
    "C1:VM_CSU_OTHER VM_ERR_ARRAY_BOUNDS VM_ERR_CALL_STACK_UNDERFLOW"
  ],
  "OP_INPUT_NUM": [
    "D:IO_READ_KEY@HOME NUM_PARSE_CALC@HOME NUM_PUSH_CALC@HOME VM_COMPUTE_PRINT_ATTR@HOME VM_INPUT_BACK@HOME VM_INPUT_STORE_N@HOME",
    "C1:CALC_FP_TO_INT CALC_INT_TO_FP VM_ERR_COMMON VM_ERR_STACK_OVERFLOW"
  ],
  "OP_INPUT_STR": [
    "D:INPUT_STR_DONE@chunk1 IO_READ_KEY@HOME VM_ADVANCE_OUTPUT_ROW@HOME VM_COMPUTE_PRINT_ATTR@HOME VM_INPUT_BACK@HOME VM_STR_ALLOC_TEMP@HOME",
    "C1:INPUT_STR_DONE STR_VAR VM_ERR_STACK_OVERFLOW VM_SCROLL_NL"
  ],
  "OP_ARR_LOAD": [
    "D:ARR_LOAD1@HOME VM_ERR_ARRAY_TYPE@chunk1",
    "C1:ARR_GEN1 ARR_LOADF ARR_LOADF_SMALL VM_ERR_ARRAY_BOUNDS VM_ERR_ARRAY_TYPE VM_ERR_COMMON"
  ],
  "OP_ARR_STORE": [
    "D:ARR_GEN_STORE@HOME ARR_REMAP_A@HOME ARR_STOREI@HOME ARR_STORE_NONINT@chunk1 VM_ERR_ARRAY_BOUNDS@chunk1 VM_ERR_ARRAY_TYPE@chunk1",
    "C1:ARR_GEN1 ARR_STORE_NONINT VM_ERR_ARRAY_BOUNDS VM_ERR_ARRAY_TYPE"
  ],
  "OP_STRARR_LOAD": [
    "D:ARR_SELEM@HOME PUSH_STR_CONTINUE@HOME VM_ERR_ARRAY_TYPE@chunk1 VM_STR_ALLOC_TEMP@HOME",
    "C1:ARR_GEN1 STR_VAR VM_ERR_ARRAY_BOUNDS VM_ERR_ARRAY_TYPE VM_ERR_STACK_OVERFLOW"
  ],
  "OP_STRARR_STORE": [
    "D:STRARR_STORE_V@chunk1",
    "C1:STRARR_STORE_V"
  ],
  "ARR_OP_DIM": [
    "D:ARR_DIM@chunk1",
    "C1:ARR_DIM"
  ],
  "ARR_OP_DIM_STR": [
    "D:F:ARR_DIM@chunk1",
    "C1:ARR_DIM"
  ],
  "ARR_OP_LOADN": [
    "D:ARR_MULTI@chunk1",
    "C1:ARR_MULTI"
  ],
  "ARR_OP_STOREN": [
    "D:ARR_MULTI@chunk1 ARR_STOREF@chunk1 VM_ERR_ARRAY_TYPE@chunk1",
    "C1:ARR_MULTI ARR_STOREF VM_ERR_ARRAY_TYPE"
  ],
  "ARR_OP_DIMN": [
    "D:ACACHE_GET@HOME PUSH_INT_CONTINUE@HOME",
    "C1:VM_ERR_ARRAY_BOUNDS VM_ERR_COMMON"
  ]
};
// stage B: VM_ERR_STACK_OVERFLOW now lies in slot 0 (the region walk ends at VM_ERR_COMMON, chunk 1); OP_INPUT_NUM calls VM_INPUT_STORE_N (the wide-target test).
const FROZEN_FF = [];

const parseSym = (t) => { const m = new Map(); for (const l of t.split('\n')) { const x = /^([A-Za-z_][A-Za-z0-9_.]*):\s*EQU\s+0x([0-9A-Fa-f]+)/.exec(l); if (x && !m.has(x[1])) m.set(x[1], parseInt(x[2], 16)); } return m; };

export default async function run(ctx) {
  const bad = [], got = {};
  for (const f of LISTINGS) for (const [k, n] of scan(Buffer.from(ctx.file(f)).toString('latin1'))) got[`${f.replace('out/build/', '')}|${k}`] = n;
  const home = Buffer.from(ctx.file('out/build/home.lst')).toString('latin1'), symMap = parseSym(Buffer.from(ctx.file('out/build/home.sym')).toString('latin1'));
  const callees = calleeMap(home, symMap);
  // OD20 step 1 (review M3): every HOME routine that bank-0 code can reach directly ENDS below $2000 (its end = the next top-level symbol), so none is cut by the slot-1 boundary
  { const starts = [...symMap.entries()].filter(([n]) => !n.includes('.')).map(([, a]) => a).sort((x, y) => x - y);
    for (const t of callees.reach) { const a = symMap.get(t); if (a === undefined || a >= 0x2000) continue; const end = starts.find((x) => x > a) ?? 0x4000; if (end > 0x2000) bad.push(`HOME routine ${t} (${a.toString(16)}) ends at $${end.toString(16)}, past $2000: a bank-0 caller would run bank-0 bytes`); } }
  // S4: the transitive reach of every direct HOME callee of bank 0 (the review's H1): no path leaves slot 0 but through FARCALL or GATE_ERR
  const b0 = Buffer.from(ctx.file('out/build/banks/0/bank.lst')).toString('latin1'), br = bank0Reach(b0, home, symMap);
  if (!process.env.P62B_DUMP) for (const v of br.viol) bad.push(`bank 0 reaches chunk 1 / bank-0 bytes: ${v}`);
  if (br.roots.length < 8) bad.push(`only ${br.roots.length} direct HOME callees of bank 0 found (the scan is broken)`);
  const ff = [...new Set(LISTINGS.flatMap((f) => ffCensus(Buffer.from(ctx.file(f)).toString('latin1')).map((h) => `${f.replace('out/build/', '')}|${h}`)))].sort();
  if (process.env.P62B_DUMP) { console.log('FROZEN=' + JSON.stringify(got)); console.log('CALLEES=' + JSON.stringify(callees)); console.log('FF=' + JSON.stringify(ff)); return { pass: true, detail: 'dumped' }; }
  const keys = new Set([...Object.keys(got), ...Object.keys(FROZEN)]);
  for (const k of [...keys].sort()) if ((got[k] ?? 0) !== (FROZEN[k] ?? 0)) bad.push(`${k}: ${got[k] ?? 0} use(s), frozen ${FROZEN[k] ?? 0}`);
  for (const h of HANDLERS) if (JSON.stringify(callees[h]) !== JSON.stringify(FROZEN_CALLEES[h])) bad.push(`callees of ${h}: ${JSON.stringify(callees[h])}, frozen ${JSON.stringify(FROZEN_CALLEES[h])}`);
  if (JSON.stringify(ff) !== JSON.stringify(FROZEN_FF)) bad.push(`$FF census: ${JSON.stringify(ff)}, frozen ${JSON.stringify(FROZEN_FF)}`);
  // control: a planted extra use of RT_NUM_COUNT in VM_CARVE_PTRS is seen; a planted extra call in a handler is seen
  { const lines = home.split('\n'), at = lines.findIndex((l) => /^\s*\d+\+* [0-9A-F]{4}\s+VM_CARVE_PTRS:/.test(l));
    if (at < 0) bad.push('control: VM_CARVE_PTRS not found in home.lst');
    else { const planted = [...lines.slice(0, at + 1), '  99999+ 0000 00                  ld   a, (RT_NUM_COUNT)', ...lines.slice(at + 1)].join('\n');
      if (scan(planted).get('VM_CARVE_PTRS|RT_NUM_COUNT') !== (scan(home).get('VM_CARVE_PTRS|RT_NUM_COUNT') ?? 0) + 1) bad.push('control: a planted extra use of RT_NUM_COUNT was not seen'); }
    const h2 = lines.findIndex((l) => /^\s*\d+\+* [0-9A-F]{4}\s+OP_LOAD_VAR:/.test(l));
    if (h2 < 0) bad.push('control: OP_LOAD_VAR not found');
    else { const planted = [...lines.slice(0, h2 + 1), '  99999+ 0000 00                  call STR_VAR', ...lines.slice(h2 + 1)].join('\n');
      if (!(calleeMap(planted, symMap).OP_LOAD_VAR ?? []).join(' ').includes('STR_VAR@chunk1')) bad.push('control: a planted call of STR_VAR in OP_LOAD_VAR was not seen'); } }
  // planted fault: a bank-0 call of a routine whose tail jumps into chunk 1 is seen (VM_ERR_STACK_OVERFLOW is chunk 1)
  { const planted = b0 + '\n  99999+ 0000 00                  call VM_ERR_STACK_OVERFLOW\n';
    if (symMap.has('VM_ERR_STACK_OVERFLOW') && symMap.get('VM_ERR_STACK_OVERFLOW') >= 0x2000 && bank0Reach(planted, home, symMap).viol.length <= br.viol.length) bad.push('control: a planted bank-0 call into chunk 1 was not seen');
    // and a planted jump inside a HOME routine that bank 0 calls
    const lines = home.split('\n'), r0 = br.roots.find((r) => symMap.get(r) < 0x2000), at = lines.findIndex((l) => new RegExp(`^\\s*\\d+\\+* [0-9A-F]{4}\\s+${r0}:`).test(l));
    if (at >= 0) { const hp = [...lines.slice(0, at + 1), '  99999+ 0000 00                  jp VM_ERR_STACK_OVERFLOW', ...lines.slice(at + 1)].join('\n');
      if (bank0Reach(b0, hp, symMap).viol.length <= br.viol.length) bad.push(`control: a planted jump into chunk 1 inside ${r0} was not seen`); } }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `${br.roots.length} direct HOME callees of bank 0 reach nothing at or above $2000 but through FARCALL / GATE_ERR; ${Object.keys(FROZEN).length} (listing, label, symbol) groups of ${SYMS.length} id/count symbols, the callee map of ${HANDLERS.length} handlers and ${FROZEN_FF.length} $FF-compare line(s) equal the frozen census; planted extras are seen` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p62b-id-sites');
