// P6.2b t2:p62b-session (docs/parts/P6.2b.md 6.1, review S9): immediate statements after a wide RUN. They read and write wide numbers, strings and arrays; they add the 253rd number and the 257th array (new
// names past the narrow cap, made at session time by the same wide ids); one failing statement is undone (the tables are restored from SESS_SAVE / SESS_SAVE_H) and the next statement sees the restored tables.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { wide, fill, sfill, dimfill } from '../lib/p62b.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const chk = (what, got, want) => { if (got !== want) bad.push(`${what}: "${got}", want "${want}"`); };
  // 260 numbers, 260 strings, 256 arrays (exactly the narrow array cap: the 257th is made by the session)
  const prog = [...fill(260), ...sfill(260), ...dimfill(256, 3), 'v259 = 7: a259$ = "hi": q255(2) = 9', 'END'];
  const r = wide(ctx, prog, [
    ':PRINT v259; a259$; q255(2)',                       // read wide
    ':v259 = 8: a259$ = a259$ + "!": q255(2) = 10: PRINT v259; a259$; q255(2)',   // write wide
    ':n261 = 5: PRINT n261 + v259',                       // a new number: the 261st (past 252 and past this program's 260)
    ':DIM extra(4): extra(2) = 6: PRINT extra(2) + q255(2)',   // the 257th array
    ':PRINT 1 / 0',                                        // fails: undone
    ':PRINT v259; a259$; q255(2); n261; extra(2)',          // the next statement sees the restored tables
    ':s300$ = "new": PRINT s300$; LEN(a1$)',               // a new wide string
  ]);
  const o = r.out.map((x) => x.join('|'));
  chk('read wide', o[0], '7hi9');
  chk('write wide', o[1], '8hi!10');
  chk('253rd+ number', o[2], '13');
  chk('257th array', o[3], '16');
  chk('failing statement', /DIVISION|ERROR 5|ZERO/i.test(o[4]), true);
  chk('after the failure', o[5], '8hi!1056');
  chk('new string', o[6], 'new2');
  // the exact 253rd number: a program of 252 numbers, then the session adds one
  { const p = wide(ctx, [...fill(252), 'END'], [':w1 = 2: PRINT w1 + v251', ':PRINT w1']); chk('the 253rd number', p.out.map((x) => x.join('|')).join(' '), '253 2'); }
  notes.push('immediate statements read / write wide names, add the 253rd number and the 257th array, a failing one is undone and the next sees the restored tables');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p62b-session');
