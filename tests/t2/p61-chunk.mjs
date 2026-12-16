// P6.1 t2:p61-chunk (code review Q3b; plan review: the reader's evidence comes from here): the compile reader across block edges and at the buffer's limit, on the 512K machine, programs written as the ROM writes them (srcstore append):
//  1. a record ending in ':' as the last record of a block, its continuation first in the next block: one statement (PRINT 1 : PRINT 2 prints 1 and 2);
//  2. a compile error on the last line of a block and on the first line of the next, and on a line in the middle (control): the error cursor (CUR_EDIT_INDEX) is that line's index in each case;
//  3. a seeded program of 300 lines of every length (including 255 characters, one character and the empty line): at every CHUNK_REFILL entry the buffer holds at most 264 B (CHUNK_SIZE),
//     a buffer of 256 B or more is reached (the 3 B-left refill followed by a 255-character record), the chunk cells stay consistent, and the program prints the right sum;
//  4. slot 3 shows WIN_POOL_HI at every CHUNK_REFILL entry (so every earlier return put the pool back) and at the end of the run;
//  5. RUN of an empty program after an earlier RUN: no error, nothing printed, CHUNK_NEXT_REC 0, and the next program still runs.
import { pathToFileURL } from 'node:url';
import { fileKit, peek, w16, slotState, watchOuts, watchFetches } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';
import * as ss from '../../tools/srcstore.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), B3 = ctx.syms('build-bank3'), bad = [], notes = [];
  const fresh = () => { const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot(); return { m, F }; };
  const rowsOf = (F) => F.rows().map((r) => r.trim()).filter(Boolean);
  const reds = Array.from({ length: 31 }, (_, i) => ('REM ' + String(i).padStart(3, '0')).padEnd(255, 'x'));   // 31 x 258 B = 7,998 B; one line of 183 characters (186 B) fills block 1 to 8,184 B exactly
  const edge = (text) => text.padEnd(183, ' ');
  // 1. the continuation across the block edge
  { const { m, F } = fresh(); F.setProgram([...reds, edge('PRINT 1 ') .slice(0, 182) + ':', 'PRINT 2', 'PRINT 3']);
    const c = ss.chain(m, S);
    if (c.n !== 2 || c.headers[0].used !== 8184) bad.push(`set-up: ${c.n} blocks, the first holds ${c.headers[0]?.used} B (want 2, 8,184)`);
    if (ss.readLines(m, S)[31].slice(-1) !== ':') bad.push('set-up: the last line of block 1 does not end in a colon');
    F.type('RUN'); const rows = rowsOf(F), ce = peek(m, S('COMPILE_ERROR_CODE'))[0];
    if (ce !== 0 || rows.slice(0, 3).join(',') !== '1,2,3') bad.push(`continuation across the edge: error ${ce}, output ${JSON.stringify(rows.slice(0, 4))}`);
    F.dismiss(); notes.push('a colon at the block edge continues into the next block (1,2,3)'); }
  // 2. the error line at the edge
  const errCase = (name, lines, index) => {
    const { m, F } = fresh(); F.setProgram(lines);
    F.type('RUN'); const ce = peek(m, S('COMPILE_ERROR_CODE'))[0], at = w16(m, S('CUR_EDIT_INDEX'));
    if (ce === 0) bad.push(`${name}: no compile error`); else if (at !== index) bad.push(`${name}: the error cursor is at line index ${at}, want ${index} (error ${ce})`);
    F.dismiss(); return at;
  };
  errCase('an error on the last line of block 1', [...reds, edge('x = )'), 'PRINT 2'], 31);
  errCase('an error on the first line of block 2', [...reds, edge('REM filler'), 'y = )', 'PRINT 2'], 32);
  errCase('an error in the middle (control)', ['PRINT 1', 'PRINT 2', 'z = )', 'PRINT 3'], 2);
  notes.push('compile error cursors: last line of block 1 = 31, first of block 2 = 32, middle = 2');
  // 3 and 4. the buffer's limit, and slot 3
  { const { m, F } = fresh(); let sel = -1, cur = -1, calls = 0, maxFill = 0, minRem = 1e9, slot3 = 0, badNext = 0;
    watchOuts(m, (p, v) => { p &= 255; if (p === 0x27) sel = v; else if (p === 0x2F && sel === 0x32) cur = v; });
    const addr = B3.get('CHUNK_REFILL'), POOL_HI = () => peek(m, S('WIN_POOL_HI'))[0];
    let on = false;
    watchFetches(m, [addr], () => {
      if (!on || cur !== 3) return;
      calls++;
      const fill = w16(m, S('CHUNK_FILL_PTR')) - S('CHUNK_BUF'), rem = w16(m, S('CHUNK_FILL_PTR')) - w16(m, S('SRC_PTR'));
      if (fill > maxFill) maxFill = fill; if (rem < minRem) minRem = rem;
      if (slotState(m).slots[3] !== POOL_HI()) slot3++;
      const nx = w16(m, S('CHUNK_NEXT_REC')); if (nx !== 0 && (nx < 0x6008 || nx >= 0x8000)) badNext++;
    });
    let seed = 12345; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7FFFFFFF; return (seed >> 8) % n; };
    const lines = ['n = 0']; let incs = 0;
    for (let i = 0; i < 300; i++) {
      const k = i % 5;
      if (k === 0) lines.push('REM ' + 'p'.repeat(251));                 // 255 characters
      else if (k === 1) { lines.push('n = n + 1'); incs++; }
      else if (k === 2) lines.push('');                                   // the empty line
      else if (k === 3) lines.push('REM ' + 'q'.repeat(rnd(252)));
      else { lines.push('n = n + 1' + ' '.repeat(rnd(240))); incs++; }
    }
    lines.push('PRINT n');
    F.setProgram(lines); on = true;
    F.type('RUN'); on = false;
    const rows = rowsOf(F), ce = peek(m, S('COMPILE_ERROR_CODE'))[0];
    if (ce !== 0 || rows[0] !== String(incs)) bad.push(`the seeded program: error ${ce}, printed ${JSON.stringify(rows.slice(0, 2))}, want ${incs}`);
    if (maxFill > 264) bad.push(`the buffer held ${maxFill} B (CHUNK_SIZE 264)`);
    if (maxFill < 256) bad.push(`the buffer never reached 256 B (${maxFill}): the limit case was not met`);
    if (calls < 100) bad.push(`only ${calls} refills seen`);
    if (slot3) bad.push(`slot 3 was not the pool at ${slot3} refill entries`);
    if (badNext) bad.push(`CHUNK_NEXT_REC outside the window at ${badNext} refill entries`);
    const sl = slotState(m).slots; if (sl[3] !== POOL_HI()) bad.push(`slot 3 shows ${sl[3]} after the run, not the pool`);
    F.dismiss(); notes.push(`${calls} refills: the buffer held at most ${maxFill} B (limit 264), the least remainder at an entry ${minRem} B, slot 3 the pool at every entry; the sum is ${incs}`); }
  // 5. an empty program after an earlier run
  { const { m, F } = fresh(); F.setProgram(['PRINT 7']); F.type('RUN'); let rows = rowsOf(F); if (rows[0] !== '7') bad.push(`first RUN printed ${JSON.stringify(rows.slice(0, 2))}`); F.dismiss();
    F.type('NEW'); F.type('RUN'); rows = rowsOf(F); const ce = peek(m, S('COMPILE_ERROR_CODE'))[0], nx = w16(m, S('CHUNK_NEXT_REC'));
    if (ce !== 0) bad.push(`RUN of an empty program: compile error ${ce}`); if (nx !== 0) bad.push(`RUN of an empty program: CHUNK_NEXT_REC ${nx}`);
    if (rows.some((r) => /ERROR|7/.test(r))) bad.push(`RUN of an empty program shows ${JSON.stringify(rows.slice(0, 3))}`);
    F.dismiss(); F.setProgram(['PRINT 8']); F.type('RUN'); rows = rowsOf(F); if (rows[0] !== '8') bad.push(`the next program printed ${JSON.stringify(rows.slice(0, 2))}`);
    F.dismiss(); notes.push('RUN of an empty program after a run: no error, nothing printed; the next program runs'); }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p61-chunk');
