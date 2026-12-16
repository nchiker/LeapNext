// P4.8 t2:p48-cursor (docs/parts/P4.8.md 2, 5): after a run-time error the editor's cursor is on the line that raised it.
import { pathToFileURL } from 'node:url';
import { fileKit, typeKeys, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

// [name, lines, the failing line's index (null: the cursor stays where it was, on the append line)]
const sum = 'print ' + '1.5;'.repeat(40);                // 166 characters, more than the editor takes: 7 bytes of code for each 4, over 255 (P6.1's longer lines)
const CASES = [
  ['division by zero', ['a = 1', 'b = 0', 'c = a / b', 'print 9'], 2],
  ['the first line', ['print 1/0', 'print 2'], 0],
  ['the last line', ['a = 1', 'print 1/(a-1)'], 1],
  ['array bounds in a FOR body', ['dim v(3)', 'for i = 1 to 9', '  v(i) = i', 'next i', 'print 1'], 2],
  ['an IF on one line', ['a = 0', 'if a = 0 then print 1/a : endif', 'print 2'], 1],
  ['a block IF', ['a = 0', 'if a = 0 then', 'print 1', 'print 1/a', 'endif'], 3],
  ['a PROC called from elsewhere', ['call bad(0)', 'end', 'proc bad(n)', 'print 1', 'print 1/n', 'endp'], 4],
  ['ENDP reached by GOTO', ['goto in', 'proc p(n)', 'in: print 1', 'endp'], 3],
  ['a DEF FN', ['def fn q(n) = 1/n', 'print 1', 'print fn q(0)'], 0],
  ['after lines that end in a colon', ['a = 1 :', 'b = 2 :', 'c = 0', 'print a / c'], 3],
  ['after a line of more than 255 bytes of code', [sum, 'a = 0', 'print 1/a'], 2],
  ['empty and REM lines before it', ['rem one', 'a = 0', 'rem two', 'print 1/a'], 3],
  ['recursion overflow: the PROC header', ['call r(1)', 'end', 'proc r(n)', 'call r(n + 1)', 'endp'], 2],
  ['STOP is not an error', ['a = 1', 'stop', 'print 2'], null],
  ['a normal end', ['a = 1'], null],
];

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), bad = [], notes = [];
  let m, F;
  const word = (n) => { const b = peek(m, S(n), 2); return b[0] | (b[1] << 8); };
  const key = (...c) => { typeKeys(m, SY, c, { maxInstr: 400_000_000 }); F.wait(); };
  const fresh = (lines) => { m = ctx.machine('full', { images: 'build' }); F = fileKit(m, SY); F.boot(); F.setProgram(lines, { stay: true }); key(S('KEY_PAGE_DOWN')); };
  const run = () => { key(S('KEY_F1')); const msg = F.row23(); key(32); return msg; };
  for (const [name, lines, exp] of CASES) {
    fresh(lines);
    const msg = run(), at = word('CUR_EDIT_INDEX');
    if (lines[0] === sum && word('SESS_CODE_END') - S('V2_CODE_BASE') < 260) bad.push(`the long line made only ${word('SESS_CODE_END') - S('V2_CODE_BASE')} bytes`);
    if (at !== (exp ?? lines.length)) bad.push(`${name}: line ${at}, want ${exp ?? lines.length} (${JSON.stringify(msg)})`);
  }
  // an immediate statement that calls into the program: the cursor goes to the program's line
  fresh(['end', 'proc p(n)', 'print 1/n', 'endp']); run(); key(S('KEY_PAGE_DOWN')); key(...Buffer.from(':call p(0)', 'latin1'), 13); key(32);
  if (word('CUR_EDIT_INDEX') !== 2) bad.push(`an immediate call into the program: line ${word('CUR_EDIT_INDEX')}`);
  // an immediate statement's own error leaves the cursor (a refused array size, 65, is not tested)
  fresh(['a = 1', 'print 2']); key(...Buffer.from(':print 1/0', 'latin1'), 13); key(32);
  if (word('CUR_EDIT_INDEX') < 2) bad.push(`an immediate statement's own error: line ${word('CUR_EDIT_INDEX')}`);
  // after an INSERT the map is stale (the lines moved, the session stays: D7 inserts a blank line without ending it): no move
  fresh(['a = 1', 'proc p(n)', 'print 1/n', 'endp']);
  run(); key(S('KEY_PAGE_UP')); key(S('KEY_INSERT_LINE')); key(S('KEY_PAGE_DOWN'));
  const before = word('CUR_EDIT_INDEX');
  key(...Buffer.from(':call p(0)', 'latin1'), 13); key(32);
  if (word('CUR_EDIT_INDEX') < before) bad.push(`a stale map moved the cursor to ${word('CUR_EDIT_INDEX')}`);
  // P6.1 (D7): a DELETE ends the RUN session, so the next statement compiles the program afresh and its map is true: the cursor goes to the failing line (index 1 of the three left)
  fresh(['a = 1', 'proc p(n)', 'print 1/n', 'endp']);
  run(); key(S('KEY_PAGE_UP')); key(S('KEY_DELETE_LINE')); key(S('KEY_PAGE_DOWN'));
  key(...Buffer.from(':call p(0)', 'latin1'), 13); key(32);
  if (word('CUR_EDIT_INDEX') !== 1) bad.push(`after a delete the session is new and the map true: the cursor is on line ${word('CUR_EDIT_INDEX')}, want 1`);
  notes.push(`${CASES.length} programs; an immediate error and a stale map leave the cursor`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p48-cursor');
