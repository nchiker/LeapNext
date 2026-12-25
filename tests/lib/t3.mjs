// P0.4 steps 2-3: the ONE procedure that records and compares T3c (compile) and T3r (run) results. tools/oracle.mjs (the baseline)
// and the T3 units both call it, so the two can never differ. It reads no files: the caller gives `read(path)` (LeapNext-relative).
// It follows LP tools/qual/qharness.py (call_routine, install_package, put_store, screen_rows, load_syms), qbytecode.py (compile_only)
// and manual_tapes.py (call_routine_break); see docs/parts/P0.4.md steps 2 and 3.
import { createHash } from 'node:crypto';
import { atHome, runUntil, poke, peek, w16, callRoutine, pressKeys, readMapped, chipPicture, chipPictureRow23, stockAccess, stockAccessBad, bootFill } from '../../tools/machine.mjs';
import { hasSource, putSource, readLines, freeAll } from '../../tools/srcstore.mjs';

const BOOT_BUDGET = 80_000_000, COMPILE_BUDGET = 200_000_000, PACKAGE_BUDGET = 3_000_000, GLYPH_BUDGET = 5_000_000;
export const SYM_FILES = ['vendor/leap/build/exrom.sym', 'vendor/leap/build/test_basic.sym'];   // first wins, as qharness.load_syms
const hex = (u8) => Buffer.from(u8).toString('hex');
const sha = (u8) => createHash('sha256').update(u8).digest('hex');
export const imageKey = (home, ex) => createHash('sha256').update(home).update(ex).digest('hex').slice(0, 12);
export const glyphPath = (key) => `out/cache/glyphs-${key}.json`;

// The ONE .sym parser of the oracle and the T3 units: sjasmplus `NAME: EQU 0x...` lines, the first definition wins (LP qharness.load_syms).
// texts = the file texts in priority order. -> { S: Map(name -> value), order: [names in first-seen order] }.
export function parseSyms(texts) {
  const S = new Map(), order = [];
  for (const text of texts) {
    for (const line of String(text).split('\n')) {
      const t = line.trim().split(/\s+/);
      if (t.length >= 3 && t[1] === 'EQU') { const n = t[0].replace(/:+$/, ''); if (!S.has(n)) { S.set(n, parseInt(t[2], 16)); order.push(n); } }
    }
  }
  return { S, order };
}
export const symLookup = (S) => (n) => { const v = S.get(n); if (v === undefined) throw new Error(`symbol ${n} not found`); return v; };

// env: { newMachine(), sym(name), msgNames: Map(address -> name after V2_MSG_), glyphs: Map(hex of 8 cell bytes -> char), pkg(name) -> bytes }
// glyphFile (P1.1, optional): the LeapNext-relative path of a glyph table to read instead of the one keyed by `images` (then `images` is not needed).
// symbols (P2.1, optional): { sym(name), msgNames } to use instead of Leap's .sym files (a T3 unit gives LeapNext's, name by name through ctx.sym).
export function makeEnv({ read, newMachine, images, glyphFile, symbols }) {
  let sym, msgNames;
  if (symbols) ({ sym, msgNames } = symbols);
  else {
    const { S, order } = parseSyms(SYM_FILES.map((f) => Buffer.from(read(f)).toString('utf8')));
    sym = symLookup(S);
    msgNames = new Map();
    for (const n of order) if (n.startsWith('V2_MSG_')) msgNames.set(S.get(n), n.slice(7));   // later wins, as the dict comprehension in LP
  }
  const glyphs = new Map(Object.entries(JSON.parse(Buffer.from(read(glyphFile ?? glyphPath(imageKey(images.home, images.ex)))).toString('utf8'))));
  return { newMachine, sym, msgNames, glyphs, pkg: (n) => read(`vendor/leap/build/v2_package_${n}.bin`) };
}

