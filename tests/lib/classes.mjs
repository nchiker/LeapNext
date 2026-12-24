// P3.1: the classes of expected differences that the text driver makes in T3r (docs/parts/P3.1.md section 6), and the ONE function that decides whether a differing
// (unit, field) is explained. tools/gen-expected-diffs.mjs calls it for every difference no reserved-word pin explains and REFUSES (exit 1, no file) when it returns null;
// t2:p31-excused-count calls the same function with a planted difference that it must refuse. Each class has a detector on the case text or on the oracle's data and the
// fields it may excuse. Nothing here is a wildcard: the generator writes one exact entry per (unit, field).
const SCREEN_FIELDS = (f) => /^rows\[\d+\]$/.test(f) || f === 'pixels' || f === 'attrs' || f === 'attrs2' || f === 'purity';
// P5.2: class K is these cases only
const K_CASES = new Set(['corpus:arr.dim_var', 'corpus:arr.dim_2d', 'corpus:arr.dim_huge', ...[8000, 16000, 16500, 20000, 32767].map((n) => `corpus:dim.big.${n}`),
  ...['1000x32', '3000x32', '2100x32', '300x255'].map((s) => `corpus:dim.bigstr.${s}`), 'manual:app.cerr.ce34', 'manual:app.verr.ve64']);
// P5.3: arrays hold full numbers: these four stopped with error 11 in Leap (a float stored in, or read into, an array) and now run
const K_FLOAT = new Set(['corpus:arr.float_value', 'corpus:arr.promoted_value', 'corpus:mem.float_store', 'manual:app.verr.ve11']);
// P5.4: class S is these cases only
const S_CASES = new Set(['corpus:str.instr', 'corpus:lit.str.32', 'manual:app.cerr.ce70', 'corpus:str.concat_cap', 'corpus:print.wrap', 'manual:con.str.1']);
// P7.2: class G is these cases only (the old forms and the words used as names, as found at step 3)
const G_CASES = new Set(['corpus:proc.fn_arg2', 'corpus:pkg.sprite.cycle', 'corpus:pkg.sprite.badslot', 'corpus:pkg.sprite.move_restore', 'corpus:ns.hit', 'manual:kw.grab.1', 'manual:kw.hide.1', 'manual:kw.move.1', 'manual:kw.show.1', 'manual:pkg.sprite.1', 'manual:pkg.sprite.2', 'manual:pkg.sprite.3', 'manual:prog.ship.1', 'manual:app.verr.ve15.g', 'manual:app.verr.ve16', 'manual:app.verr.ve17', 'manual:app.verr.ve18', 'manual:app.verr.ve19', 'manual:app.verr.ve20']);
// P12.1 (OD21, step 7): class J is these cases only (the one-line IF, `_` in names, `^`, INPUT into an array element, INT rounding down); each has its own outcome condition on the oracle
const J_COMPILE = new Set(['corpus:if.single_line', 'corpus:lex.ident.underscore', 'corpus:ns.pow', 'corpus:input.array']);
const J_DEL = new Set(['manual:kw.input.4']);   // OD21-f: DELETE in INPUT removes the last typed character (Leap kept it in the text)
const J_INT = new Set(['corpus:fn.int.fneg', 'corpus:fn.int.neg_trunc', 'manual:kw.int.1', 'manual:kw.plot.1', 'manual:prog.spiral.1']);
// P12.5 (step 9a): class T is these four cases only (several parameters and empty lists): the oracle stopped at a compile error on the head; each has the oracle's code and LeapNext's outcome
const T_CASES = new Map([['corpus:proc.two_params', [20, 0]], ['corpus:fn.def_two_args', [53, 0]], ['corpus:proc.no_params', [19, 0]], ['manual:app.cerr.ce19', [19, 16]]]);
// P12.5b (step 9b): class U is this case only (a DEF FN string function, `DEF FN s$(x) = "a"`): the oracle stopped at compile error 50; LeapNext compiles and runs it
const U_CASES = new Set(['corpus:fn.def_string']);
// Night fix A: class M is these cases only (a second DIM of an array with the same number of dimensions): the oracle stopped at compile error 38
const M_CASES = new Set(['corpus:arr.redim', 'corpus:clear.arrays', 'manual:app.cerr.ce38']);
const strip = (lines) => lines.join('\n').replace(/"[^"]*"/g, '""');
const word = (text, names) => new RegExp(`(?<![A-Za-z0-9_])(${names})(?![A-Za-z0-9_$])`, 'i').test(text);
const shows = (base) => (base.rows ?? []).slice(0, 23).some((r) => String(r).trim() !== '');   // the oracle's screen has text in rows 0-22

