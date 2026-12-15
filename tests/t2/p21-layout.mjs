// P2.1: the layout the part promises (replaces p1-leapnext-diff-from-leap, which fails by construction once code is removed). Builds no machine.
// Each check says which part updates or retires it (plan review finding 2):
//   (1) the build adds only SHIM_* names                                   P4.4 adds B3_* (the compile bank's entry table), BANK_COMPILE, NUM_PARSE_GUARD and HOME_RET;                                   P2.2 adds its gate's names; P2.3 the registry's (from tools/names.json) and ten fixed ones; P2.4 the storage driver's seven FS_ names and LN_FRAMES; P2.5 five FS_ cells, two FS_E_ entries, the LN_ aliases of the program store and buffers, and the V2_FILE_ names; P3.1 the text driver's CH_/CR_/B4_E_/TXT_ names, CHIP_ERR_RESET, GFX_CLS_ATTR, GFX_STATUS_BAR, GFX_CELL_DEFAULT and their KTAB names, and the new locals of GFX_PRINT_STRING(_ATTR) and GFX_PUTCHAR_BOLD
//   (2) RETIRED by P4.2: it compared every RAM-range symbol with Leap's value; the cells moved on purpose (t2:p42-layout `checkMoves` takes it over: every symbol shared with Leap that lay in a moved cluster moved by that cluster's delta)
//   (3) pinned addresses: V2_COLD_START $0100, MATH_UMUL16 $0CD5, VM_CALL_INDIRECT $2008, SHIM_START $3EF2; every surviving Leap symbol in $0CD5-$2009 has Leap's value (so $13CD and $1A45 stay)   kept while the pins exist
//   (4) HOME $0040-$00FF is $FF except $0055 = V2_KTAB_MAGIC (data); $FF runs of at least 170 / 140 (P3.1) / 29 (P3.2; was 312) / 893 (P3.5; was 934) B end at $00FF / $0CD4 / $1012 / SHIM_START-1, and SHIM_END+1 to $3FFF is $FF (P2.3: the shim grew; the code uses SHIM_END)   P2.2 (room 1) and P3.1 lower their numbers in their notes: P3.1 puts the whole text driver in room 2 (the old text bodies left graphics.asm), so room 2's minimum is 240 B and room 3 stays 312 B free for P3.2
//   (5) VM_OP_TABLE: same address; for every slot but 34 a name of Leap's target is among the build's names at the build's target; slot 34 = VM_ERR_ILLEGAL_OPCODE   kept; a part that adds an opcode lists it here
//   P3.4: allowed names BUILTIN_FN_PIXEL, BUILTIN_FN_PQ (the POINT/PIXEL pop-and-ask helper, above $2009 like the table) and the PX_* RAM cells of ln_text.inc; OP_PLOT/OP_LINE are padded in place (46 and 45 B) so every pin below is unchanged.
//   P5.2: allowed names ARR_* (the array module, its cells and the bank 0 entries), ACACHE_* (the descriptor cache), DS_NEXT and four new locals of OP_ARR_STORE and OP_STRARR_STORE
//   P3.3 (plan review H2): allowed names VM_OP_EXT, VM_OP_TABLE2, VM_OP_EXT_COUNT, VM_POP8, VM_SETX, VM_PRINT_WIDE, VM_AT_COL, VM_AT_ROW, VM_ERR_MODE, OP_MODE, OP_PALETTE, OP_INK_X, OP_PAPER_X, B5_*, the new TXT_*/B4_E_* (their own prefixes) and the registry's TOK_KW_ of the built MODE/PALETTE; every pin of (3) and (5) is unchanged (OP_INK, OP_PAPER, OP_AT, OP_TAB keep their size and labels), the run below the shim (4) stays at 934 B or more
//   (6) RETIRED by P4.4 step 3 (the EXROM entry slots are gone, owner ruling Q6); (5) then names ARR_OP_DIM / ARR_OP_DIM_STR for slots 63 and 64
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const built = ctx.images('build'), leap = ctx.images('leap');
  ctx.noMachine([built, leap]);
  const L = ctx.syms('exrom', 'home'), B = ctx.syms('build-exrom', 'build-home'), problems = [], facts = [];
  const namesAt = (M) => { const r = new Map(); for (const [n, v] of M) { if (!r.has(v)) r.set(v, new Set()); r.get(v).add(n); } return r; };
  const LA = namesAt(L), BA = namesAt(B);
  const sameTarget = (lt, bt) => [...(LA.get(lt) ?? [])].some((n) => (BA.get(bt) ?? new Set()).has(n));
  const hex = (v) => '$' + v.toString(16).toUpperCase();
  // (1)
  // P2.3: the registry's names (tools/names.json: TOK_KW_/FNI_/OPC_ of the reserved words and opcodes) and ten fixed names
  const reg = JSON.parse(Buffer.from(ctx.file('tools/names.json')).toString('utf8')), allowed = new Set(['BANK_NAMES', 'NAME_KW_ADDR', 'NAME_FN_ADDR', 'NOT_YET_CODE', 'TOK_NEW_FIRST', 'BANKS_NEEDED', 'OPC_POOL_FIRST', 'LEX_NOT_YET', 'COMPILE_STATEMENT_LIST.not_new', 'V2_MSG_NOTYET', 'V2_SHELL_ENTRY', 'V2_SHOW_MESSAGE.draw', 'V2_SHOW_MESSAGE.wait', 'V2_MSG_LINE', 'B4_ERRVIEW', 'B4_ERRLINE', 'B4_ERRLINE.next', 'B4_ERRLINE.len', 'B4_ERRLINE.build', 'B4_MSG_CHR', 'B4_MSG_CHR.wide', 'V2_EDIT_IS_BLANK', 'V2_EDIT_IS_BLANK.sp', 'V2_INDENT_N', 'V2_INDENT_OFF', 'V2_INDENT_OFF.lead', 'V2_INDENT_OFF.led', 'V2_INDENT_OFF.down', 'V2_INDENT_ON', 'V2_INDENT_ON.len', 'V2_INDENT_ON.got', 'V2_INDENT_ON.fill', 'V2_LOAD_EDIT.last', 'V2_LOAD_EDIT.indent', 'V2_LOAD_EDIT.sp', 'V2_LOAD_EDIT.done', 'B4_ED_EMPTY', 'B4_ED_EMPTY.n']);   // P4.4-2: the cold start's end in HOME chunk 1 (was the EXROM entry)
  for (const r of reg.rows) allowed.add(r.cls === 'KW' ? r.sym : `FNI_${r.name}`);   // P3.3: a built NY word keeps its TOK_KW_ name (the EQU moves from ln_names.inc to the compiler source)
  for (const o of reg.opcodes) allowed.add(`OPC_${o.name}`);
  const extra = [...B.keys()].filter((n) => !L.has(n) && !n.startsWith('SHIM_') && !/^(MGR_|MAP_DATA$|GATE_|FARCALL|CTX_BANK$|RAM_[A-Z0-9_]+$|SYSVARS_(BASE|END|SIZE)$|UDG_(RUN_END|RESERVED_END)$|MACHINE_STACK_FLOOR$|CHIP_ERR_RESET|CHIP_IDLE(\.w)?$|VIEW_(IN|OUT)(\.\w+)?$|MAP_STOCK3$|VIEW_RESHOW$|OP_POKE_V$|B3_|BANK_COMPILE$|NUM_PARSE_GUARD(\.ovf)?$|HOME_RET$|FS_(OWN|WR|H|G|T0|E_UNWIND|E_RESET|E_FILE|E_PARSE|KIND|VOLN|CSTART|CLEN|TOUCH)$|LN_|V2_FILE_|MAP_(S|P)[234]$|MAP_POOL$|WIN_(SH|POOL_LO|POOL_HI|CODE|FIT|BOOT|RESHOW|HALT|LIVE|CODE_LIVE)\w*$|ARR2_LIMIT$|CH_(SEL|DAT)$|NK_|KEY_(F[1-5]|EDIT|HOME|END|PAGE_UP|PAGE_DOWN|DELETE_FWD)$|KQ_(R|W|BUF|LEN)$|HIST_(LEN|POS|BUF|SIZE)$|V2_ED_(QUOTE|INK)$|V2_SCR_(OK|TOP|ROW|D|NEXT|WAS)$|UNDO_(OK|INDEX|REC|MAX|ON)$|DEF_(INDEX|NAME|LEN)$|KEY_(UNDO|DEF)$|EDIR_UNDO$|V2_NAV_UNDO(_FULL)?(\.\w+)?$|LM_(PTR|START|OK|NOTE(\.\w+)?)$|V2_ERR_CURSOR$|B3_ERRLINE(\.\w+)?$|V2_(REC_(RUN|LIST|NEW|IMM)|HIST_REC|POLL)$|LOW_FONT$|B5_|BUILTIN_FN_(PIXEL|PQ)$|VM_(PUSH_PAGE|POP_PAGE)$|VM_(PUSH\.store|POP\.read|TEMP_PICK\.entry)$|RUN_(BASE|TOP)$|RT_(BOT|LIMIT)$|PX_(X0|Y0|X1|Y1|X|Y|ATT|OV|CL|XMAX|YMAX|BOX)$|VM_(OP_EXT|OP_TABLE2|OP_EXT_COUNT|POP8|SETX|PRINT_WIDE|AT_COL|AT_ROW|ERR_MODE)$|OP_(MODE|PALETTE|INK_X|PAPER_X)$|OP_MODE\.go$|VM_SETX\.set$|COMPILE_(MODE|PALETTE|ARGS|NARG|4ARGS|CIRCLE|FILL|BLOCK|FRAME|INVERT|CPLOT|COPY)(\.\w+)?$|COMPILE_STATEMENT_LIST\.(mode|palette|circle|fill|block|frame|invert|cplot|copy)$|OP_(CIRCLE|FILL|BLOCK|FRAME|INVERT|CPLOT|COPY_BOX)(\.\w+)?$|ARR_(BYTES|DESC|DESC_DATA_OFF|DESC_COUNT_OFF|DIM|DIM\.pop|E_DIM|E_FREE|E_LOAD|ENT|FREE|ID|LIN|LOAD1|LOAD1\.mapped|MA|MUL|MUL\.(bit|next)|MULTI|MULTI\.(at|done|sub)|N|OP_DIM|OP_DIM_STR|OP_DIMN|OP_LOADN|OP_STOREN|REMAP_A|RESET|RESET\.(cells|empty|order)|SELEM|STRIDE|ELEMADDR|ELEMADDR\.(offset|width)|GEN1|GEN_LOAD|GEN_STORE|GEN_STR)$|ACACHE_\w+(\.\w+)?$|DS_NEXT$|BUILTIN_FN_CASE(\.(loop|copy|done))?$|OP_ARR_STORE\.mapped$|OP_STRARR_STORE\.(done|len_ok)$|GFX5_\w+|S5_\w+|F5_\w+|CR_|B4_E_|TXT_|GFX_(CLS_ATTR|STATUS_BAR|CELL_DEFAULT)$|GFX_PRINT_STRING\.l$|GFX_PRINT_STRING_ATTR\.off$|GFX_PUTCHAR_BOLD\.out$|KTAB_GFX_(CLS_ATTR|STATUS_BAR|CELL_DEFAULT)$)/.test(n) && !allowed.has(n));
  if (extra.length) problems.push(`(1) ${extra.length} name(s) added besides SHIM_*, e.g. ${extra[0]}`);
  // (2) RETIRED by P4.2 (the first part that moves RAM): every fixed RAM cell now has the value the layout file src/include/ln_ram.inc gives it; t2:p42-layout checks the layout itself (regions, overlaps, alignments, keep-clear spans) and the moves against Leap's symbols.
  const nram = 0;
  // (3)
  for (const [n, v] of [['V2_COLD_START', 0x0100], ['MATH_UMUL16', 0x0CD5], ['VM_CALL_INDIRECT', 0x2008], ['SHIM_START', 0x3EF2]]) if (B.get(n) !== v) problems.push(`(3) ${n} is ${B.has(n) ? hex(B.get(n)) : 'missing'}, expected ${hex(v)}`);
  let npin = 0;
  for (const [n, v] of L) if (v >= 0x0CD5 && v <= 0x2009 && B.has(n) && n !== 'V2_CODE_SIZE') { npin++; if (B.get(n) !== v) problems.push(`(3) ${n}: Leap ${hex(v)}, build ${hex(B.get(n))}`); }
  // (4)
  const H = built.home, runEnd = (end) => { let s = end; while (s >= 0 && H[s] === 0xFF) s--; return end - s; };
  for (let a = 0x40; a <= 0xFF; a++) if (a !== 0x55 && !(a >= B.get('GATE_START') && a < B.get('GATE_END')) && H[a] !== 0xFF) { problems.push(`(4) HOME ${hex(a)} is ${hex(H[a])}, not $FF`); break; }
  if (H[0x55] !== B.get('V2_KTAB_MAGIC') || B.get('V2_KTAB_MAGIC_ADDR') !== 0x55) problems.push(`(4) $0055 is ${hex(H[0x55])}, V2_KTAB_MAGIC ${hex(B.get('V2_KTAB_MAGIC') ?? -1)} at ${hex(B.get('V2_KTAB_MAGIC_ADDR') ?? -1)}`);
  for (const [what, end, min] of [['room 1 after the gate', 0xFF, 0x100 - B.get('GATE_END')], ['room 2', 0x0CD4, 140], ['room 3', 0x1012, 29], ['the run below the shim', B.get('SHIM_START') - 1, 893]]) if (runEnd(end) < min) problems.push(`(4) ${what}: the $FF run ending at ${hex(end)} is ${runEnd(end)} B, expected at least ${min}`);
  for (let a = B.get('SHIM_END') + 1; a <= 0x3FFF; a++) if (H[a] !== 0xFF) { problems.push(`(4) HOME ${hex(a)} is not $FF`); break; }
  // (5)
  const word = (img, a) => img[a] | (img[a + 1] << 8), LT = L.get('VM_OP_TABLE'), BT = B.get('VM_OP_TABLE');
  if (LT !== BT) problems.push(`(5) VM_OP_TABLE moved: Leap ${hex(LT)}, build ${hex(BT)}`);
  for (let i = 0; i < 78; i++) {
    const lt = word(leap.home, LT + 2 * i), bt = word(H, BT + 2 * i);
    if (i === 63 || i === 64) { const want = B.get(i === 63 ? 'ARR_OP_DIM' : 'ARR_OP_DIM_STR'); if (bt !== want) problems.push(`(5) slot ${i} is ${hex(bt)}, not the array service's ARR_OP_DIM (P4.4: no EXROM slot between)`); continue; }
    if (i === 34) { if (bt !== B.get('VM_ERR_ILLEGAL_OPCODE')) problems.push(`(5) slot 34 is ${hex(bt)}, not VM_ERR_ILLEGAL_OPCODE`); } else if (!sameTarget(lt, bt)) problems.push(`(5) slot ${i}: Leap target ${hex(lt)} (${[...(LA.get(lt) ?? [])].slice(0, 2)}), build ${hex(bt)} (${[...(BA.get(bt) ?? [])].slice(0, 2)})`);
  }
  // (6) RETIRED by P4.4 step 3 (owner ruling Q6; docs/parts/P4.4.md 5.1): the EXROM slots it compared are gone with their code (HOME chunk 1 and bank 3); T0 noexrom replaces it at P4.4-2.
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') + (problems.length > 3 ? ` (+${problems.length - 3} more)` : '') : `names added: SHIM_*, GATE_*, FARCALL*, CTX_BANK, FS_* (14), NK_* (P3.2), LN_* and V2_FILE_* and the ${allowed.size} registry names only; ${nram} RAM-range symbols equal; pins hold (${npin} symbols in $0CD5-$2009 equal); rooms ${runEnd(0xFF)}/${runEnd(0x0CD4)}/${runEnd(0x1012)} B and ${runEnd(B.get('SHIM_START') - 1)} B below the shim; 78 opcode targets` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p21-layout');
