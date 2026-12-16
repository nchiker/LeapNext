// P4.7c t2:p47c-screen: the inks of keywords, strings and REM text on settled lines; "COL n"; and row 23 keeps its bar in every frame of a full redraw.
import { pathToFileURL } from 'node:url';
import { fileKit, typeKeys, chipWide, editorText, pressKeys } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), bad = [], notes = [];
  const want = (what, got, exp) => { if (got !== exp) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(exp)}`); };
  const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot();
  const keys = (codes) => { typeKeys(m, SY, codes, { maxInstr: 300_000_000 }); F.wait(); };
  const text = (s) => keys([...Buffer.from(s, 'latin1')]);
  // one character per cell: 0 black, K keyword, S string, R rem text ('.' a space)
  const inks = (row, n) => { const w = chipWide(m), t = editorText(m)[row] ?? ''; return Array.from({ length: n }, (_, c) => ((t[c] ?? ' ') === ' ' ? '.' : '0KSR'[w.cell(row, c).ink] ?? '?')).join(''); };
  const long = `print "${'aaaa '.repeat(14)}" + "b" : x = 1`;
  F.setProgram(['print "a b" : y = 2', 'rem say "hi" 12', long, 'if y then print 1 : if y then print 2 : if y then print 3 : rem z', 'end'], { stay: true });
  keys([2, 2, 2, 2, 2, 2]);                             // two of the lines take two rows                                   // the cursor on the last line: the others are settled
  want('a string', inks(0, 19), 'KKKKK.SS.SS.0.0.0.0'.slice(0, 19));
  want('REM and its text', inks(1, 15), 'KKK.RRR.RRRR.RR');
  want('a wrapped string: the second row starts inside it', editorText(m)[3].slice(0, 4), 'aaaa');
  want('its ink', inks(3, 4), 'SSSS');
  want('after the string', /K|S/.test(inks(3, 70)) && inks(3, 64).includes('0'), true);
  const r = editorText(m).findIndex((t) => /^IF y/.test(t));
  want('eight keywords before REM: the text after it stays black (the span table is full)', inks(r, 64).includes('R'), false);
  // the column field
  const col = () => editorText(m)[23].slice(53);
  want('COL at the start', col(), 'COL 1');
  text('abc'); want('COL after typing', col(), 'COL 4');
  keys([1]); want('COL after LEFT', col(), 'COL 3');
  keys([S('KEY_HOME')]); want('COL after HOME', col(), 'COL 1');
  keys([S('KEY_END')]); want('COL after END (the line is abcend)', col(), 'COL 7');
  keys([8]); want('COL after DELETE', col(), 'COL 6');
  text(' '.repeat(80)); want('COL on the second row', col(), 'COL 86');
  keys([3]); want('COL after UP inside the line', col(), 'COL 22');
  // row 23 during full redraws: ENTER (a full redraw), sampled every frame
  keys([2]);
  pressKeys(m, [[6, 0]], true);
  let blank = 0;
  for (let f = 0; f < 60; f++) { m.runFrame(); if (f === 6) pressKeys(m, [[6, 0]], false); const w = chipWide(m); for (const c of [0, 20, 40]) if (w.cell(23, c).paper !== 0) blank++; }
  want('frames with a blank status row', blank, 0);
  notes.push('inks: keyword 1, string 2 (across a wrap), REM text 3; COL follows the cursor; the status row never blank in a redraw');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p47c-screen');