// An oracle cell that shows a character with ink equal to paper (the chip's "set = not paper" reads such a cell blank).
function inkEqualsPaper(base) {
  const a = base.attrs;
  if (typeof a !== 'string') return false;
  for (let r = 0; r < 23; r++) for (let c = 0; c < 32; c++) {
    const ch = (base.rows?.[r] ?? '')[c];
    if (ch === undefined || ch === ' ') continue;
    const b = parseInt(a.slice((r * 32 + c) * 2, (r * 32 + c) * 2 + 2), 16);
    if ((b & 7) === ((b >> 3) & 7)) return true;
  }
  return false;
}

// P6.5 part c (OD21): the number display trims. Leap prints four decimals always; LeapNext (from P6.5c) drops the trailing zeros of the fraction, then a bare '.', and prints `0` for what rounds to zero (no minus sign).
// The token is `-?\d+\.\d{4}`; PRINT items run together, so a digit after the four decimals starts the next item (1.50002 = 1.5000 then 2); the token starts at the leftmost digit run.
export const trimNumTokens = (row) => String(row).replace(/(-?)(\d+)\.(\d{4})/g, (_, sg, ip, fr) => { const f = fr.replace(/0+$/, ''), t = f ? `${ip}.${f}` : ip; return t === '0' ? '0' : sg + t; });
// Class Z: the LeapNext rows (witness.rec.rows, rows 0-22) equal the oracle's rows with every number token trimmed, and at least one row differs from the oracle's.
function numTrimmed(base, w) {
  const a = base?.rows, b = w?.rec?.rows;
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  let diff = false;
  for (let i = 0; i < 23; i++) {
    const o = String(a[i] ?? '').trimEnd(), n = String(b[i] ?? '').trimEnd(), want = trimNumTokens(o).trimEnd();
    if (n !== want) return false;
    if (n !== o) diff = true;
  }
  return diff;
}

