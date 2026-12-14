// P4.7c t2:p47c-scroll (docs/parts/P4.7c.md 3 and 11): the screen after a redraw that moved rows with the chip's copy equals a full redraw, cell for cell (pattern, ink, paper, flags; all 64 x 24).
// Two machines take the same keys; on the second the "screen is reusable" flag is cleared before every key, so it always draws everything.
import { pathToFileURL } from 'node:url';
import { fileKit, typeKeys, chipWide, chipState, peek, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), bad = [], notes = [];
  const UP = 3, DOWN = 2, ENTER = 13, DEL = 8, LEFT = 1, RIGHT = 4;
  const machine = (lines) => { const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot(); F.setProgram(lines); return { m, F }; };
  const picture = (m) => { const w = chipWide(m), out = []; for (let r = 0; r < 24; r++) for (let c = 0; c < 64; c++) { const x = w.cell(r, c); out.push(`${x.bytes.join(' ')}/${x.ink}/${x.paper}/${x.flags}`); } return out; };
  let copied = 0;
  const run2 = (name, lines, steps) => {
    const a = machine(lines), b = machine(lines);
    let n = 0;
    for (const [what, code] of steps) {
      poke(b.m, S('V2_SCR_OK'), [0]);
      const before = chipState(a.m).seen.copies;
      typeKeys(a.m, SY, [code], { maxInstr: 300_000_000 }); a.F.wait();
      typeKeys(b.m, SY, [code], { maxInstr: 300_000_000 }); b.F.wait();
      copied += chipState(a.m).seen.copies - before;
      n++;
      const pa = picture(a.m), pb = picture(b.m), i = pa.findIndex((v, k) => v !== pb[k]);
      if (i >= 0) { bad.push(`${name}, key ${n} (${what}): cell ${i >> 6},${i & 63} differs from the full redraw`); return; }
    }
  };
  const times = (k, what, code) => Array.from({ length: k }, () => [what, code]);
  const text = (s) => [...Buffer.from(s, 'latin1')].map((c) => [`type ${String.fromCharCode(c)}`, c]);
  // mixed heights: 1 row, 2 rows, exactly 64 characters (the cursor row), strings and REM
  const mixed = (i) => (i % 7 === 0 ? `a${i} = 1 : ${'w'.repeat(75)}` : i % 5 === 0 ? `print "${'q'.repeat(56)}"` + '' : i % 3 === 0 ? `rem note ${i} "x` : `n${i} = ${i}`);
  const lines = Array.from({ length: 50 }, (_, i) => mixed(i + 1));
  run2('down then up', lines, [...times(34, 'DOWN', DOWN), ...times(34, 'UP', UP)]);
  const short = Array.from({ length: 45 }, (_, i) => `v${i} = ${i}`);
  run2('page keys', short, [['page down', S('KEY_PAGE_DOWN')], ...times(3, 'DOWN', DOWN), ['page down', S('KEY_PAGE_DOWN')], ['page up', S('KEY_PAGE_UP')], ...times(4, 'UP', UP)]);
  const toEnd = times(30, 'DOWN', DOWN);
  run2('append and edit at the bottom', short.slice(0, 30), [...toEnd, ...text('x = 1'), ['ENTER', ENTER], ...text('print "two words"'), ['ENTER', ENTER], ...text('y'), ['UP', UP], ['UP', UP], ['DOWN', DOWN], ['DOWN', DOWN], ...times(1, 'DEL', DEL)]);
  run2('a growing line', short, [...times(30, 'DOWN', DOWN), ...text(' : ' + 'k'.repeat(70)), ...times(12, 'DEL', DEL), ['UP', UP], ['DOWN', DOWN], ['ENTER', ENTER], ['UP', UP]]);
  const hi = Array.from({ length: 45 }, (_, i) => (i % 4 === 1 ? `b${i} = 1 : ${'z'.repeat(70)}` : `b${i} = ${i}`));
  run2('insert and delete line', hi, [...times(30, 'DOWN', DOWN), ['insert line', S('KEY_INSERT_LINE')], ['UP', UP], ['delete line', S('KEY_DELETE_LINE')], ['DOWN', DOWN], ['UP', UP], ['delete line', S('KEY_DELETE_LINE')], ['UP', UP], ['LEFT', LEFT], ['RIGHT', RIGHT]]);
  // review H1: after an UP scroll the line under the cursor loses a row, then gains it again
  const h1 = Array.from({ length: 40 }, (_, i) => (i === 24 ? `a=1:${'k'.repeat(61)}` : `v${i + 1} = ${i + 1}`));
  run2('height change after an UP scroll', h1, [...times(27, 'DOWN', DOWN), ...times(4, 'UP', UP), ['END', S('KEY_END')], ...times(3, 'DEL', DEL), ...text('kkkk'), ...times(3, 'DOWN', DOWN)]);
  const h2 = Array.from({ length: 40 }, (_, i) => (i === 25 ? `a=1:${'k'.repeat(61)}` : `v${i} = ${i}`));
  run2('the same, one step under the two-row line (the review\'s case)', h2, [...times(27, 'DOWN', DOWN), ['UP', UP], ['END', S('KEY_END')], ...times(3, 'DEL', DEL)]);
  const long = Array.from({ length: 40 }, (_, i) => (i % 9 === 4 ? `c${i} = 1 : ${'m'.repeat(116)}` : `c${i} = ${i}`));
  run2('127-character lines and ENTER on a middle line', long, [...times(33, 'DOWN', DOWN), ...times(20, 'UP', UP), ['ENTER', ENTER], ['UP', UP], ...text(' : d = 1'), ['ENTER', ENTER], ...times(12, 'DOWN', DOWN)]);
  if (copied < 30) bad.push(`only ${copied} copies: the scroll path was not taken`);
  notes.push(`every screen equals the full redraw's; ${copied} chip copies`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p47c-scroll');