// ---- Leap's screen reader (qharness.cell_from / screen_rows) ----
export function cellFrom(scr, row, col) {
  const y0 = row * 8, base = ((y0 & 0xC0) << 5) | ((y0 & 0x38) << 2) | col, out = new Uint8Array(8);
  for (let k = 0; k < 8; k++) out[k] = scr[base + 0x100 * k];
  return out;
}
const isAlpha = (ch) => /\p{L}/u.test(ch);
export function leapScreen(glyphs, scr, nrows = 24) {
  const rows = [];
  for (let r = 0; r < nrows; r++) {
    let s = '';
    for (let col = 0; col < 32; col++) {
      const cell = cellFrom(scr, r, col);
      let ch = glyphs.get(hex(cell));
      if (ch === undefined) {
        const inv = glyphs.get(hex(cell.map((b) => 255 - b)));
        ch = inv === undefined ? '~' : isAlpha(inv) ? inv.toLowerCase() : inv;
      }
      s += ch;
    }
    rows.push(s.replace(/\s+$/, ''));
  }
  return rows;
}
// P3.2 (plan review finding 4): Leap's `screen_rows_bold` (manual_run.py:112-132), the ONE decoder of the manual's `keys` examples, used by the recorder (plain machine, stock memory) and by every
// P3.2 unit (the chip's picture in the stock layout), so the two sides are decoded the same way by construction. Three steps in Leap's order: (1) the glyph table; (2) a bold cell, a glyph with each
// byte b read as b | b >> 1 (the editor draws a keyword so); (3) a cell inverted in its pixels: the bytes inverted and looked up again, a letter in lower case; an unknown cell is `~`.
export function leapScreenBold(glyphs, scr, nrows = 24) {
  const bold = new Map();
  for (const [h, ch] of glyphs) {
    const cell = Buffer.from(h, 'hex'), key = hex(cell.map((b) => b | (b >> 1)));
    if (!bold.has(key)) bold.set(key, ch);   // setdefault: the first character wins
  }
  const rows = [];
  for (let r = 0; r < nrows; r++) {
    let s = '';
    for (let col = 0; col < 32; col++) {
      const cell = cellFrom(scr, r, col);
      let ch = glyphs.get(hex(cell));
      if (ch === undefined) ch = bold.get(hex(cell));
      if (ch === undefined) {
        const inv = glyphs.get(hex(cell.map((b) => 255 - b)));
        ch = inv === undefined ? '~' : isAlpha(inv) ? inv.toLowerCase() : inv;
      }
      s += ch;
    }
    rows.push(s.replace(/\s+$/, ''));
  }
  return rows;
}
// ---- Leap's glyph table (qharness._glyph_table): render chars 32..143 with the real GFX_PUTCHAR and read the cells back ----
// Reusable by any part that needs the table for another image set (P1.1: the out/build images). No file access here: the caller
// assembles the program (sjasmplus) and stores the result. gfxPutchar = the address of GFX_PUTCHAR in that image set.
export const GLYPH_ORG = 0xF400;
export function glyphProgramText(gfxPutchar) {
  return ['    DEVICE ZXSPECTRUM48', '    ORG $F400', '    ld d,32', '    ld b,0', '    ld c,0', 'loop:', '    push de', '    push bc', '    ld a,d',
    `    call $${gfxPutchar.toString(16).toUpperCase().padStart(4, '0')}`, '    pop bc', '    pop de', '    inc d', '    inc c', '    ld a,c', '    cp 32',
    '    jr nz,nx', '    ld c,0', '    inc b', 'nx: ld a,d', '    cp 144', '    jr nz,loop', 'done: jr done'].join('\n') + '\n';
}
export const glyphProgramId = (text) => createHash('sha256').update(Buffer.from(text)).digest('hex').slice(0, 12);
// bin = the assembled program (ends with `jr done`); newMachine() = a fresh machine for the image set; sym = name -> address.
// -> { 'hex of 8 cell bytes': char }, the first character wins; the all-zero cell is a space.
export function buildGlyphTable({ newMachine, sym, bin }) {
  const m = newMachine();
  if (runUntil(m, [sym('IO_READ_KEY')], { maxInstr: BOOT_BUDGET }).status !== 'HIT') throw new Error('boot for the glyph table failed');
  const done = GLYPH_ORG + bin.length - 2;           // `done: jr done` is the last instruction
  poke(m, GLYPH_ORG, bin);
  callRoutine(m, GLYPH_ORG, { retTo: done });
  if (runUntil(m, [done], { maxInstr: GLYPH_BUDGET }).status !== 'HIT') throw new Error('glyph render did not finish');
  const scr = Uint8Array.from(m.memory.ram.subarray(0x4000, 0x4000 + 6144)), table = {};
  for (let i = 0; i < 112; i++) {
    const ch = 32 + i, h = hex(cellFrom(scr, i >> 5, i & 31));
    if (!(h in table)) table[h] = ch < 128 ? String.fromCharCode(ch) : String.fromCodePoint(0x2580 + ch - 128);
  }
  table['0000000000000000'] = ' ';
  return table;
}

// What Leap's code makes of the rows: joined, trailing empty rows dropped (Result.text); n = only the first n rows (manual `rows=`).
export function rowsText(rows, n) {
  const out = (n ? rows.slice(0, n) : rows.slice());
  while (out.length && !out[out.length - 1]) out.pop();
  return out.join('\n');
}

const st = (m) => m.cpu.state;
const poke16 = (m, addr, v) => poke(m, addr, [v & 255, (v >> 8) & 255]);
// P3.1: a machine with SCLD 2 in mode 2 (LeapNext's text driver) is read from the chip's picture (chipPicture, in the stock layout); any other machine, as before.
// P3.3 code review L2: a machine in chip mode 3-6 (64 columns or 48 rows) has no stock layout: chipPicture would hand back the STALE stock memory, which can equal the oracle's blank screen by accident.
// It is marked instead: every byte $FF (a screen no oracle shows), `wide` = the mode, so T3r differs and class E (tests/lib/classes.mjs) excuses the end screen; the wide screen is checked by its own units.
const snap = (m) => {
  const v = m.added?.video;
  // P4.7a: the editor is in mode 4: read as 32 x 24 when nothing lies beyond (chipPicture is strict there); a mode-4 program screen that uses the wide part is marked as before.
  if (v && v.mode === 4) {
    try { return chipPicture(m); } catch { /* wide content in rows 0-22: marked below, row 23 (never wide for the ROM's own status and messages) still read */ }
    const img = chipPictureRow23(m); Object.defineProperty(img, 'wide', { value: 4 }); return img;
  }
  if (v && v.mode >= 3) { const img = new Uint8Array(6912).fill(0xFF); Object.defineProperty(img, 'wide', { value: v.mode }); return img; }
  return v ? chipPicture(m) : Uint8Array.from(m.memory.ram.subarray(0x4000, 0x5B00));
};

