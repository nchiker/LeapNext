// P3.1: the classes of expected differences that the text driver makes in T3r (docs/parts/P3.1.md section 6), and the ONE function that decides whether a differing
// (unit, field) is explained. tools/gen-expected-diffs.mjs calls it for every difference no reserved-word pin explains and REFUSES (exit 1, no file) when it returns null;
// t2:p31-excused-count calls the same function with a planted difference that it must refuse. Each class has a detector on the case text or on the oracle's data and the
// fields it may excuse. Nothing here is a wildcard: the generator writes one exact entry per (unit, field).
const SCREEN_FIELDS = (f) => /^rows\[\d+\]$/.test(f) || f === 'pixels' || f === 'attrs' || f === 'attrs2' || f === 'purity';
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

export const CLASSES = [
  { id: 'W', name: 'watch-erase', ends: 'P3.4',
    reason: 'class W (watch-erase): a PLOT-family write redraws its cell from the graphics layer, so chip text in that cell is lost (P3.1 note 1.6); also the other way: text printed over a plotted cell leaves the old pixel in the graphics layer, so the next PLOT there brings it back and the text is gone (pinned in t2:p31-ghost; fixing it in the print loop costs about 27 T a PRINT, over the Leap cost); ends at P3.4',
    detect: (text, base) => word(text, 'PLOT|LINE|CPLOT|CIRCLE|FILL|BLOCK|INVERT') && shows(base),
    fields: (f) => /^rows\[\d+\]$/.test(f) || ['pixels', 'attrs', 'attrs2'].includes(f) },
  { id: 'P', name: 'POINT after text', ends: 'P3.4',
    reason: 'class P (POINT after text): POINT() reads the graphics layer only, so it does not see text pixels (P3.1 note 1.6); ends at P3.4',
    detect: (text, base) => /POINT\s*\(/i.test(text) && shows(base),
    fields: (f) => /^rows\[\d+\]$/.test(f) || ['msg', 'line', 'pixels', 'attrs', 'attrs2'].includes(f) },
  { id: 'O', name: 'OVER colour', ends: 'permanent',
    reason: 'class O (OVER colour): the chip keeps the old pixel colours where the letter has no bit and judges "paper" by the old record; Leap repaints the cell (PLAN 3.1 chip semantics; permanent)',
    detect: (text, base) => /(?<![A-Za-z0-9_])OVER\s+1/i.test(text) && word(text, 'INK|PAPER|BRIGHT|FLASH|INVERSE') && shows(base),
    fields: (f) => ['pixels', 'purity', 'attrs'].includes(f) },
  { id: 'I', name: 'INK = PAPER', ends: 'permanent',
    reason: 'class I (INK = PAPER): the chip reads "set = not paper", so a character in a cell whose ink equals its paper reads blank (PLAN 3.1 chip semantics; permanent)',
    detect: (text, base) => inkEqualsPaper(base),
    fields: (f) => /^rows\[\d+\]$/.test(f) || f === 'pixels' },
];

// -> the class id that explains the difference, or null (REFUSE). k = the case ({ lines }), base = the oracle's t3r record, d = { field, want, got }.
export function classify(k, base, d) {
  if (!SCREEN_FIELDS(d.field) && d.field !== 'msg' && d.field !== 'line') return null;
  const text = strip(k.lines ?? []);
  for (const c of CLASSES) if (c.fields(d.field) && c.detect(text, base)) return c.id;
  return null;
}
export const classReason = (id) => CLASSES.find((c) => c.id === id).reason;
