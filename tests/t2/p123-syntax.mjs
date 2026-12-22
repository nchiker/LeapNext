// P12.3 t2:p123-syntax (docs/parts/P12.3.md, acceptance tests): the forms with 0, 1 and 2 names, with and without ELSE, one line, wide names, lower case; errors 58, 59, 9, 65, a stray END WHEN; ERROR stays a name; LIST shows the source.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { fill } from '../lib/p62b.mjs';
import { kit } from '../lib/p123.mjs';

export default async function run(ctx) {
  const bad = [], s = kit(ctx);
  // run the lines; the screen's rows joined by '|' must be exactly 'want'
  const is = (name, lines, want) => { const r = s.exec(lines); if (r.text !== want) bad.push(`${name}: "${r.text}" (ce ${r.ce} ve ${r.ve}), wanted "${want}"`); return r; };
  const stop = (name, lines, ce, line) => {
    const r = s.exec(lines), at = new RegExp(`LINE ${line}(\\||$)`);
    if (r.ce !== ce || !at.test(r.text)) bad.push(`${name}: ce ${r.ce} "${r.text.slice(-50)}", wanted ${ce} at line ${line}`);
  };
  is('no name', ['WHEN ERROR', 'PRINT "a"', 'END WHEN', 'PRINT "b"'], 'a|b');
  is('no name, error, no ELSE', ['WHEN ERROR', 'PRINT 1 / 0', 'PRINT "no"', 'END WHEN', 'PRINT "b"'], 'b');
  is('no name, ELSE', ['WHEN ERROR', 'PRINT 1 / 0', 'ELSE', 'PRINT "h"', 'END WHEN'], 'h');
  is('one name', ['c = 7', 'WHEN ERROR c', 'PRINT c', 'END WHEN'], '0');
  is('one name, error', ['WHEN ERROR c', 'PRINT 1 / 0', 'END WHEN', 'PRINT c'], '5');
  is('two names, ELSE', ['WHEN ERROR c, n', 'PRINT 1 / 0', 'ELSE', 'PRINT c', 'PRINT n', 'END WHEN', 'PRINT "end"'], '5|2|end');
  is('one line', ['WHEN ERROR c : LOAD "x" PICTURE : END WHEN', 'PRINT c > 0'], '1');
  is('lower case', ['when error c', 'print 1 / 0', 'end when', 'print c'], '5');
  is('a comment on the head line', ['WHEN ERROR c : REM guard', 'PRINT 1 / 0', 'END WHEN', 'PRINT c'], '5');
  is('wide names', [...fill(260), 'WHEN ERROR v258, v259', 'PRINT 1 / 0', 'ELSE', 'PRINT v258; " "; v259', 'END WHEN'], '5 262');
  is('one-line IF inside', ['WHEN ERROR c', 'IF 1 THEN PRINT 1 / 0 ELSE PRINT "e"', 'END WHEN', 'PRINT c'], '5');
  is('block IF inside', ['WHEN ERROR c', 'IF 1 THEN', 'PRINT 1 / 0', 'ENDIF', 'ELSE', 'IF c = 5 THEN', 'PRINT "five"', 'ELSE', 'PRINT "no"', 'ENDIF', 'END WHEN'], 'five');
  is('SELECT inside, REPEAT in the handler', ['WHEN ERROR c', 'SELECT ON 1', '= 1', 'PRINT 1 / 0', 'END SELECT', 'ELSE', 'i = 0', 'REPEAT r', 'i = i + 1', 'IF i = 3 THEN EXIT r', 'END REPEAT r', 'PRINT i', 'END WHEN'], '3');
  is('ERROR is still a name', ['error = 3', 'WHEN ERROR error', 'PRINT 1 / 0', 'END WHEN', 'PRINT error'], '5');
  stop('WHEN alone', ['WHEN', 'END WHEN'], 58, 1);
  stop('WHEN ERR', ['x = 1', 'WHEN ERR c', 'END WHEN'], 58, 2);
  stop('a comma without a name', ['WHEN ERROR c,', 'END WHEN'], 58, 1);
  stop('a comma and a number', ['WHEN ERROR c, 1', 'END WHEN'], 58, 1);
  stop('not closed', ['WHEN ERROR c', 'PRINT 1'], 59, 3);   // end of program: the line after the last, as for IF
  stop('closed by ENDIF', ['WHEN ERROR c', 'PRINT 1', 'ENDIF'], 59, 3);
  stop('the handler not closed', ['WHEN ERROR c', 'ELSE', 'PRINT 1'], 59, 4);
  stop('ENDP inside', ['CALL p(1)', 'END', 'PROC p(v)', 'WHEN ERROR c', 'ENDP'], 59, 5);
  stop('a FOR left open in the body', ['WHEN ERROR c', 'FOR i = 1 TO 2', 'END WHEN'], 65, 2);
  stop('inside a one-line IF', ['x = 1', 'IF x = 1 THEN WHEN ERROR c : PRINT 1 : END WHEN'], 9, 2);
  stop('a stray END WHEN', ['PRINT 1', 'END WHEN'], 64, 2);
  s.prog(['WHEN ERROR c, n', 'PRINT 1', 'ELSE', 'PRINT 2', 'END WHEN']);
  const list = s.out('LIST').join('|');
  for (const w of ['WHEN ERROR c, n', 'ELSE', 'END WHEN']) if (!list.includes(w)) bad.push(`LIST does not show "${w}": ${list.slice(0, 120)}`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join(' | ') : 'WHEN ERROR with 0, 1, 2 names, with and without ELSE, one line, wide names; 58, 59, 9, 65 and the stray END WHEN stop at the expected line; LIST shows the source' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p123-syntax');
