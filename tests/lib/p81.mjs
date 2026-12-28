// P8.1 / P8.3 (docs/parts/P8.1.md 9): the shared kit of the p81 and p83 units: a full machine with a disk host, typed programs, the program's screen after a RUN, and the storage part's view.
import { typeKeys, runUntil, runFrames, peek, screenRows, diskHost, part, partHandle, ROMS, chipText, chipWide, editorText, chipState } from '../../tools/machine.mjs';
import { LEAP_FONT, LEAP_ORDER } from '../../vendor/hw-core/tests/lib.mjs';

export { diskHost, part, partHandle };
export function kit(ctx, { disk = diskHost(), maxInstr = 400_000_000 } = {}) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  const m = ctx.machine('full', { images: 'build', disk: disk.host });
  if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('boot did not reach IO_READ_KEY');
  const iok = S('IO_READ_KEY');
  const wait = () => { if (runUntil(m, [iok], { maxInstr }).status !== 'HIT') throw new Error('no key wait'); };
  const key = (codes) => typeKeys(m, SY, codes, { maxInstr });
  const type = (s) => { key([...Buffer.from(s, 'latin1'), 13]); wait(); };
  // files-now: ENTER on the append line runs a FILES line at once. A program line FILES therefore ends with Up (stores it), then Down (back to the append line). Up does nothing in an empty program,
  // so a first line FILES goes in above a placeholder: CAPS SHIFT+ENTER inserts a line, ENTER stores it, and the placeholder is deleted.
  const press = (...names) => { for (const n of names) { key([S(n)]); wait(); } };
  const line = (s) => {
    if (!/^ *files($|[ "])/i.test(s)) { type(s); return; }
    if (peek(m, S('SRC_LINES'), 2).join() === '0,0') { type('REM'); press('KEY_CURSOR_UP', 'KEY_INSERT_LINE'); type(s); press('KEY_DELETE_LINE'); return; }
    key([...Buffer.from(s, 'latin1'), S('KEY_CURSOR_UP')]); wait(); press('KEY_CURSOR_DOWN');
  };
  const k = {
    m, S, SY, disk, type, key, wait,
    // a space dismisses the finished run's screen (or the error message); an error leaves the cursor on the failing line, so PAGE DOWN walks it to the append line before NEW
    program: (lines) => {
      if (k.ran) {
        key([32]); wait(); k.ran = false;
        const idx = S('CUR_EDIT_INDEX'), cnt = S('SRC_LINES'), pgdn = S('KEY_PAGE_DOWN');
        for (let i = 0; i < 400 && peek(m, idx, 2).join() !== peek(m, cnt, 2).join(); i++) { key([pgdn]); wait(); }
      }
      type('NEW'); lines.forEach(line);
    },
    run: () => { key([...Buffer.from('RUN', 'latin1'), 13]); wait(); runFrames(m, 2); k.ran = true; },
    go: () => key([...Buffer.from('RUN', 'latin1'), 13]),
    cell: (name, n = 1) => peek(m, S(name), n),
    err: () => peek(m, S('VM_ERROR_CODE'), 1)[0],
    text: () => screenRows(m).map((r) => r.trimEnd()),   // the program's screen, or the editor's when an error brought it back
    own: () => peek(m, S('FS_OWN'), 1)[0],
    user: () => peek(m, S('FS_USER'), 1)[0],
    ram: (kb) => { part(m, 0xC8, kb & 255); part(m, 0xC9, kb >> 8); part(m, 0xCA, 0); part(m, 0xCB, 0); part(m, 0xC2, 10); runFrames(m, 4); },
  };
  return k;
}
// A program that ran: the screen's non-empty rows.
export const rowsOf = (k) => k.text().filter((r) => r.trim() !== '');

// The rows of the screen as it is, in any mode (modes 5 and 6 through the chip's cells; a pattern that is no glyph is '?').
export function screen(m) {
  const mode = chipState(m).mode;
  if (mode === 4) return editorText(m);
  if (mode < 3) return chipText(m);
  const w = chipWide(m), glyphs = new Map([...LEAP_ORDER].map((ch, i) => [Array.from(ROMS.leap.home.subarray(LEAP_FONT + i * 8, LEAP_FONT + (i + 1) * 8)).join(), ch]));
  return Array.from({ length: w.shape.rows }, (_, r) => Array.from({ length: w.shape.cols }, (_, c) => { const b = w.cell(r, c).bytes.join(); return b === '0,0,0,0,0,0,0,0' ? ' ' : glyphs.get(b) ?? '?'; }).join('').trimEnd());
}