export function boot(env) {
  const m = env.newMachine();
  const r = runUntil(m, [env.sym('IO_READ_KEY')], { maxInstr: BOOT_BUDGET });
  if (r.status !== 'HIT') throw new Error('boot did not reach IO_READ_KEY');
  return m;
}
// qharness.install_package: the blob at EXTENSION_MODULE_BASE, its length at V2_PACKAGE_LEN, call it, carry clear on return.
function installPackage(m, env, name) {
  const blob = env.pkg(name);
  poke(m, env.sym('EXTENSION_MODULE_BASE'), blob);
  poke16(m, env.sym('V2_PACKAGE_LEN'), blob.length);
  poke(m, 0xFE00, [0x18, 0xFE]);
  callRoutine(m, env.sym('EXTENSION_MODULE_BASE'), { retTo: 0xFE00 });
  const r = runUntil(m, [0xFE00], { maxInstr: PACKAGE_BUDGET });
  if (r.status !== 'HIT' || (st(m).f & 1)) throw new Error(`package install failed: ${name}`);
}
// qharness.put_store, P6.1: the program text goes into source blocks (tools/srcstore.mjs writes them as the ROM's append does); a ROM without them (the old pool) keeps the old form.
function putStore(m, env, lines) {
  if (hasSource(env.sym)) { putSource(m, env.sym, lines); return; }
  const blob = Buffer.concat(lines.map((l) => { const b = Buffer.from(l, 'latin1'); return Buffer.concat([Buffer.from([(b.length + 1) & 255, (b.length + 1) >> 8]), b, Buffer.from([0x0D])]); }));
  const start = env.sym('PROG_AREA_START');
  poke(m, start, blob);
  poke16(m, env.sym('PROG_END'), start + blob.length);
  poke16(m, env.sym('ARRAYS_END'), start + blob.length);
}
function prepare(env, kase) {
  const m = boot(env);
  for (const p of kase.packages ?? []) installPackage(m, env, p);
  putStore(m, env, kase.lines);
  return m;
}
function messageOf(m, env, withText) {
  const hl = (st(m).h << 8) | st(m).l, name = env.msgNames.get(hl);
  if (name || !withText) return name ?? null;
  const b = readMapped(m, hl, 24), nul = b.indexOf(0);
  return Buffer.from(nul < 0 ? b : b.subarray(0, nul)).toString('latin1');
}

// ---- T3c: qbytecode.compile_only, plus the key wait as a fourth stop [r2-1] ----
function t3c(m, env, budget) {
  const S = env.sym, stops = new Map([[S('V2_COMPILE_RUN.compiled'), 'compiled'], [S('V2_SHOW_MESSAGE'), 'message'], [S('V2_COMMAND_LOOP.loop'), 'loop'], [S('IO_READ_KEY'), 'keywait']]);
  callRoutine(m, S('V2_RUN_STORED'), { retTo: S('V2_COMMAND_LOOP.loop') });
  const r = runUntil(m, new Set(stops.keys()), { maxInstr: budget, home: true });
  const stop = r.status === 'HIT' ? stops.get(r.pc) : 'budget';
  const base = S('VM_CODE_BASE'), end = w16(m, S('EMIT_PTR'));
  const oneBank = peek(m, S('EMIT_BANK'))[0] === peek(m, S('CODE_HEAD'))[0];   // P6.3: the record keeps the bytecode as data for a one-bank program (a code address is [lo][hi][bank] now: it is no longer compared with Leap's, see fieldsFor and t2:p63-bytecode-translate)
  const bytecode = stop === 'compiled' && oneBank && base <= end && end < base + 8192 ? hex(peek(m, base, end - base)) : '';
  return { rec: { ce: peek(m, S('COMPILE_ERROR_CODE'))[0], stop, line: w16(m, S('LEX_LINE')) & 0x7FFF, base, bytecode, codeBanks: peek(m, S('EMIT_IDX'))[0] + 1, codeBank: peek(m, S('CODE_HEAD'))[0] }, instr: r.instr };   // P6.3: codeBanks = the chain length (an extra field, not one of fieldsFor's)
}

