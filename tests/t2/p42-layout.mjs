// P4.2 t2:p42-layout (docs/parts/P4.2.md 8.1): the static layout of the moved fixed RAM, read from the build's symbols (replaces check (2) of t2:p21-layout). Builds no machine.
// Checks: every cluster of src/include/ln_ram.inc lies in slot 7 ($E000-$FFFF) and does not overlap another; the keep-clear spans stay clear (the user characters $F180-$F227 (P6.1: $F228-$F4A7 are the line buffers, $F4A8-$F4FF the store's scratch), the 21 at UDG_TABLE, the hole $F000-$F00F,
// the gate cells $F500-$F504, $E800-$EAFF (the attribute copy until P13.D), the stack $F800-$FFFF); the page-sensitive clusters are aligned (RAM_VM on a page; SYM_COUNTS..SESS_SAVE+22 in one page); the sysvars end at SYSVARS_BASE + 602.
// Planted-failure controls: a cluster moved into a keep-clear span, or onto another cluster, is reported by the same checker.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';

const hex = (v) => '$' + v.toString(16).toUpperCase();
// P4.2 code review L4 (takes over t2:p21-layout check (2)): every symbol Leap and the build share whose Leap value lies in a moved cluster's old span moved by exactly that cluster's delta
// (a cell-offset change inside a cluster is caught here). P4.4: the compiler's cells are named by bank 3's symbol file, so it is read too. [old base, size, new-base symbol]
export const OLD = [[0x8000, 602, 'SYSVARS_BASE'], [0xB600, 238, 'RAM_VM'], [0xB792, 22, 'RAM_VM2'], [0xB800, 382, 'RAM_SYM'], [0xB9E9, 23, 'RAM_FOR'], [0xBA00, 61, 'RAM_CMP'], [0xBD9F, 66, 'RAM_DEC'], [0xBE70, 98, 'RAM_SHELL'], [0xF228, 384, 'RAM_BUFS'], [0xF3A8, 32, 'RAM_FN']];
// the bytecode area's top limit is an address EQU that equals RAM_VM's old base by coincidence ($B600): it is a limit of the unmoved bytecode area, not a cell
// P4.4b: the operand stack's bounds left RAM_VM for the paged stack at $DC00-$DFFF (checked by name in check() below), so they do not move with the cluster
// P6.1 (plan review H3, named change): the line buffers are Leap's own span $F228-$F4A7 at new offsets inside it (EDIT_LINE_BUF 256, DETOK_BUF 256, STR_FUNC_POOL 128) and TOKEN_BUF (258 B) has its own cluster RAM_TOKEN: those three names are not cell-offset checks any more
const EXEMPT = new Set(['V2_CODE_LIMIT', 'VM_STACK_TOP', 'VM_STACK_FLOOR']);
const NEW_PLACE = { DETOK_BUF: ['RAM_BUFS', 256], STR_FUNC_POOL: ['RAM_BUFS', 512], TOKEN_BUF: ['RAM_TOKEN', 0], SESS_SAVE: ['RAM_SYM', 0x34], ASV_CHECK: ['RAM_SYM', 0x4D], KW_SPAN_TABLE: ['KW_SPANS', 0] };   // P12.9 (named change): the highlighter's span table left RAM_SHELL for its own block KW_SPANS   // P6.2b: SESS_SAVE moved +3 for the 5-B high-count copy (SESS_SAVE_H at +$2F) and ASV_CHECK with it   // still checked, against their new place (cluster base + offset)
export function checkMoves(L, B, S) {
  const bad = []; let n = 0;
  for (const [name, v] of L) {
    const b = B.get(name); if (b === undefined) continue;
    if (EXEMPT.has(name)) continue;
    if (NEW_PLACE[name]) { n++; const [base, off] = NEW_PLACE[name]; if (b !== S(base) + off) bad.push(`${name}: build $${b.toString(16)}, wanted ${base} + ${off} = $${(S(base) + off).toString(16)}`); continue; }
    const c = OLD.find(([lo, size]) => v >= lo && v < lo + size); if (!c) continue;
    n++; if (b - v !== S(c[2]) - c[0]) bad.push(`${name}: Leap $${v.toString(16)}, build $${b.toString(16)}, the cluster ${c[2]} moved by ${S(c[2]) - c[0]}`);
  }
  return { bad, n };
}
export function check(S) {
  const bad = [];
  const C = [['SYSVARS', 'SYSVARS_BASE', 602], ['RAM_VM', 'RAM_VM', 256], ['RAM_VM2', 'RAM_VM2', 22], ['RAM_SYM', 'RAM_SYM', 382], ['RAM_FOR', 'RAM_FOR', 23], ['RAM_CMP', 'RAM_CMP', 61], ['RAM_DEC', 'RAM_DEC', 66], ['RAM_SHELL', 'RAM_SHELL', 98], ['RAM_BUFS', 'RAM_BUFS', 640], ['RAM_FN', 'RAM_FN', 32], ['RAM_TOKEN', 'RAM_TOKEN', 258], ['SRC_SCR', 'SRC_SCR', 48], ['KW_SPANS', 'KW_SPANS', 32]]
    .map(([id, name, size]) => ({ id, lo: S(name), size })).map((c) => ({ ...c, hi: c.lo + c.size - 1 }));
  const keep = [['the hole', 0xF000, 0xF00F], ['the label table', 0xF100, 0xF17F], ['the user characters', 0xF180, 0xF227], ['the gate cells', 0xF500, 0xF504], ['the P3 cells and F5_TCH', 0xF505, 0xF73F], ['the old attribute copy (free since P13.D)', 0xE800, 0xEAFF], ['the stack', 0xF800, 0xFFFF], ['the manager cells and bitmap', 0xE25A, 0xE2FF], ['the logical map', 0xE300, 0xE3FF], ['the string temporaries', 0xE400, 0xE7FF], ['the descriptor cache', 0xEB00, 0xEB7F]];
  for (const c of C) {
    if (c.lo === undefined || Number.isNaN(c.lo)) { bad.push(`${c.id}: no symbol`); continue; }
    if (c.lo < 0xE000 || c.hi > 0xFFFF) bad.push(`${c.id} ${hex(c.lo)}-${hex(c.hi)} is not in slot 7`);
    for (const [what, lo, hi] of keep) { if (c.lo <= hi && c.hi >= lo) bad.push(`${c.id} ${hex(c.lo)}-${hex(c.hi)} overlaps ${what} ${hex(lo)}-${hex(hi)}`); }
  }
  for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) if (C[i].lo <= C[j].hi && C[j].lo <= C[i].hi) bad.push(`${C[i].id} overlaps ${C[j].id}`);
  if ((S('RAM_VM') & 0xFF) !== 0) bad.push(`RAM_VM ${hex(S('RAM_VM'))} is not on a page`);
  if (S('VM_STACK_FLOOR') !== 0xDC00 || S('VM_STACK_TOP') !== 0xDFFF) bad.push(`the operand stack is ${hex(S('VM_STACK_FLOOR'))}-${hex(S('VM_STACK_TOP'))}, not the four pages $DC00-$DFFF (VM_PUSH, VM_POP and VM_TEMP_PICK rely on it)`);
  if (S('RUN_BASE') !== 0xA000 || S('RUN_TOP') !== S('VM_STACK_FLOOR')) bad.push(`the run region is ${hex(S('RUN_BASE'))}-${hex(S('RUN_TOP'))}, wanted $A000 up to the operand stack`);
  for (const c of ['RT_BOT', 'RT_LIMIT']) if (S(c) < S('RAM_VM') || S(c) + 2 > S('RAM_VM') + S('RAM_VM_SIZE')) bad.push(`${c} ${hex(S(c))} is outside RAM_VM`);
  const sc = S('SYM_COUNTS'), ss = S('SESS_SAVE') + 22; if ((sc >> 8) !== (ss >> 8)) bad.push(`SYM_COUNTS ${hex(sc)} .. SESS_SAVE+22 ${hex(ss)} are not in one page`);
  if (S('SYSVARS_END') !== S('SYSVARS_BASE') + 602) bad.push(`SYSVARS_END ${hex(S('SYSVARS_END'))} != SYSVARS_BASE + 602`);
  if (S('UDG_TABLE') !== 0xF180 || S('UDG_RUN_END') !== 0xF228 || S('UDG_RESERVED_END') !== 0xF500) bad.push('the user-character run moved');
  if (S('MACHINE_STACK_FLOOR') !== 0xF800) bad.push(`MACHINE_STACK_FLOOR is ${hex(S('MACHINE_STACK_FLOOR'))}, not $F800`);
  return bad;
}

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home', 'build-bank3'), S = (n) => SY.get(n), notes = [];
  ctx.noMachine?.([]);
  const bad = check(S), LS = ctx.syms('exrom', 'home'), mv = checkMoves(LS, SY, S); bad.push(...mv.bad.slice(0, 3));
  if (mv.n < 296) bad.push(`only ${mv.n} shared symbols checked against Leap's`);   // P6.2: 296 shared names remain (SYM_BASE_V, SYM_LIMIT_V, SESS_ARENA_BASE, CSTK_BASE, SESS_GAP left, and others became locals): the sanity floor is 296, the measured count (a further silent loss is caught)
  // planted-failure controls: the checker must catch each of them
  const plant = (tag, over, want) => { const r = check((n) => (n in over ? over[n] : S(n))); if (!r.some((x) => want.test(x))) bad.push(`control ${tag}: not caught (${r.length} reports)`); };
  plant('RAM_BUFS into the user characters', { RAM_BUFS: 0xF200 }, /RAM_BUFS .*overlaps the user characters/);
  plant('RAM_SHELL onto the hole', { RAM_SHELL: 0xF000 }, /RAM_SHELL .*overlaps the hole/);
  plant('the operand stack moved off its pages', { VM_STACK_TOP: 0xDF80 }, /operand stack is/);
  plant('RT_LIMIT outside RAM_VM', { RT_LIMIT: 0xED00 }, /RT_LIMIT .* outside RAM_VM/);
  plant('RAM_VM off its page', { RAM_VM: 0xEC40 }, /not on a page/);
  plant('RAM_SYM onto RAM_FN', { RAM_SYM: 0xEB90 }, /overlaps/);
  plant('RAM_CMP below slot 7', { RAM_CMP: 0xBA00 }, /not in slot 7/);
  notes.push(`${mv.n} symbols shared with Leap moved by their cluster's delta; 10 clusters in slot 7, disjoint, clear of the keep spans; RAM_VM on a page; SYM_COUNTS..SESS_SAVE+22 in one page; stack floor $F800; 7 planted failures caught; the paged stack $DC00-$DFFF above the run region from $A000`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p42-layout');