export const CLASSES = [
  { id: 'M', name: 'DIM again', ends: 'permanent', tiers: ['t3c', 't3r'],
    reason: 'class M (night fix A, owner request): DIM of a name that has a DIM, with the same number of dimensions, is allowed (CLEAR then DIM was error 38), so the oracle\'s compile error 38 is gone: the program compiles and runs; the stop, the line, the message and the screen differ by construction',
    detect: (text, base, witness) => M_CASES.has(witness?.id) && base?.ce === 38 && witness?.rec?.ce === 0,
    fields: () => true },
  { id: 'U', name: 'P12.5b string functions', ends: 'permanent', tiers: ['t3c', 't3r'],
    reason: 'class U (P12.5b, step 9b): DEF FN name$ returns a string, so the oracle\'s compile error 50 (a name ending in $) is gone: the program compiles and runs, printing nothing; the stop, the message and the screen differ by construction',
    detect: (text, base, witness) => U_CASES.has(witness?.id) && base?.ce === 50 && witness?.rec?.ce === 0,
    fields: () => true },
  // P12.5 (step 9a): several parameters and empty lists. Detector exact: one of the four cases of T_CASES, the oracle's compile error and LeapNext's compile result (0, or 16 for the manual's PROC p() with no ENDP).
  { id: 'T', name: 'P12.5 several parameters and empty lists', ends: 'permanent', tiers: ['t3c', 't3r'],
    reason: 'class T (P12.5, step 9a): PROC and DEF FN take 0-8 parameters and CALL and FN 0-8 arguments, so two parameters (Leap: compile errors 20 and 53) and PROC p() (Leap: error 19) now compile and run; a PROC p() with no ENDP (manual:app.cerr.ce19) is now compile error 16 (end of source, line 2); the stop, the line, the message and the screen differ by construction',
    detect: (text, base, witness) => { const t = T_CASES.get(witness?.id); return !!t && base?.ce === t[0] && witness?.rec?.ce === t[1]; },
    fields: () => true },
  // P12.1 (OD21, step 7): the language changes of OD21 a-e. Detector exact: the case is one of J_COMPILE (the oracle stopped at the compile error Leap gave: 9 for a one-line IF, 2 for an underscore, 64 for ^ and for INPUT a(1))
  // or one of J_INT (the text calls INT(); the rounding differs, so the rows and the pixels do). Anything else stays a failure.
  { id: 'J', name: 'OD21 step 7 language changes', ends: 'permanent', tiers: ['t3c', 't3r'],
    reason: 'class J (OD21, step 7, P12.1): a one-line IF (IF c THEN statement, the body to the line end; Leap: compile error 9), _ inside a name (Leap: error 2), ^ as power (Leap: error 64), INPUT a(i) into an array element (Leap: error 64) now compile and run, and INT rounds down (INT(-3.5) = -4; Leap truncates toward zero), so the programs that print a negative INT, or plot with one, show different rows and pixels; DELETE typed in INPUT removes the last typed character (OD21-f; Leap kept it: manual:kw.input.4 shows "ac" where Leap shows "abc"); the compile error, the stop, the line, the message and the screen differ by construction',
    detect: (text, base, witness) => {
      const id = witness?.id;
      if (J_COMPILE.has(id)) return base?.ce === ({ 'corpus:if.single_line': 9, 'corpus:lex.ident.underscore': 2, 'corpus:ns.pow': 64, 'corpus:input.array': 64 })[id];
      if (J_DEL.has(id)) return (base?.rows ?? []).some((r) => /\babc\b/.test(String(r)));   // review nit 5: the oracle shows the kept "abc" (OD21-f: LeapNext shows "ac")
      return J_INT.has(id) && /(?<![A-Za-z0-9_$])INT\s*\(/i.test(text);
    },
    fields: (f, base, witness) => (J_COMPILE.has(witness?.id) ? ['ce', 'stop', 'line', 'bytecode', 'status', 've', 'msg'].includes(f) || SCREEN_FIELDS(f) : SCREEN_FIELDS(f)) },
  // P7.2 (OD17): the picture and sprite words are keywords now. Leap's cell sprites (GRAB slot,row,col,w,h; SHOW and MOVE slot,row,col; HIDE slot) are gone, and SHOW, MOVE, HIDE, GRAB, SPRITE are no longer free names.
  { id: 'G', name: 'cell sprites replaced', ends: 'permanent', tiers: ['t3c', 't3r'],
    reason: 'class G (cell sprites replaced, P7.2, OD17): SPRITE, MOVE, SHOW, HIDE and GRAB are the chip\'s sprite statements; Leap\'s package forms stop at compile error 64 or run with the new meaning (HIDE n and MOVE n,x,y), and a program that used one of the words as a name (PROC show) no longer compiles; HIT( and TOUCH( are built functions, where the oracle stopped at compile error 64',
    detect: (text, base, witness) => G_CASES.has(witness?.id) && (/(^|:|\bPROC\s|\bCALL\s)\s*(SPRITE|MOVE|SHOW|HIDE|GRAB)(?![A-Za-z0-9_$])/im.test(strip([text])) || /(?<![A-Za-z0-9_])(HIT|TOUCH)\s*\(/i.test(strip([text]))),
    fields: (f) => ['ce', 'stop', 'line', 'bytecode', 'status', 've', 'msg'].includes(f) || SCREEN_FIELDS(f) },
  // P6.5 part c (OD21): number display. Detector exact: every row is the oracle's row with its number tokens trimmed (see numTrimmed); the screen fields of such a case follow the row field. Anything else stays a failure.
  { id: 'Z', name: 'number display trimmed', ends: 'permanent', tiers: ['t3r'],
    reason: 'class Z (number display, P6.5 part c, OD21): Leap prints a number with four decimals always (3.5000, 65535.0000, -0.0000); LeapNext drops the trailing zeros of the fraction and a bare "." (3.5, 65535) and prints 0 for a value that rounds to zero (rounding unchanged); the LeapNext row equals the oracle row with every number token trimmed by that rule, and the pixels and attributes of the screen follow the row',
    detect: (text, base, w) => numTrimmed(base, w),
    fields: (f) => /^rows\[\d+\]$/.test(f) || ['pixels', 'attrs', 'attrs2', 'purity'].includes(f) },
  { id: 'O', name: 'OVER colour', ends: 'permanent',
    reason: 'class O (OVER colour): the chip keeps the old pixel colours where the letter has no bit and judges "paper" by the old record; Leap repaints the cell (PLAN 3.1 chip semantics; permanent)',
    detect: (text, base) => /(?<![A-Za-z0-9_])OVER\s+1/i.test(text) && word(text, 'INK|PAPER|BRIGHT|FLASH|INVERSE') && shows(base),
    fields: (f) => ['pixels', 'purity', 'attrs'].includes(f) },
  { id: 'I', name: 'INK = PAPER', ends: 'permanent',
    reason: 'class I (INK = PAPER): the chip reads "set = not paper", so a character in a cell whose ink equals its paper reads blank, and (P3.4, plan review M1) a pixel plotted with INK equal to its cell\'s paper is stored as the paper and is lost at the next recolour of that cell (PLAN 3.1 chip semantics, HW\'s accepted rule SCLD2_REGISTERS.md:112; permanent)',
    // text cells: the oracle's final screen; pixels: a witness recorded in the LeapNext run (a bank 4 pixel entry called with INK = PAPER on the narrow path, tests/lib/t3.mjs watchClash), because the final screen can look normal
    detect: (text, base, w) => inkEqualsPaper(base) || (w?.clash === true && !HICOLOUR.test(text)),   // a hi-colour MODE 1 program is class H's, even when it also plots with INK = PAPER
    fields: (f) => /^rows\[\d+\]$/.test(f) || f === 'pixels' },
  // ---- P3.3 (plan review finding 10): the words MODE and PALETTE are built. The oracle (Leap with its mode package unloaded or loaded) errors, or runs the hi-colour MODE 1 of OD15/OD17. ----
  // The text is checked with strings removed; MODE n is a statement `MODE <number>`, PALETTE a statement with four arguments.
  { id: 'B', name: 'word now built', ends: 'permanent', tiers: ['t3c', 't3r'],
    reason: 'class B (word now built, P3.3, P3.5, P5.5): MODE and PALETTE compile and run (opcodes 78 and 79), and so do CIRCLE, FILL, BLOCK, FRAME, INVERT and CPLOT (opcodes 80-85); the oracle stopped at compile error 2 (package unloaded) or ran Leap\'s package (run-time error 12 for a mode above 1; Leap\'s package statement is `22 nn` bytecode); and since P5.5 EXP, LN, ASN, ACS, ATN and BANKS are built functions (fn_index 34-39), where the oracle stopped at compile error 64; the bytecode, the error fields and the message differ by construction',
    detect: (text, base) => MODE_STMT.test(text) || FOUR_ARGS.test(text) || GFX5.test(NO_REM(text)) || (base?.ce === 64 && NUMFN.test(NO_REM(text))),
    // P3.3 code review M2: when the oracle did not run the program (its compile error ce is not 0, e.g. the package unloaded) its screen is not a hi-colour screen either: the screen fields differ because the word is now built
    fields: (f, base) => ['ce', 'stop', 'line', 'bytecode', 'status', 've', 'msg'].includes(f) || (SCREEN_FIELDS(f) && (base?.ce ?? 0) !== 0) },
  { id: 'F', name: 'PALETTE takes four arguments', ends: 'permanent', tiers: ['t3c', 't3r'],
    reason: 'class F (PALETTE takes four arguments, P3.3): LeapNext\'s PALETTE is HW\'s `PALETTE c,r,g,b` (PLAN 3.2); Leap\'s two-argument ULAplus form stops at compile error 22 (expected comma), where the oracle compiled it and ended in run-time error 14',
    detect: (text) => /(?<![A-Za-z0-9_])PALETTE\s+[^:,]+(,[^:,]+)?\s*(:|$)/i.test(text) && !/ULAPLUS/i.test(text),
    fields: (f) => ['ce', 'stop', 'line', 'bytecode', 'status', 've', 'msg'].includes(f) || SCREEN_FIELDS(f) },   // the screen too: the oracle ran the program to its run-time error, LeapNext stops at the compile error
  { id: 'H', name: 'hi-colour MODE 1', ends: 'permanent', tiers: ['t3r'],
    reason: 'class H (hi-colour MODE 1, OD15/OD17): LeapNext\'s MODE 1 is the chip\'s 16-colour 256x192 mode; Leap\'s hi-colour MODE 1 (8x1 attributes, PEEK of its attribute file) is an accepted break; the end screen differs',
    detect: (text) => HICOLOUR.test(text),
    fields: (f) => SCREEN_FIELDS(f) },
  { id: 'E', name: 'wide end screen, no oracle', ends: 'permanent', tiers: ['t3r'],
    reason: 'class E (wide end screen, P3.3): the program ends in MODE 3-6 (64 columns or 48 rows), which has no stock layout and no oracle; the end screen is checked by its own units (t2:p33-modes), not by T3',
    detect: (text) => WIDE_MODE.test(text),
    fields: (f) => SCREEN_FIELDS(f) },
  // ---- P4.2 (docs/parts/P4.2.md 1.4 item 4; PLAN 1.7 B2): the system variables moved from $8000 to slot 7. A program that PEEKs or POKEs the old system-variable block $8000-$8259 (32768-33369) reads or writes a cell that is
  // no longer there. The detector keys on the CASE TEXT and the ADDRESS (not on a value: under the canary the vacated byte reads $A5, not 0, plan review M2); it excuses the screen fields only (the printed number differs).
  // Corpus cases of this shape (read from out/baseline/cases.json): tag.pause_frames (PEEK 33141 = FRAMES $8175); it is tagged `timing`, so T3r does not compare its screen and no entry is needed (the generator decides).
  { id: 'B2', name: 'system-variable addresses moved', ends: 'permanent', tiers: ['t3r'],
    reason: 'class B2 (system-variable addresses moved from $8000 to slot 7, P4.2; PLAN 1.7): the program PEEKs or POKEs a cell of the old system-variable block $8000-$8259 (32768-33369), which now holds no cell; Leap reads its live value, LeapNext a dead byte; permanent',
    detect: (text) => touchesOldSysvars(text),
    fields: (f) => /^rows\[\d+\]$/.test(f) || f === 'pixels' || f === 'attrs' || f === 'attrs2' },
  // ---- P4.3 (docs/parts/P4.3.md 5.2; plan review M4): segment 2 and the Array Store are 7,168 B (was 7,424) and the pool is 9,216 B (was 9,211): FREE(1) prints 7,168 and FREE() prints 5 more. The detector keys on the case text
  // (FREE called with a bracket); the printed digits change, so the text rows and the screen hash differ (attrs do not). Cases that print FREE in the oracle: manual:kw.free.1, manual:mem.free.1, manual:mem.free.2 (the corpus fn.free* cases only compare FREE() > 1000).
  // ---- P4.4b (docs/parts/P4.4b.md 5; owner ruling Q1): FREE() is the free pool, $8000 - ARRAYS_END: the run tables and the control stack left the pool. Before class L, so a case that calls FREE() is R; FREE(1) alone stays L.
  // ---- P5.2 (docs/parts/P5.2.md 6): arrays in the data space. K before D: a case whose outcome changed is K; only a changed bytecode of a case that compiles is D.
  { id: 'K', name: 'array limits lifted', ends: 'permanent', tiers: ['t3c', 't3r'],
    reason: 'class K (lifted array limits, P5.2): arrays are in the data space, DIM takes expressions and up to four dimensions, so a case where Leap stopped at compile error 34 or 37 in a DIM, or at run-time error 64 (OUT OF MEMORY) for an array, now runs or ends in another error; since P5.3 elements hold full numbers, so the four cases where Leap stopped with error 11 for a float element run; permanent',
    detect: (text, base, witness) => K_CASES.has(witness?.id) && word(text, 'DIM') && (base?.ce === 34 || base?.ce === 37 || base?.ve === 64),
    fields: (f) => ['ce', 'stop', 'line', 'bytecode', 've', 'msg', 'attrs', 'pixels'].includes(f) || /^rows\[\d+\]$/.test(f) },
  // P5.3: the float-element cases, the same class in T3r only (their bytecode difference stays class D)
  { id: 'K', name: 'array limits lifted', ends: 'permanent', tiers: ['t3r'], reason: null,
    detect: (text, base, witness) => K_FLOAT.has(witness?.id) && word(text, 'DIM') && base?.ve === 11,
    fields: (f) => ['ve', 'msg', 'pixels'].includes(f) || /^rows\[\d+\]$/.test(f) },
  // P5.4 (plan review M5): class S is these six cases only, each with its own outcome condition on the oracle
  { id: 'S', name: 'strings to 255 and INSTR', ends: 'permanent', tiers: ['t3c', 't3r'],
    reason: 'class S (strings and INSTR, P5.4): a string holds 255 characters (Leap 31), a literal of 32 or more is no longer compile error 70, and INSTR is a built function (Leap: compile error 64), so the six cases that touch those limits differ: corpus:str.instr, corpus:lit.str.32, manual:app.cerr.ce70, corpus:str.concat_cap, corpus:print.wrap, manual:con.str.1',
    detect: (text, base, witness) => {
      const id = witness?.id;
      if (!S_CASES.has(id)) return false;
      if (id === 'corpus:str.instr') return base?.ce === 64 && word(text, 'INSTR');
      if (id === 'corpus:lit.str.32' || id === 'manual:app.cerr.ce70') return base?.ce === 70;
      return base?.ce === 0 && (base?.ve ?? 0) === 0;
    },
    // review L4: a field list per case (the union of that case's entries); `ce`, `bytecode` and `ve` are never excused for the three cases that compile and run on both sides
    fields: (f, base, witness) => {
      const id = witness?.id, rows = /^rows\[\d+\]$/.test(f);
      if (id === 'corpus:str.instr' || id === 'corpus:lit.str.32' || id === 'manual:app.cerr.ce70') return ['ce', 'stop', 'line', 'bytecode', 'msg', 'attrs', 'pixels'].includes(f) || rows;
      if (id === 'corpus:str.concat_cap' || id === 'corpus:print.wrap' || id === 'manual:con.str.1') return f === 'pixels' || rows;
      return false;
    } },
  // class N (nesting limit, P6.3: ce60's line 212 -> 159) RETIRED at P6.5: ELSEIF rewrote the block IF, which keeps no slot on the Z80 stack (4 B a level, 317 levels), so manual:app.cerr.ce60 (300 nested IFs) compiles and runs: class Y.
  // P6.5 (owner decision under the night rules, OD11 / OD21): the block IF nesting limit is a memory limit and is lifted; PLAN 7.2's "must keep its error" line for ce60 is the owner's file (listed in docs/parts/P6.5.md as "PLAN edit needed").
  { id: 'Y', name: 'block IF nesting lifted', ends: 'permanent', tiers: ['t3c', 't3r'],
    reason: 'class Y (block IF nesting lifted, P6.5, OD11 / OD21): Leap stops manual:app.cerr.ce60 (300 nested block IFs) at compile error 60, the Z80 stack floor (212 levels); LeapNext keeps no IF slot on the Z80 stack (the open slots are threaded through the placeholders, ELSEIF), so 317 levels compile and the 300 nested IFs compile and run to their end; the compile error, the stop, the line, the message and the screen are the fields that differ; that case id only, and only where the oracle stopped at compile error 60',
    detect: (text, base, witness) => witness?.id === 'manual:app.cerr.ce60' && base?.ce === 60,
    fields: () => true },
  // P6.5: ELSEIF is a built word. The oracle stopped at compile error 2 (an unknown word); the two corpus cases that use it compile and run (corpus:if.elseif_kw, corpus:ns.elseif). The text is checked with strings removed.
  { id: 'X', name: 'ELSEIF now built', ends: 'permanent', tiers: ['t3c', 't3r'],
    reason: 'class X (ELSEIF now built, P6.5): ELSEIF is the arm of a block IF (the bytecode of ELSE IF ... ENDIF ENDIF); Leap has no such word and stopped at compile error 2 (it read ELSEIF as an unknown name); the compile error, the stop, the line, the message, the screen and the run-time fields differ because LeapNext compiles and runs the program',
    detect: (text, base) => base?.ce === 2 && word(NO_REM(text), 'ELSEIF'),
    fields: (f) => ['ce', 'stop', 'line', 'bytecode', 'status', 've', 'msg'].includes(f) || SCREEN_FIELDS(f) },
  // P6.2b (OD21 / D10; plan review Q7, D-W7): class W is these two cases only. The oracle stops at compile error 1 (more than 251 numeric names) or 39 (more than 255 arrays); LeapNext compiles and runs them (wide ids).
  { id: 'W', name: 'wide ids (more names)', ends: 'permanent', tiers: ['t3c', 't3r'],
    reason: 'class W (wide ids, P6.2b, OD21 / D10): Leap\'s one-byte ids stop manual:app.cerr.ce1 at compile error 1 (a 252nd numeric name) and manual:app.cerr.ce39 at compile error 39 (a 256th array); LeapNext numbers and strings take 4,032 names and arrays 4,095 (16-bit ids, the cold wide opcodes 109-119), so both programs compile and run to their end; the compile error, the stop, the line, the message and the screen are the fields that differ; the two case ids only, and only where the oracle stopped at that compile error',
    detect: (text, base, witness) => (witness?.id === 'manual:app.cerr.ce1' && base?.ce === 1) || (witness?.id === 'manual:app.cerr.ce39' && base?.ce === 39),
    fields: () => true },
  { id: 'V', name: 'recursion limit lifted', ends: 'permanent', tiers: ['t3r'],
    reason: 'class V (recursion limit lifted, P6.4): manual:app.verr.ve6 (CALL r(5000)) ends in error 6 on Leap, whose control stack is the pool; from P6.4 the control stack spills to claimed banks (blocks of at most H/2, one a bank, at most SPILL_MAX = 16 banks, about 10,600 levels of 13 B), so the program runs to its end. The printed message and the error are the fields that differ. corpus:proc.runaway is not in this class: it still ends in error 6, with the same screen as Leap (PLAN 5.1 P6.4, PLAN 7.2)',
    detect: (text, base, witness) => witness?.id === 'manual:app.verr.ve6' && base?.ve === 6,
    fields: (f) => f === 've' || f === 'msg' },
  // class D (array bytecode format, P5.2) RETIRED at P6.3: the T3c bytecode field is no longer compared (a code address is [lo][hi][bank]); t2:p63-bytecode-translate guards the compile instead.
  { id: 'R', name: 'run tables outside the pool', ends: 'permanent', tiers: ['t3r'],
    reason: 'class R (run region, P4.4b; since P5.2 FREE() is the free data space, and since P5.5 its real figure: 458,720 on a fresh 512K machine, a float above 32,767; P6.1: (55 - n) x 8,192 - 32 with n source blocks held, 442,336 with one: the block and the floor bank being 16,384 B): at P4.4b FREE() was the free pool ($8000 - ARRAYS_END); the run tables (148 B on an empty machine, more with symbols) and the control stack are at $A000-$DBFF now, so FREE() is larger than Leap\'s by them (and by class L\'s 5 B) and does not fall with recursion depth until the stack passes the spill point (P6.4: the free banks are then drained by 8,192 B a spill block while frames are spilled, and given back at the exit); PLAN 1.4',
    detect: (text) => /(?<![A-Za-z0-9_$])FREE\s*\(\s*\)/i.test(text),
    fields: (f) => /^rows\[\d+\]$/.test(f) || f === 'pixels' },
  { id: 'L', name: 'changed memory sizes', ends: 'permanent', tiers: ['t3r'],
    reason: 'class L (changed memory sizes, P4.3): FREE(1) was 7,168 at P4.3 (Leap 7,424) and gives the figure of FREE() since P5.3 (the free data space, the real figure since P5.5, (55 - n) x 8,192 - 32 with n source blocks since P6.1, 442,336 with one; segment 2 is unused) and FREE() is 5 B larger (pool 9,216 B, was 9,211 B); PLAN 3.3; the printed number differs',
    detect: (text) => /(?<![A-Za-z0-9_$])FREE\s*\(/i.test(text),
    fields: (f) => /^rows\[\d+\]$/.test(f) || f === 'pixels' },
];
// P3.3 code review L3: the statement detectors are anchored at a statement start (line start, `:`, THEN, ELSE), so a variable called mode (`IF mode THEN`) is not a MODE statement.
const STMT = '(?:^|:|(?<![A-Za-z0-9_])THEN|(?<![A-Za-z0-9_])ELSE)\\s*';
const MODE_STMT = new RegExp(STMT + 'MODE\\s+[-0-9A-Za-z(]', 'im');
const HICOLOUR = new RegExp(STMT + 'MODE\\s+1(?![0-9])', 'im');
const WIDE_MODE = new RegExp(STMT + 'MODE\\s+[3-6](?![0-9])', 'im');
const NUMFN = /(?<![A-Za-z0-9_$])(?:EXP|LN|ASN|ACS|ATN|BANKS)(?![A-Za-z0-9_$])/i;   // P5.5: the six functions are built; in a case the oracle stopped at compile error 64
const GFX5 = /(?<![A-Za-z0-9_$])(?:CIRCLE|FILL|BLOCK|FRAME|INVERT|CPLOT)(?![A-Za-z0-9_$])/i;   // P3.5: the six words are keywords now, so also a variable of that name (FOR frame = ...) stops at a compile error (COPY is new, no oracle case)
// P4.2: a PEEK/POKE/DEEK/DOKE/USR (or a bare number) whose literal address is in the old system-variable block; `a + n` forms (addr.promoted_poke: 33370 = $825A, the first pool byte) are outside it.
const touchesOldSysvars = (text) => [...text.matchAll(/(?<![A-Za-z0-9_$])(?:PEEK|POKE|DEEK|DOKE|USR)\s*\(?\s*(\d{4,5})(?![0-9.])/gi)].some((m) => Number(m[1]) >= 0x8000 && Number(m[1]) <= 0x8259);
const NO_REM = (text) => text.replace(/(?<![A-Za-z0-9_$])REM(?![A-Za-z0-9_$]).*$/gim, '');   // P3.5 code review L4: REM text is not code (a comment that says "fill" must not make a difference class B)
const FOUR_ARGS = /(?<![A-Za-z0-9_])PALETTE\s+[^:,]+(,[^:,]+){3}(\s*:|$)/i;

// -> the class id that explains the difference, or null (REFUSE). k = the case ({ lines }), base = the oracle's t3r record, d = { field, want, got }, tier = 't3c' or 't3r' (default), witness = { clash } of the LeapNext run (P3.4).
export function classify(k, base, d, tier = 't3r', witness = null) {
  const text = strip(k.lines ?? []);
  for (const c of CLASSES) if ((c.tiers ?? ['t3r']).includes(tier) && c.fields(d.field, base, witness) && c.detect(text, base, witness)) return c.id;
  return null;
}
export const classReason = (id) => CLASSES.find((c) => c.id === id).reason;