// Row 23 (the status bar: the version text and package messages) is NOT part of the compared fields [P0.4 code review 1]. The bitmap byte
// at offset i of the 6144 belongs to character row 23 when i is in the third (i >> 11 = 2) and (i >> 5) & 7 = 7: 0x10E0 + 0x100 k, 32 bytes, k = 0-7.
const inRow23 = (i) => (i >> 11) === 2 && ((i >> 5) & 7) === 7;
// A 6144-byte bitmap-layout area -> { main: rows 0-22, status: row 23 } (each the bytes in ascending order).
export function splitBitmap(u8) {
  const main = [], status = [];
  for (let i = 0; i < 6144; i++) (inRow23(i) ? status : main).push(u8[i]);
  return { main: Uint8Array.from(main), status: Uint8Array.from(status) };
}
// The screen-derived fields of a record from the 6912 bytes at $4000 (message-time screen or the end screen) and the 6144 bytes at $6000.
//   pixels = SHA-256 of the bitmap of rows 0-22; attrs = hex of the attribute bytes of rows 0-22 (scr[6144..6880));
//   attrs2 = SHA-256 of the extended-colour area (8 x 1 attributes, laid out like the bitmap) for rows 0-22, or null when not in that mode.
//   pixels23, attrs23, attrs2_23 = the same for row 23: RECORDED, never compared (P3.2's status-row unit uses them).
export function screenFields(s, attr8x1) {
  const px = splitBitmap(s), a2 = attr8x1 ? splitBitmap(attr8x1) : null;
  return {
    attrs: hex(s.subarray(6144, 6880)), attrs23: hex(s.subarray(6880, 6912)),
    attrs2: a2 ? sha(a2.main) : null, attrs2_23: a2 ? sha(a2.status) : null,
    pixels: sha(px.main), pixels23: sha(px.status),
  };
}
// Leap's PNG renderer (manual_run.render_screen, scale 2): the raw (unfiltered, uncompressed) image data of a screenshot, for the cross-check
// against the committed PNGs. Flash is shown steady. attr8x1 = the 6144 bytes at $6000 in extended-colour mode, else null.
const PALETTE = [[0, 0, 0], [0, 0, 0xCD], [0xCD, 0, 0], [0xCD, 0, 0xCD], [0, 0xCD, 0], [0, 0xCD, 0xCD], [0xCD, 0xCD, 0], [0xCD, 0xCD, 0xCD]];
const BRIGHT = [[0, 0, 0], [0, 0, 0xFF], [0xFF, 0, 0], [0xFF, 0, 0xFF], [0, 0xFF, 0], [0, 0xFF, 0xFF], [0xFF, 0xFF, 0], [0xFF, 0xFF, 0xFF]];
export function renderRaw(scr, attr8x1 = null, scale = 2) {
  const out = [];
  for (let y = 0; y < 192; y++) {
    const base = ((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2), arow = 6144 + (y >> 3) * 32, px = [0];
    for (let cx = 0; cx < 32; cx++) {
      const b = scr[base + cx], at = attr8x1 ? attr8x1[base + cx] : scr[arow + cx], pal = at & 0x40 ? BRIGHT : PALETTE, ink = pal[at & 7], paper = pal[(at >> 3) & 7];
      for (let bit = 7; bit >= 0; bit--) for (let s = 0; s < scale; s++) px.push(...((b >> bit) & 1 ? ink : paper));
    }
    for (let s = 0; s < scale; s++) out.push(...px);
  }
  return Uint8Array.from(out);
}

// `want`: { end: true } also returns the screen at the end of the run (for the screenshot cross-check), outside the record.
function finish(m, env, status, msg, scr, line, want) {
  const S = env.sym, s = scr ?? snap(m);
  // attrs2 is read at the END of the run (the 8 x 1 area is not copied at the message), while rows, attrs and pixels come from the message-time screen `s`.
  const ext = (peek(m, S('PORT_FF_SHADOW'))[0] & 7) === 2 ? Uint8Array.from(peek(m, 0x6000, 6144)) : null;
  const rec = {
    status, ce: peek(m, S('COMPILE_ERROR_CODE'))[0], ve: peek(m, S('VM_ERROR_CODE'))[0], msg, line: line ?? (w16(m, S('LEX_LINE')) & 0x7FFF),
    rows: leapScreen(env.glyphs, s), ...screenFields(s, ext),
    ...(s.purity === undefined ? {} : { purity: s.purity }),   // P3.1: the chip picture's cell-purity count; the oracle has none
  };
  // want.legacy (the schema-change probe): the pre-review-1 definitions of pixels and attrs over the same screen `s`, outside the record.
  const legacy = want?.legacy ? { pixels: sha(s.subarray(0, 6144)), attrs: hex(s.subarray(6144, 6912)), attrs2: ext ? sha(ext) : null } : undefined;
  return want?.end || legacy ? { rec, end: { scr: snap(m), attr8x1: ext }, legacy } : { rec };
}

// The CPU is at IO_READ_KEY: is it the wait that ends a run or a message (its return leads to the command loop), not a program's own wait (INPUT, PAUSE)?
// Leap and LeapNext up to P12.8 jump to IO_READ_KEY, so the command loop is on top of the stack. Since P12.9 the wait is V2_WAIT_KEY's `call` (3 bytes), which looks for BREAK
// before it returns: its own return address is on top and the command loop below it. Both are tested, so no other caller of the wait is taken for the end.
export function atEndWait(m, sym, loop) {
  const sp = st(m).sp, ret = w16(m, sp);
  if (ret === loop) return true;
  if (w16(m, sp + 2) !== loop) return false;
  try { return ret === sym('V2_WAIT_KEY') + 3; } catch { return false; }   // Leap has no V2_WAIT_KEY
}

// ---- T3r: qharness.call_routine, continuing the machine T3c left (the compile is not run twice) ----
function t3r(m, env, kase, c, want) {
  const S = env.sym, iok = S('IO_READ_KEY'), msgAt = S('V2_SHOW_MESSAGE'), loop = S('V2_COMMAND_LOOP.loop'), maxi = kase.maxi;
  let stops = new Set([iok, msgAt, loop]);
  const keys = [...(kase.keys ?? [])];
  // HUNG when Leap's first call_routine segment (maxi instructions) would already be spent: at a T3c budget stop only if instr >= maxi
  // (a case with maxi above the compile budget carries on with maxi - instr [code review 4]); at any other T3c stop if instr > maxi [r2-1].
  let msg = null, scr = null, status = (c.rec.stop === 'budget' ? c.instr >= maxi : c.instr > maxi) ? 'HUNG' : null, first = true;
  let pending = status === null && c.rec.stop !== 'compiled' && c.rec.stop !== 'budget' ? st(m).pc : null;   // T3c stopped at one of the call_routine stops: handle it where it is [r2-2]
  while (status === null) {
    let pc;
    if (pending !== null) { pc = pending; pending = null; first = false; } else {
      const r = runUntil(m, stops, { maxInstr: first ? maxi - c.instr : maxi, home: true });   // the budget is per segment, as LP's self.run(budget)
      first = false;
      if (r.status !== 'HIT') { status = 'HUNG'; break; }
      pc = r.pc;
    }
    if (pc === msgAt && stops.has(msgAt)) {
      msg = messageOf(m, env, true);
      scr = snap(m);
      stops = new Set([iok, loop]);
      m.stepInstruction();
    } else if (pc === loop) status = 'OK';
    else if (pc === iok) {
      if (atEndWait(m, S, loop)) status = 'OK';                                             // V2_COMPILE_RUN's final key wait
      else if (peek(m, S('KBD_KEYHIT'))[0] !== 0) m.stepInstruction();                       // interrupt taken at the stop: the key is still unread
      else if (keys.length) { poke(m, S('KBD_LASTK'), [keys.shift()]); poke(m, S('KBD_KEYHIT'), [1]); m.stepInstruction(); }
      else status = 'WAIT';
    } else status = 'HUNG';
  }
  return finish(m, env, status, msg, scr, undefined, want);
}

// ---- BREAK: manual_tapes.call_routine_break, CAPS SHIFT + SPACE pressed in the keyboard matrix after `brk` instructions ----
// Packages: prepare() installs the case's packages first. Leap's BREAK path does too, in effect: manual_run.run_case swaps a case with packages
// to its package machine (the packages LOADed from tape, then snapshotted) before m.restore(). Same install-versus-tape difference as every package case.
function t3rBreak(env, kase, want, onRunMachine = null) {
  const m = prepare(env, kase), S = env.sym, iok = S('IO_READ_KEY'), msgAt = S('V2_SHOW_MESSAGE'), loop = S('V2_COMMAND_LOOP.loop');
  const stops = new Set([iok, msgAt, loop]), after = kase.brk, KEYS = [[0, 0], [7, 0]];
  onRunMachine?.(m);   // P4.2: the canary hook (opts.onRunMachine); the oracle passes none
  callRoutine(m, S('V2_RUN_STORED'), { retTo: loop });
  if (runUntil(m, stops, { maxInstr: after, home: true }).status === 'HIT') throw new Error(`${kase.id}: the program stopped by itself before BREAK was pressed`);
  pressKeys(m, KEYS, true);
  runUntil(m, stops, { maxInstr: after, home: true });
  pressKeys(m, KEYS, false);
  for (let i = 0; i < 40 && !(stops.has(st(m).pc) && atHome(m, st(m).pc)); i++) runUntil(m, stops, { maxInstr: after, home: true });   // the PC is tested first [r2-2]
  let msg = null, scr = null;
  if (st(m).pc === msgAt && atHome(m, st(m).pc)) {
    msg = messageOf(m, env, false);
    scr = snap(m);
    m.stepInstruction();
    runUntil(m, new Set([iok, loop]), { maxInstr: kase.maxi, home: true });
  }
  return finish(m, env, 'OK', msg, scr, 0, want);
}

// One case on one fresh machine. phase 'compile': the T3c record only; 'run': both.
// opts.legacy: also return the old pixels/attrs definitions (schema-change probe). opts.compileBudget: the T3c budget (default 200M; a probe lowers it to test the carry-on path). opts.end: also return `end`, the end-of-run screen (the oracle asks for it for `shot` cases).
export function runCase(env, kase, phase = 'run', opts = {}) {
  const m = prepare(env, kase);
  opts.onMachine?.(m);   // P3.4: the generator's clash witness (watchClash) is installed here, before the program runs
  if (!kase.brk) opts.onRunMachine?.(m);   // P4.2: the canary hook sees the machine that runs the program (a BREAK case runs on its own machine, t3rBreak)
  const c = t3c(m, env, opts.compileBudget ?? COMPILE_BUDGET), want = opts.end || opts.legacy ? { end: !!opts.end, legacy: !!opts.legacy } : null;
  if (phase === 'compile') return { t3c: c.rec };
  const r = kase.brk ? t3rBreak(env, kase, want, opts.onRunMachine) : t3r(m, env, kase, c, want);   // BREAK: the T3c record is from this separate plain run
  return want ? { t3c: c.rec, t3r: r.rec, end: r.end, legacy: r.legacy } : { t3c: c.rec, t3r: r.rec };
}

// P3.4 (plan review M1): class I's graphics half has no text-only detector that cannot miss it (a pixel plotted with INK equal to the cell's paper is stored as the paper and is lost at the next recolour, so the
// final screen can look normal). The LeapNext run is therefore watched: every pixel entry of bank 4 on the narrow path (PX_PLOT for PLOT, B4_LINES for both LINE entries) is
// fetched with A = the 3-bit attribute; when its INK equals its PAPER the run is marked { clash: true }. `syms` is the bank 4 symbol Map (out/build/banks/4/bank.sym).
// P3.5 (code review L3): bank 5 draws too. P13.D: its drawing is the chip's commands, and B5_DRAW (BLOCK, FRAME, INVERT, CPLOT), B5_CIRCLE and B5_FILL all call bank 5's PX_INK after PX_ATT is set, so with `syms5`
// (out/build/banks/5/bank.sym) one watch is made there, with the attribute read from PX_ATT (not A), while bank 5 is the bank shown (GATE_SHOWN = 5). Returns the live marker.
export function watchClash(m, syms, syms5 = null) {
  const w = { clash: false }, ram = m.memory.ram, shown = syms.get('GATE_SHOWN'), textX = syms.get('TXT_X');
  const on = (map, names, bank, attr) => m.bus.watchFetches(names.map((n) => { const v = map.get(n); if (v === undefined) throw new Error(`watchClash: no symbol ${n}`); return v; }), () => {
    if (ram[shown] !== bank || ram[textX] !== 0) return;
    const a = attr();
    if ((a & 7) === ((a >> 3) & 7)) w.clash = true;
  });
  on(syms, ['PX_PLOT', 'B4_LINES'], 4, () => m.cpu.state.a);
  if (syms5) { const att = syms5.get('PX_ATT'); if (att === undefined) throw new Error('watchClash: no symbol PX_ATT'); on(syms5, ['PX_INK'], 5, () => ram[att]); }
  return w;
}

// ---- what "equal" means ----
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function fieldsFor(tier, kase, base, got) {
  if (tier === 't3c') return ['ce', 'stop', 'line'];   // P6.3 (PLAN 5.1, owner-approved rev 1): the bytecode compare ends here; t2:p63-bytecode-translate is the compile-parity guard that replaces it
  if (base.status === 'HUNG' || got.status === 'HUNG') return ['status'];
  if (kase.brk) return ['status', 've', 'msg'];
  if ((kase.tags ?? []).some((t) => t === 'timing' || t === 'rnd')) return ['status', 'ce', 've', 'msg', 'line'];
  return ['status', 'ce', 've', 'msg', 'line', ...Array.from({ length: 23 }, (_, i) => `rows[${i}]`), 'attrs', 'attrs2', 'pixels', ...(got.purity === undefined ? [] : ['purity'])];   // P3.1: purity is compared on the chip picture only, against 0   // row 23 (text, pixels23, attrs23, attrs2_23) is recorded, never compared
}
const get = (rec, f) => { const m = /^rows\[(\d+)\]$/.exec(f); return m ? rec.rows?.[Number(m[1])] : rec[f]; };
const unitMatches = (pat, unit) => (pat.endsWith('*') ? unit.startsWith(pat.slice(0, -1)) : pat === unit);
const wild = (pattern, v) => pattern === '*' || same(pattern, v);
// The first expected_diffs entry that excuses `field` of `unit` (want -> have), or undefined. The oracle uses it for its rebuild diff too.
export const excusedBy = (entries, unit, field, want, have) => entries.find((e) => unitMatches(e.unit, unit) && e.field === field && wild(e.want, want) && wild(e.got, have));
// -> { pass, diffs: [{field, want, got}], excused: [{field, entry}] }. expected = expected_diffs.json entries for the unit; first match wins.
export function compare(tier, kase, base, got, unit, expected = []) {
  const diffs = [], excused = [];
  for (const f of fieldsFor(tier, kase, base, got)) {
    const want = f === 'purity' ? 0 : get(base, f), have = get(got, f);   // the oracle has no cell records: its purity is 0 by construction, so it is not a baseline column
    if (same(want, have)) continue;
    const entry = excusedBy(expected, unit, f, want, have);
    if (entry) excused.push({ field: f, entry }); else diffs.push({ field: f, want, got: have });
  }
  return { pass: diffs.length === 0, diffs, excused };
}
export const describe = (diffs) => diffs.slice(0, 3).map((d) => `${d.field}: want ${JSON.stringify(d.want)} got ${JSON.stringify(d.got)}`).join('; ') + (diffs.length > 3 ? ` (+${diffs.length - 3} more)` : '');

// P3.2: the env of a T3 procedure on LeapNext's images (unitRun's, now also t2:p32-row23's): the build's symbols one name at a time through ctx, Leap's glyph table, the message names.
export function ctxEnv(ctx, watch = null) {   // P3.6: with `watch` (an array) every machine the procedure makes is wrapped by stockAccess and pushed on it
  // P1.1: LeapNext's images on the full machine (the machine loads them itself: a unit holds no image bytes, so only its footprint decides a rerun).
  // The glyph table is the oracle's own (Leap's font is unchanged until P3.1): its name is the image key recorded in out/baseline/meta.json.
  const glyphFile = glyphPath(JSON.parse(Buffer.from(ctx.file('out/baseline/meta.json')).toString('utf8')).images.key);
  // P2.1: LeapNext's symbols, one name at a time (a unit records only the names it uses; exrom.sym first, then home.sym, as Leap's SYM_FILES order).
  // The V2_MSG_* names come from Leap's unchanging .sym files; a name LeapNext no longer has (the tape messages) is simply absent.
  const sym = (n) => { try { return ctx.sym('build-exrom', n); } catch { try { return ctx.sym('build-home', n); } catch { try { return ctx.sym('build-bank3', n); } catch { return ctx.sym('build-bank4', n); } } } };
  const msgNames = new Map();
  for (const n of parseSyms(SYM_FILES.map((f) => Buffer.from(ctx.file(f)).toString('utf8'))).order) if (n.startsWith('V2_MSG_')) { try { msgNames.set(sym(n), n.slice(7)); } catch { /* removed */ } }
  try { msgNames.set(sym('V2_MSG_NOTYET'), 'NOTYET'); } catch { /* before P2.3 */ }   // P2.3: LeapNext's own message (compile error 72), not in Leap's .sym files
  return makeEnv({ read: (p) => ctx.file(p), newMachine: () => { const m = ctx.machine('full', { images: 'build' }); if (watch) watch.push(stockAccess(m, { boot: bootFill(sym) })); return m; }, glyphFile, symbols: { sym, msgNames } });
}

// ---- P4.2 (docs/parts/P4.2.md 8.1, plan review M2): the canary. Leap's method [R vendor/leap/tools/qual/qcanary.py:1-12, 24-27]: the spans of fixed RAM that no cell lives in are filled with $A5 after the boot and before
// the program runs; after the run (before the screen is read: reading the screen writes nothing) any changed byte is a stale absolute address, a write through a pointer that missed, or a buffer overrun, and fails the unit naming the address.
// LeapNext-ONLY: the spans are LeapNext's layout (a span is live sysvars on Leap), so the hook is given by unitRun alone; runCase takes it as opts.onRunMachine and the ORACLE NEVER PASSES ONE, so baseline.lock.json is unchanged.
// The spans are listed by layout. 'pre' = the build before P4.2 moved the cells (only what was already dead); 'post' = the layout of docs/parts/P4.2.md 1.2. The hole $F000-$F00F is NEVER watched (the corpus case addr.usr_unsigned
// pokes $F000-$F003 and calls it), nor are the UDG table ($F180-$F227, cases poke it), the P3 cells in use, the stack or the pool and bytecode area (a program writes there).
// The watched spans follow the build's own layout: a span is dead RAM in every state of the P4.2 build order, or it is a cluster's VACATED old place and is watched once that cluster's base (RAM_*, SYSVARS_BASE, from the symbols) is in slot 7.
// Dead in every state: the computed gaps (below), the gaps of the P3 run, $BB00-$BD9E, $BED2-$BFFF, $F4F8-$F4FF (P6.1, P12.9).
// Vacated: $8000-$8259 (SYSVARS_BASE), $B600-$B6FF (RAM_VM), $B700-$B7FF (RAM_VM2), $B800-$B9FF (RAM_SYM and RAM_FOR), $BA00-$BAFF (RAM_CMP), $BD9F-$BDFF (RAM_DEC), $BE00-$BED1 (RAM_SHELL), $F228-$F3A7 (RAM_BUFS), $F3A8-$F3C7 (RAM_FN).
// P4.2 code review L3: the dead gaps inside $E000-$F0FF are COMPUTED from the layout file's bases and sizes (symbols RAM_*, *_SIZE, SYSVARS_BASE): everything in $E25A-$E7FF and $EB00-$F0FF that no cluster covers, less the
// hole $F000-$F00F (a corpus case pokes it). A cluster that shrinks or moves therefore leaves no unwatched dead byte. The spans outside that range stay literal (they are fixed by the P3 cells and the vacated Leap spans, not by this layout).
const CLUSTERS = [['SYSVARS_BASE', 'SYSVARS_SIZE'], ['RAM_FN', 'RAM_FN_SIZE'], ['RAM_FOR', 'RAM_FOR_SIZE'], ['RAM_VM2', 'RAM_VM2_SIZE'], ['RAM_MOT', 'RAM_MOT_SIZE'], ['RAM_HW', 'RAM_HW_SIZE'], ['RAM_UW', 'RAM_UW_SIZE'], ['RAM_VM', 'RAM_VM_SIZE'], ['RAM_SYM', 'RAM_SYM_SIZE'], ['RAM_BUFS', 'RAM_BUFS_SIZE'], ['RAM_SHELL', 'RAM_SHELL_SIZE'], ['RAM_CMP', 'RAM_CMP_SIZE'], ['RAM_DEC', 'RAM_DEC_SIZE'], ['RAM_WIN', 'RAM_WIN_SIZE'], ['RAM_MGR', 'RAM_MGR_SIZE'], ['RAM_MAP', 'RAM_MAP_SIZE'], ['RAM_HEAP', 'RAM_HEAP_SIZE'], ['RAM_GEN', 'RAM_GEN_SIZE'], ['RAM_STRTMP', 'RAM_STRTMP_SIZE'], ['RAM_KQ', 'RAM_KQ_SIZE'], ['RAM_HIST', 'RAM_HIST_SIZE'], ['RAM_ACACHE', 'RAM_ACACHE_SIZE'], ['RAM_TOKEN', 'TOKEN_BUF_LEN']];   // P6.1: RAM_TOKEN ($EE7E, 258 B) is a live cluster in the computed range;   // P4.3 plan review H1: the window cells are a named cluster, so the canary never overwrites them; P5.1: so are the manager's cells, bitmap and map (live from the boot); P5.4: the string heap's cells and the four string temporaries are live too
const subtract = (spans, [lo, hi]) => spans.flatMap(([a, b]) => (hi < a || lo > b ? [[a, b]] : [...(lo > a ? [[a, lo - 1]] : []), ...(hi < b ? [[hi + 1, b]] : [])]));
// P4.4-2 (note section 8 item 1): $C000-$DFFF, the retired EXROM's range; from P4.4b canarySpans takes the whole run region out again (runRegion).
// P4.7b (owner, 2026-12-13): the key ring $F531-$F53A and the command history $F740-$F7FF are live cells (RAM_KQ, RAM_HIST): the fixed spans shrank by exactly those bytes.
export const CANARY_FIXED = [[0xF505, 0xF510], [0xF51B, 0xF51F], [0xF53B, 0xF53F], [0xBB00, 0xBD9E], [0xBED2, 0xBFFF], [0xF4F8, 0xF4FF], [0xC000, 0xDFFF]];   // P6.1 (named change): $F228-$F4A7 is RAM_BUFS (640 B) and $F4A8-$F4D7 the line store's scratch SRC_SCR (48 B); the dead run was $F3C8-$F4FF, then $F4D8-$F4FF; P12.9 (named change): $F4D8-$F4F7 is KW_SPANS, the run is $F4F8-$F4FF
export function deadGaps(sym) {
  let g = [[0xE25A, 0xE7FF], [0xEB00, 0xF0FF]];
  g = subtract(g, [0xF000, 0xF00F]);
  for (const [base, size] of CLUSTERS) { const lo = sym(base), n = sym(size); if (lo === undefined || n === undefined) throw new Error(`canary: no symbol ${base} or ${size}`); g = subtract(g, [lo, lo + n - 1]); }
  return g;
}
export const CANARY_VACATED = [['RAM_VM', 0xB600, 0xB6FF], ['RAM_VM2', 0xB700, 0xB7FF], ['RAM_SYM', 0xB800, 0xB97D], ['RAM_FOR', 0xB97E, 0xB9FF], ['RAM_CMP', 0xBA00, 0xBAFF], ['RAM_DEC', 0xBD9F, 0xBDFF], ['RAM_SHELL', 0xBE00, 0xBED1]];   // P6.1: the RAM_BUFS and RAM_FN rows ($F228-$F3C7) are live cells again (RAM_BUFS is 640 B at Leap's own $F228)
export function canarySpans(sym) {
  const spans = [...deadGaps(sym), ...CANARY_FIXED].map((x) => x.slice());
  for (const [name, lo, hi] of CANARY_VACATED) if (sym(name) >= 0xE000) spans.push([lo, hi]);
  if (sym('SYSVARS_BASE') < 0xE000) spans.push([0xE000, 0xE259]);   // not moved yet: the destination is still dead
  // P4.3: the geometry is read from the build. $8000-$8259 is live from P4.3 (the pool top / the bytecode bank), so it is no longer a vacated span; what the move vacated: the gap between the pool top and the bytecode base (4a only), and the old
  // pool top and bytecode above the new code limit up to $B5FF (the storage kit's buffers $A000-$B4FF are used by storage units only, which carry no canary).
  const srcEnd = sym('V2_SOURCE_END'), codeBase = sym('V2_CODE_BASE'), codeLimit = sym('V2_CODE_LIMIT');
  if (codeBase > srcEnd) spans.push([srcEnd, codeBase - 1]);
  if (codeLimit <= 0xB5FF) spans.push([codeLimit, 0xB5FF]);
  return runRegion(sym, spans);
}
// P4.4b (plan review M1): from RUN_BASE to $DFFF is the run region (tables and control stack up to RUN_TOP, then the paged operand stack), so no span stays in it, computed from the build's symbols.
// What stays watched there: the last byte of each of the four operand-stack pages ($xxFF), which no entry ever uses (85 entries of 3 B).
function runRegion(sym, spans) {
  let base, top;
  try { base = sym('RUN_BASE'); top = sym('RUN_TOP'); } catch { return spans; }   // before P4.4b the build has no run region
  if (base === undefined || top === undefined) return spans;
  return [...subtract(spans, [base, 0xDFFF]), ...[0, 1, 2, 3].map((p) => [top + p * 256 + 255, top + p * 256 + 255])];
}
export const canaryFill = (m, spans) => { for (const [lo, hi] of spans) m.memory.ram.fill(0xA5, lo, hi + 1); };
export const canaryDirty = (m, spans) => { const bad = []; for (const [lo, hi] of spans) for (let a = lo; a <= hi; a++) if (m.memory.ram[a] !== 0xA5) bad.push(a); return bad; };
const hexA = (a) => '$' + a.toString(16).toUpperCase().padStart(4, '0');
export const canaryText = (bad) => `canary: ${bad.length} watched byte(s) changed, first ${bad.slice(0, 4).map(hexA).join(' ')}`;
// One T3r case on LeapNext with the canary: -> { got, bad } (bad = the changed addresses, ascending).
export function canaryRun(env, kase, spans = canarySpans(env.sym), opts = {}) {
  let m = null;
  const got = runCase(env, kase, 'run', { ...opts, onRunMachine: (mm) => { m = mm; canaryFill(mm, spans); } }).t3r;
  return { got, bad: canaryDirty(m, spans), m };
}

// The shared body of a T3 unit: the case, its baseline, one run, the comparison.
export function unitRun(ctx, tier, id) {
  const [set, ...rest] = id.split(':'), cid = rest.join(':');
  // P3.6: the display watch is off, so "the ROM never touches the stock screen $4000-$5AFF" is proved by watching the CPU's bus on every machine of the case (tools/machine.mjs stockAccess);
  // the case's own POKE/PEEK/USR are the user's and are counted apart (none of the 953 has one in range). Also: every write to the link register $45 is 0.
  const watch = [];
  const kase = ctx.case(set, cid), base = ctx.baseline(tier, id), env = ctxEnv(ctx, watch);
  // P4.2: a T3r unit carries the canary (the T3c compile-only unit does not run the program)
  let got, dirty = [];
  if (tier === 't3r') ({ got, bad: dirty } = canaryRun(env, { ...kase, packages: [] }));
  else got = runCase(env, { ...kase, packages: [] }, 'compile')[tier];   // P2.1: no package registry; the case runs without its packages
  const unit = `${tier}:${id}`, res = compare(tier, kase, base, got, unit, ctx.expected(unit));
  const stockBad = watch.map((w) => stockAccessBad(w.stop())).filter(Boolean);   // stop the watches first (a unit that returns with a watch running is "displaced")
  if (dirty.length) return { pass: false, detail: `${canaryText(dirty)}${res.pass ? '' : ' | ' + describe(res.diffs)}` };
  if (stockBad.length) return { pass: false, detail: `stock screen touched: ${stockBad[0]}${res.pass ? '' : ' | ' + describe(res.diffs)}` };
  const note = res.excused.length ? ` (${res.excused.length} field(s) excused by expected_diffs: ${res.excused.map((e) => `${e.field} [${e.entry.part ?? ''} ${e.entry.reason ?? ''}]`).join(', ')})` : '';
  return { pass: res.pass, detail: res.pass ? `${tier} equal to baseline${note}` : describe(res.diffs) };
}
export { putStore, snap as snapScreen };   // P3.2: the manual-example procedure (tests/lib/manual-ex.mjs) uses them
export { classify, classReason, CLASSES, trimNumTokens } from './classes.mjs';   // P3.1: the expected-difference classes (the generator and t2:p31-excused-count use the same function)

// P4.2 (docs/parts/P4.2.md 8.1): the corpus `post` check of the four crash.* cases, as a T2 unit on LeapNext's layout. Leap's `_post_store_intact` [R vendor/leap/tools/qual/corpus.py:760-762] reads PROG_END after the run and
// wants it above PROG_AREA_START (the program store is kept, not emptied by a reset). The check reads both through the SYMBOLS, so it follows any move of the cells; PROG_END after the run must also equal PROG_END before it
// (nothing in these programs edits the store). The output equality of the case is T3r's own unit. Control: PROG_END forced to PROG_AREA_START reads EMPTIED.
export function storeKeptUnit(ctx, id) {   // P6.1: the store is the source chain: kept = its lines are still held (SRC_LINES), unchanged by the run; the control empties the chain
  const env = ctxEnv(ctx), kase = { ...ctx.case('corpus', id), packages: [] }, S = env.sym;
  let m = null, before = null;
  const rd = (mm) => readLines(mm, S).join('\n');
  runCase(env, kase, 'run', { onMachine: (mm) => { m = mm; before = rd(mm); } });
  const after = rd(m), n = readLines(m, S).length, bad = [];
  if (n === 0) bad.push('the program store is EMPTIED');
  if (after !== before) bad.push('the stored lines changed over the run');
  freeAll(m, S);   // the control
  if (readLines(m, S).length !== 0) bad.push('control: an emptied store still reads as kept');
  return { pass: bad.length === 0, detail: bad.length ? bad.join('; ') : `${id}: ${n} stored lines kept, unchanged by the run; control reads EMPTIED` };
}
