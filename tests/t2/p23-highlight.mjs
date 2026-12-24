// P2.3 t2:p23-highlight: the editor's keyword highlighter (V2_KW_DETECT_SPANS; bank 4 since P4.4-2, called through the gate as the shell calls it) asks bank 2 for every word (one far call a word). Fresh lines, expected spans in this file.
// A reserved (NY) word is still a word and is marked, as every table word was before; a function name, a name that only starts with a keyword, a word in a string and the REM text are not.
import { pathToFileURL } from 'node:url';
import { runUntil, callRoutine, poke, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const CASES = [
  ['CIRCLE 1,2:PRINT ABS(3)', ['CIRCLE', 'PRINT', 'ABS*']],  // reserved word marked; ABS( is a function (P12.9, '*' = length bit 6)
  ['frame = 1 : REM CIRCLE here', ['frame', 'REM', ' CIRCLE here']],          // frame is reserved (OD17); the text after REM is not scanned: it is one span of its own (P4.7c: its colour)
  ['PRINT "CIRCLE" : GOTO 10', ['PRINT', 'GOTO']],            // a word in a string is not marked
  ['WINDOW 1 : WINDOW SCROLL 2 : scroll = window', ['WINDOW', 'WINDOW', 'window']],   // P12.7: SCROLL is matched as text after WINDOW, not a word
  ['x = showx + count', []],                                  // a name that merely starts with a reserved word
  ['FOR i = 1 TO 3 : NEXT i', ['FOR', 'TO', 'NEXT']],
  ['IF a THEN PRINT b ELSE PRINT c', ['IF', 'THEN', 'PRINT', 'ELSE', 'PRINT']],
  ['LET speed = 1', ['speed']],                               // SPEED is both a keyword row and a function row: the keyword row marks it
  ['KEY', []], ['abs(2)', ['abs*']], ['print 1', ['print']],   // a function-only reserved word is not a keyword; lower case is folded
  // P12.9: names before '(' as the compiler reads them
  ['abs x + abs', []], ['chr$ (65)', ['chr$*']], ['chr(1) + left(2)', []], ['abs$(1) + a$(1)', []], ['val(a$) + val$(1)', ['val*']], ['left$(a$,1)', ['left$*']],
  ['dimn(a,1) : DIMN (b,2)', ['dimn*', 'DIMN*']], ['x = dimn + dim$(1)', []], ['KEY(1)', ['KEY*']],
  ['x = PLAY() + SPEED ( )', ['PLAY*', 'SPEED*']], ['PLAY ("c") : SPEED (2)', ['PLAY', 'SPEED']], ['SPEED 2', ['SPEED']],
  ['FN len(1)', ['FN', 'len*']], ['"abs(" + str$(1)', ['str$*']], ['REM abs(1)', ['REM', ' abs(1)']],
  ['cls:'.repeat(15) + 'x = abs(1) : cls', [...Array(15).fill('cls'), 'abs*']],   // 16 spans, then the table is full
];

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-exrom', n), H = (n) => ctx.sym('build-home', n);
  const m = ctx.machine('full', { images: 'build' });
  let r = runUntil(m, [H('IO_READ_KEY')], { maxInstr: 80_000_000 });
  if (r.status !== 'HIT') throw new Error('no prompt ' + r.status);
  const trap = 0xFE00, stub = 0xF600, problems = [];
  poke(m, stub, [0xCD, H('FARCALL') & 255, H('FARCALL') >> 8, 4, H('B4_E_ED_SPANS') & 255, H('B4_E_ED_SPANS') >> 8, 0xC3, trap & 255, trap >> 8]);   // CALL FARCALL / DB 4 / DW the entry / JP trap
  for (const [line, want] of CASES) {
    poke(m, 0xB500, [...line].map((c) => c.charCodeAt(0)).concat([0]));
    m.cpu.state.h = 0xB5; m.cpu.state.l = 0x00;
    callRoutine(m, stub, { retTo: trap }); r = runUntil(m, [trap], { maxInstr: 2_000_000 });
    const n = peek(m, S('KW_SPAN_COUNT'))[0], t = peek(m, S('KW_SPAN_TABLE'), 32), got = [];
    for (let i = 0; i < n; i++) got.push(line.substr(t[2 * i], t[2 * i + 1] === 0x80 ? 255 : t[2 * i + 1] & 0x3F) + (t[2 * i + 1] & 0x40 ? '*' : ''));
    if (r.status !== 'HIT' || JSON.stringify(got) !== JSON.stringify(want)) problems.push(`${JSON.stringify(line)}: ${r.status} ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') : `${CASES.length} lines give the expected spans through the bank-2 lookup` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p23-highlight');
