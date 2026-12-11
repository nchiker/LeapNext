// P2.1: the layout the part promises (replaces p1-leapnext-diff-from-leap, which fails by construction once code is removed). Builds no machine.
// Each check says which part updates or retires it (plan review finding 2):
//   (1) the build adds only SHIM_* names                                   P2.2 adds its gate's names; P2.3 the registry's (from tools/names.json) and ten fixed ones; P2.4 the storage driver's seven FS_ names and LN_FRAMES; P2.5 five FS_ cells, two FS_E_ entries, the LN_ aliases of the program store and buffers, and the V2_FILE_ names; P3.1 the text driver's CH_/CR_/B4_E_/TXT_ names, CHIP_ERR_RESET, GFX_CLS_ATTR, GFX_STATUS_BAR, GFX_CELL_DEFAULT and their KTAB names, and the new locals of GFX_PRINT_STRING(_ATTR) and GFX_PUTCHAR_BOLD
//   (2) every surviving RAM-range symbol (value $4000-$BFFF or >= $E000) has Leap's value (P3.6: except ATTR_ADDR, $5800 -> $E800, pinned)   retired by P4.2 (the first part that moves RAM)
//   (3) pinned addresses: V2_COLD_START $0100, MATH_UMUL16 $0CD5, VM_CALL_INDIRECT $2008, SHIM_START $3EF2; every surviving Leap symbol in $0CD5-$2009 has Leap's value (so $13CD and $1A45 stay)   kept while the pins exist
//   (4) HOME $0040-$00FF is $FF except $0055 = V2_KTAB_MAGIC (data); $FF runs of at least 170 / 140 (P3.1) / 29 (P3.2; was 312) / 893 (P3.5; was 934) B end at $00FF / $0CD4 / $1012 / SHIM_START-1, and SHIM_END+1 to $3FFF is $FF (P2.3: the shim grew; the code uses SHIM_END)   P2.2 (room 1) and P3.1 lower their numbers in their notes: P3.1 puts the whole text driver in room 2 (the old text bodies left graphics.asm), so room 2's minimum is 240 B and room 3 stays 312 B free for P3.2
//   (5) VM_OP_TABLE: same address; for every slot but 34 a name of Leap's target is among the build's names at the build's target; slot 34 = VM_ERR_ILLEGAL_OPCODE   kept; a part that adds an opcode lists it here
//   P3.4: allowed names BUILTIN_FN_PIXEL, BUILTIN_FN_PQ (the POINT/PIXEL pop-and-ask helper, above $2009 like the table) and the PX_* RAM cells of ln_text.inc; OP_PLOT/OP_LINE are padded in place (46 and 45 B) so every pin below is unchanged.
//   P3.3 (plan review H2): allowed names VM_OP_EXT, VM_OP_TABLE2, VM_OP_EXT_COUNT, VM_POP8, VM_SETX, VM_PRINT_WIDE, VM_AT_COL, VM_AT_ROW, VM_ERR_MODE, OP_MODE, OP_PALETTE, OP_INK_X, OP_PAPER_X, B5_*, the new TXT_*/B4_E_* (their own prefixes) and the registry's TOK_KW_ of the built MODE/PALETTE; every pin of (3) and (5) is unchanged (OP_INK, OP_PAPER, OP_AT, OP_TAB keep their size and labels), the run below the shim (4) stays at 934 B or more
//   (6) EXROM fixed slots: every V2_EXROM_*_ADDR symbol equal; each slot is `call`+`jp` or `jp` (as Leap's), and for each target a name of Leap's target is among the build's names at the build's target   kept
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
  const reg = JSON.parse(Buffer.from(ctx.file('tools/names.json')).toString('utf8')), allowed = new Set(['BANK_NAMES', 'NAME_KW_ADDR', 'NAME_FN_ADDR', 'NOT_YET_CODE', 'TOK_NEW_FIRST', 'BANKS_NEEDED', 'OPC_POOL_FIRST', 'LEX_NOT_YET', 'COMPILE_STATEMENT_LIST.not_new', 'V2_MSG_NOTYET']);
  for (const r of reg.rows) allowed.add(r.cls === 'KW' ? r.sym : `FNI_${r.name}`);   // P3.3: a built NY word keeps its TOK_KW_ name (the EQU moves from ln_names.inc to the compiler source)
  for (const o of reg.opcodes) allowed.add(`OPC_${o.name}`);
  const extra = [...B.keys()].filter((n) => !L.has(n) && !n.startsWith('SHIM_') && !/^(GATE_|FARCALL|CTX_BANK$|CHIP_ERR_RESET|FS_(OWN|WR|H|G|T0|E_UNWIND|E_RESET|E_FILE|E_PARSE|KIND|VOLN|CSTART|CLEN|TOUCH)$|LN_|V2_FILE_|CH_(SEL|DAT)$|NK_|LOW_FONT$|B5_|BUILTIN_FN_(PIXEL|PQ)$|PX_(X0|Y0|X1|Y1|X|Y|ATT|OV|CL|XMAX|YMAX|BOX)$|VM_(OP_EXT|OP_TABLE2|OP_EXT_COUNT|POP8|SETX|PRINT_WIDE|AT_COL|AT_ROW|ERR_MODE)$|OP_(MODE|PALETTE|INK_X|PAPER_X)$|OP_MODE\.go$|VM_SETX\.set$|COMPILE_(MODE|PALETTE|ARGS|NARG|4ARGS|CIRCLE|FILL|BLOCK|FRAME|INVERT|CPLOT|COPY)(\.\w+)?$|COMPILE_STATEMENT_LIST\.(mode|palette|circle|fill|block|frame|invert|cplot|copy)$|OP_(CIRCLE|FILL|BLOCK|FRAME|INVERT|CPLOT|COPY_BOX)(\.\w+)?$|GFX5_\w+|S5_\w+|F5_\w+|CR_|B4_E_|TXT_|GFX_(CLS_ATTR|STATUS_BAR|CELL_DEFAULT)$|GFX_PRINT_STRING\.l$|GFX_PRINT_STRING_ATTR\.off$|GFX_PUTCHAR_BOLD\.out$|KTAB_GFX_(CLS_ATTR|STATUS_BAR|CELL_DEFAULT)$)/.test(n) && !allowed.has(n));
  if (extra.length) problems.push(`(1) ${extra.length} name(s) added besides SHIM_*, e.g. ${extra[0]}`);
  // (2)
  const ram = (v) => (v >= 0x4000 && v <= 0xBFFF) || v >= 0xE000;
  let nram = 0;
  // P3.6: the one RAM symbol that moves on purpose: the 768 B attribute copy ATTR_ADDR, Leap's stock $5800, in fixed RAM at $E800 (owner D1, docs/parts/P3.6.md; 1K-aligned by the ASSERT in hardware.inc). Pinned at exactly these two values.
  const MOVED = new Map([['ATTR_ADDR', [0x5800, 0xE800]]]);
  for (const [n, v] of L) if (ram(v) && B.has(n)) {
    nram++;
    if (MOVED.has(n)) { const [lv, bv] = MOVED.get(n); if (v !== lv || B.get(n) !== bv) problems.push(`(2) ${n} is the one moved symbol: want Leap ${hex(lv)} and build ${hex(bv)}, got ${hex(v)} and ${hex(B.get(n))}`); continue; }
    if (B.get(n) !== v) problems.push(`(2) ${n}: Leap ${hex(v)}, build ${hex(B.get(n))}`);
  }
  // (3)
  for (const [n, v] of [['V2_COLD_START', 0x0100], ['MATH_UMUL16', 0x0CD5], ['VM_CALL_INDIRECT', 0x2008], ['SHIM_START', 0x3EF2]]) if (B.get(n) !== v) problems.push(`(3) ${n} is ${B.has(n) ? hex(B.get(n)) : 'missing'}, expected ${hex(v)}`);
  let npin = 0;
  for (const [n, v] of L) if (v >= 0x0CD5 && v <= 0x2009 && B.has(n)) { npin++; if (B.get(n) !== v) problems.push(`(3) ${n}: Leap ${hex(v)}, build ${hex(B.get(n))}`); }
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
    if (i === 34) { if (bt !== B.get('VM_ERR_ILLEGAL_OPCODE')) problems.push(`(5) slot 34 is ${hex(bt)}, not VM_ERR_ILLEGAL_OPCODE`); } else if (!sameTarget(lt, bt)) problems.push(`(5) slot ${i}: Leap target ${hex(lt)} (${[...(LA.get(lt) ?? [])].slice(0, 2)}), build ${hex(bt)} (${[...(BA.get(bt) ?? [])].slice(0, 2)})`);
  }
  // (6)
  const slots = [...L].filter(([n, v]) => /^V2_EXROM_.*_ADDR$/.test(n) && v >= 0xC009 && v < 0xC100).map(([n, v]) => [n, v]);
  for (const [n, v] of L) if (/^V2_EXROM_/.test(n) && B.get(n) !== v) problems.push(`(6) ${n}: Leap ${hex(v)}, build ${hex(B.get(n) ?? -1)}`);
  for (const [n, a] of slots) {
    const o = a - 0xC000, kind = (img) => (img[o] === 0xCD && img[o + 3] === 0xC3 ? 'call+jp' : img[o] === 0xC3 ? 'jp' : '?');
    if (kind(built.ex) !== kind(leap.ex) || kind(built.ex) === '?') { problems.push(`(6) ${n} ${hex(a)}: slot shape ${kind(leap.ex)} in Leap, ${kind(built.ex)} in the build`); continue; }
    const targets = kind(built.ex) === 'jp' ? [o + 1] : [o + 1, o + 4];   // the operands of the call and of the jp
    for (const t of targets) if (!sameTarget(word(leap.ex, t), word(built.ex, t))) problems.push(`(6) ${n}: the target at +${t - o} has no common name`);
  }
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') + (problems.length > 3 ? ` (+${problems.length - 3} more)` : '') : `names added: SHIM_*, GATE_*, FARCALL*, CTX_BANK, FS_* (14), NK_* (P3.2), LN_* and V2_FILE_* and the ${allowed.size} registry names only; ${nram} RAM-range symbols equal; pins hold (${npin} symbols in $0CD5-$2009 equal); rooms ${runEnd(0xFF)}/${runEnd(0x0CD4)}/${runEnd(0x1012)} B and ${runEnd(B.get('SHIM_START') - 1)} B below the shim; 78 opcode targets; ${slots.length} EXROM slots` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p21-layout');
