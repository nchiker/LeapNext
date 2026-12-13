// P3.3 t2:p33-modes: MODE 0-6 on the full machine: the chip's $41, the cells, the geometry; text at the last column and last row, wrap and scroll, CLS in the program's colours (PAPER 200),
// AT and TAB at the size of the mode, `PRINT ,` zones, MODE homing the print position, and the 7 invalid values (error 12, no chip write). Expectations are computed here: the glyph bytes from FONT_TABLE
// (through TXT_GLYPH) and the ink/paper of the cell; nothing is pinned against a hash recorded from the build (plan review finding 21).
import { pathToFileURL } from 'node:url';
import { LINK_NORMAL, textKit, chipWide, chipState, chipReg, chipRecord, peek, typeKeys, runUntil, portTrace } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 300_000_000 }); if (runUntil(m, [iok], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  const cell = (n) => peek(m, S(n), 1)[0];
  const fin = () => { for (let i = 0; i < 2; i++) { typeKeys(m, SY, [13], { maxInstr: 300_000_000 }); runUntil(m, [iok], { maxInstr: 300_000_000 }); } };   // ENTER ends the INPUT; the next key leaves the end-of-run wait for the editor
  const rom = ctx.file('out/build/leapnext-0.rom'), ft = S('FONT_TABLE');
  const glyph = (ch) => { const c = ch.charCodeAt(0); if (!/[A-Za-z]/.test(ch)) throw new Error('glyph: letters only'); return [...rom.subarray(ft + 8 * (c - 54), ft + 8 * (c - 54) + 8)]; };   // TXT_GLYPH's index rule for letters: A 65 -> 11, a 97 -> 43
  return { S, SY, m, K, iok, type, cell, glyph, fin }; };
const GEO = { 1: [32, 24, 16], 2: [32, 24, 256], 3: [64, 24, 16], 4: [64, 24, 256], 5: [64, 48, 16], 6: [64, 48, 256] };
const SCALE = { 1: 0, 2: 0, 3: 1, 4: 1, 5: 3, 6: 3 };

export default async function run(ctx) {
  const bad = [], notes = [];
  const T = SETUP(ctx), { m, type, cell, glyph, fin } = T;
  const hex = (a) => a.map((b) => b.toString(16).padStart(2, '0')).join('');
  // each mode: the program stays in the mode (INPUT waits inside the VM), so the editor's return does not undo it
  for (const n of [0, 1, 2, 3, 4, 5, 6]) {
    const chip = n === 0 ? 2 : n, [cols, rows, colours] = GEO[chip];
    type(`:MODE ${n}: PRINT "AB": INPUT a$`);
    const s = chipState(m);
    if (s.mode !== chip || chipReg(m, 0x41) !== chip) bad.push(`MODE ${n}: chip $41 is ${chipReg(m, 0x41)}, want ${chip} (the CLS must not put the chip back to mode 2)`);
    if (s.link !== LINK_NORMAL || chipReg(m, 0x5A) !== SCALE[chip]) bad.push(`MODE ${n}: $45 ${s.link}, $5A ${chipReg(m, 0x5A)}, want 0 and ${SCALE[chip]}`);
    if (cell('TXT_MODE') !== chip || cell('TXT_COLS') !== cols || cell('TXT_ROWS') !== rows) bad.push(`MODE ${n}: cells ${cell('TXT_MODE')}/${cell('TXT_COLS')}/${cell('TXT_ROWS')}, want ${chip}/${cols}/${rows}`);
    const w = chipWide(m);
    if (w.shape.cols !== cols || w.shape.rows !== rows || w.shape.colours !== colours) bad.push(`MODE ${n}: shape ${JSON.stringify(w.shape)}`);
    for (const [c, ch] of [[0, 'A'], [1, 'B']]) { const g = hex(w.cell(0, c).bytes), want = hex(glyph(ch)); if (g !== want) bad.push(`MODE ${n}: cell 0,${c} is ${g}, want ${ch} ${want}`); }
    if (hex(w.cell(0, 2).bytes) !== '0000000000000000') bad.push(`MODE ${n}: cell 0,2 is not blank`);
    const r = w.cell(1, 0); if (r.paper !== 7 || r.ink !== 0) bad.push(`MODE ${n}: the cleared cell records ink ${r.ink} paper ${r.paper}, want 0 and 7`);
    fin();
    if (n === 1) notes.push('MODE 1-6 each: $41 = m (a CLS leaves the mode), $45 = 0, $5A scale, cells, shape, text "AB" read back cell by cell against the font, cleared cells ink 0 paper 7');
  }
  // the last column and the wrap, then the last row and the scroll, per mode
  for (const n of [1, 2, 3, 4, 5, 6]) {
    const [cols, rows] = GEO[n];
    type(`:MODE ${n}: AT 0,${cols - 1}: PRINT "XY";: INPUT a$`);
    let w = chipWide(m);
    if (hex(w.cell(0, cols - 1).bytes) !== hex(glyph('X'))) bad.push(`MODE ${n}: X at the last column reads ${hex(w.cell(0, cols - 1).bytes)}`);
    if (hex(w.cell(1, 0).bytes) !== hex(glyph('Y'))) bad.push(`MODE ${n}: Y did not wrap to row 1 col 0 (${hex(w.cell(1, 0).bytes)})`);
    fin();
    type(`:MODE ${n}: AT 5,0: PRINT "M";: AT ${rows - 1},0: PRINT "Z": INPUT a$`);
    w = chipWide(m);
    // Z was printed on the last row; the newline after it scrolled everything up one row: M is on row 4, Z on rows-2, the last row blank in paper 7
    if (hex(w.cell(4, 0).bytes) !== hex(glyph('M'))) bad.push(`MODE ${n}: after the scroll M reads ${hex(w.cell(4, 0).bytes)} on row 4`);
    if (hex(w.cell(rows - 2, 0).bytes) !== hex(glyph('Z'))) bad.push(`MODE ${n}: Z on row ${rows - 2} reads ${hex(w.cell(rows - 2, 0).bytes)}`);
    if (hex(w.cell(rows - 1, 0).bytes) !== '0000000000000000') bad.push(`MODE ${n}: the last row is not blank after the scroll`);
    if (w.cell(rows - 1, 0).paper !== 7) bad.push(`MODE ${n}: the new bottom row's paper is ${w.cell(rows - 1, 0).paper}, want 7 ($38)`);
    fin();
    if (n === 1) notes.push('per mode: a letter at the last column, the wrap to the next row, a print on the last row and the scroll of exactly one row (the last row blank, paper 7)');
    // code review M3.1: after the scroll the print row stays the LAST row of the mode (VM_ADVANCE_OUTPUT_ROW uses TXT_ROWS-1, not 23): the next PRINT goes to the last row, then scrolls again
    type(`:MODE ${n}: AT ${rows - 1},0: PRINT "Z": PRINT "W": INPUT a$`);
    w = chipWide(m);
    if (hex(w.cell(rows - 3, 0).bytes) !== hex(glyph('Z'))) bad.push(`MODE ${n}: two prints on the last row: Z reads ${hex(w.cell(rows - 3, 0).bytes)} on row ${rows - 3}`);
    if (hex(w.cell(rows - 2, 0).bytes) !== hex(glyph('W'))) bad.push(`MODE ${n}: two prints on the last row: W reads ${hex(w.cell(rows - 2, 0).bytes)} on row ${rows - 2} (the row after a scroll must be ${rows - 1})`);
    fin();
    // code review M3.2: AT with a row far past the end clamps to the last row of the mode (TXT_ROWS-1; Leap clamps to 23)
    type(`:MODE ${n}: AT 99,0: PRINT "Q";: INPUT a$`);
    w = chipWide(m);
    if (hex(w.cell(rows - 1, 0).bytes) !== hex(glyph('Q'))) bad.push(`MODE ${n}: AT 99,0 put Q at ${hex(w.cell(rows - 1, 0).bytes)} on row ${rows - 1} (the row clamps to TXT_ROWS-1)`);
    fin();
  }
  // AT and TAB at the size of the mode; PRINT , zones; MODE homes the position
  type(':MODE 5: AT 40,50: PRINT "Q";: TAB 70: PRINT "R";: INPUT a$');
  {
    const w = chipWide(m), q = hex(w.cell(40, 50).bytes), r = hex(w.cell(40, 6).bytes);   // TAB 70 wraps at 64: col 6, the row stays
    if (q !== hex(glyph('Q'))) bad.push(`MODE 5: AT 40,50 put Q at ${q} (row 40 col 50)`);
    if (r !== hex(glyph('R'))) bad.push(`MODE 5: TAB 70 (col 6) put R at ${r}`);
  }
  fin();
  type(':MODE 3: PRINT "a",: PRINT "b",: PRINT "c",: PRINT "d";: INPUT a$');
  {
    const w = chipWide(m), cols = [0, 16, 32, 48].map((c) => hex(w.cell(0, c).bytes)), want = ['a', 'b', 'c', 'd'].map((ch) => hex(glyph(ch)));
    if (cols.join() !== want.join()) bad.push(`MODE 3: PRINT , zones at 16, 32, 48: ${cols.join(' ')} want ${want.join(' ')} `);
  }
  fin();
  type(':MODE 6: AT 40,3: MODE 2: PRINT "H";: INPUT a$');
  { const w = chipWide(m); if (hex(w.cell(0, 0).bytes) !== hex(glyph('H'))) bad.push('MODE 6, AT 40,3, MODE 2, PRINT: the H is not at row 0 col 0 (MODE must home the print position)'); }
  fin();
  notes.push('MODE 5: AT 40,50 and TAB 70 (col 6); MODE 3: PRINT , zones 0, 16, 32, 48; MODE homes the position (row 40 in mode 6, then MODE 2 prints at 0,0)');
  // PAPER above 7 reaches CLS (plan review H3): the cleared cell's record and pixel colour
  for (const n of [2, 4, 6, 1, 3, 5]) {
    type(`:MODE ${n}: PAPER 200: INK 9: CLS: INPUT a$`);
    const w = chipWide(m), c = w.cell(2, 2), mask = GEO[n][2] - 1;
    if (c.paper !== (200 & mask) || c.ink !== (9 & mask)) bad.push(`MODE ${n}: PAPER 200: INK 9: CLS leaves record ink ${c.ink} paper ${c.paper}`);
    if (w.pixel(20, 20) !== (200 & mask)) bad.push(`MODE ${n}: PAPER 200: CLS paints pixel colour ${w.pixel(20, 20)}, want ${200 & mask}`);
    fin();
  }
  notes.push('PAPER 200: INK 9: CLS reaches the record and the pixels in every mode (the 16-colour modes keep the low 4 bits)');
  // code review M3.3: INVERSE swaps the 8-bit pair for the CLS too (B4_WINCOLX): INK 200, PAPER 5 with INVERSE 1 clears in paper 200, record ink 5
  for (const n of [2, 4, 6, 1, 3, 5]) {
    type(`:MODE ${n}: INVERSE 1: INK 200: PAPER 5: CLS: INPUT a$`);
    const w = chipWide(m), c = w.cell(2, 2), mask = GEO[n][2] - 1;
    if (c.paper !== (200 & mask) || c.ink !== (5 & mask)) bad.push(`MODE ${n}: INVERSE 1: INK 200: PAPER 5: CLS leaves record ink ${c.ink} paper ${c.paper}, want ${5 & mask} and ${200 & mask}`);
    if (w.pixel(20, 20) !== (200 & mask)) bad.push(`MODE ${n}: INVERSE 1: CLS paints pixel colour ${w.pixel(20, 20)}, want ${200 & mask}`);
    fin();
  }
  notes.push('after a scroll the next PRINT goes to the last row of the mode; AT 99,0 clamps to the last row; INVERSE 1 with INK 200 / PAPER 5 clears in paper 200 in every mode');
  // the invalid values: error 12, no write to the video registers
  for (const v of ['7', '-1', '258', '300', '1000']) {
    const tr = portTrace(m); let err;
    try { type(`:MODE ${v}`); } finally { tr.stop(); }
    const writes = tr.ev.filter((e) => e.w && e.sel === 0x41);   // (the error path itself writes $4A (R6) and the editor $45)
    err = peek(m, T.S('VM_ERROR_CODE'), 1)[0]; fin();
    if (err !== 12) bad.push(`MODE ${v}: run-time error ${err}, want 12`);
    // P4.7a: an immediate statement runs in 32 columns, so V2_COMPILE_RUN.go writes $41 = 2 once before it; MODE itself must write nothing
    if (writes.length !== 1 || writes[0].v !== 2) bad.push(`MODE ${v}: $41 writes ${writes.map((w) => w.v)} before the error, want only the RUN switch to 2`);
  }
  notes.push('MODE 7, -1, 258, 300, 1000: run-time error 12 and no write of the mode register $41 by MODE (only the switch to 2 before the statement)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p33-modes');
