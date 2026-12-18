// P9.1 t2:p91-web-open: OPEN("w:...", "r") with FLINE$ and FEOF on a text page (LF, CRLF, no end mark: the part adds one; a byte over 127 reads as "?"); three streams at once (handles 0-2, interleaved reads) and a
// fourth OPEN is 27; FPRINT on a w: handle is 30; mode "w" and "a" on w: are 25; a 255-character line whole and a 300-character line cut at 255; waits (a host that answers late) change nothing; CLOSE ends the part handle.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, createPretendWeb, rowsOf, bytesOf, netHandle } from '../lib/p91.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const long255 = 'ab'.repeat(127) + 'c', long300 = 'x'.repeat(300);
  const pages = {
    'h.test/lf': 'one\ntwo\nthree\n', 'h.test/crlf': 'one\r\ntwo\r\nthree\r\n', 'h.test/noend': 'one\ntwo\nthree', 'h.test/hi': bytesOf('a\xE9b\n'),
    'h.test/l255': long255 + '\n', 'h.test/l300': long300 + '\n', 'h.test/a': 'a1\na2\na3\n', 'h.test/b': 'b1\nb2\n', 'h.test/c': 'c1\n', 'h.test/empty': '',
  };
  for (const [label, opts] of [['no delays', {}], ['open 5 asks late, each read 3 asks late', { openDelay: 5, readDelay: 3 }]]) {
    const web = createPretendWeb(pages, opts), k = kit(ctx, { net: web });
    const rd = (name, n) => {
      k.program([`h = OPEN("w:${name}", "r")`, `FOR i = 1 TO ${n}`, 'a$ = FLINE$(h)', 'PRINT FEOF(h); LEN(a$); a$', 'NEXT i', 'CLOSE h']);
      k.run();
      return rowsOf(k).map((r) => r.replace(/\s+/g, ''));
    };
    for (const [name, want] of [['h.test/lf', ['03one', '03two', '15three']], ['h.test/crlf', ['03one', '03two', '15three']], ['h.test/noend', ['03one', '03two', '15three']], ['h.test/hi', ['13a?b']]]) {
      const got = rd(name, want.length);
      if (k.err() !== 0 || got.join() !== want.join()) bad.push(`${label} ${name}: error ${k.err()}, rows ${got.join('|')} want ${want.join('|')}`);
    }
    if (k.user() !== 0 || k.netu() !== 0 || netHandle(k.m, 0).state !== 'closed') bad.push(`${label}: after CLOSE FS_USER ${k.user()} FS_NETU ${k.netu()} part ${netHandle(k.m, 0).state}`);
    const rd2 = (name, n) => {
      k.program([`h = OPEN("w:${name}", "r")`, `FOR i = 1 TO ${n}`, 'a$ = FLINE$(h)', 'PRINT FEOF(h); " "; LEN(a$); " "; RIGHT$(a$, 1)', 'NEXT i', 'CLOSE h']);
      k.run();
      return rowsOf(k).map((r) => r.trim());
    };
    const g = rd2('h.test/l255', 2);
    if (k.err() !== 0 || g.join('|') !== '1 255 c|1 0') bad.push(`${label} 255 characters: error ${k.err()}, ${g.join('|')}`);
    const g3 = rd2('h.test/l300', 3);
    if (k.err() !== 0 || g3.join('|') !== '0 255 x|1 45 x|1 0') bad.push(`${label} 300 characters: error ${k.err()}, ${g3.join('|')}`);
    const e = rd2('h.test/empty', 1);
    if (k.err() !== 0 || e.join('|') !== '1 0') bad.push(`${label} an empty page: error ${k.err()}, ${e.join('|')}`);
    notes.push(`${label}: LF, CRLF, no end mark, "?" for a byte over 127, 255 whole, 300 cut, empty page`);
    if (label !== 'no delays') continue;
    // three streams at once, interleaved
    k.program(['a = OPEN("w:h.test/a", "r")', 'b = OPEN("w:h.test/b", "r")', 'c = OPEN("w:h.test/c", "r")', 'PRINT a; b; c', 'PRINT FLINE$(a); FLINE$(b); FLINE$(c)', 'PRINT FLINE$(a); FLINE$(b); FEOF(c)', 'PRINT FLINE$(a); FEOF(a); FEOF(b)',
      'CLOSE b', 'CLOSE a', 'CLOSE c']);
    k.run();
    const t = rowsOf(k).map((r) => r.replace(/\s+/g, ''));
    if (k.err() !== 0 || t.join('|') !== '012|a1b1c1|a2b21|a311') bad.push(`three streams: error ${k.err()}, ${t.join('|')}`);
    if (k.user() !== 0 || k.netu() !== 0) bad.push(`three streams closed: FS_USER ${k.user()} FS_NETU ${k.netu()}`);
    // a fourth is 27; the three stay open (an error leaves the handles open)
    k.program(['a = OPEN("w:h.test/a", "r")', 'b = OPEN("w:h.test/b", "r")', 'c = OPEN("w:h.test/c", "r")', 'd = OPEN("w:h.test/a", "r")']);
    k.run();
    if (k.err() !== 27 || k.user() !== 7 || k.netu() !== 7) bad.push(`a fourth OPEN: error ${k.err()} FS_USER ${k.user()} FS_NETU ${k.netu()}`);
    for (let h = 0; h < 3; h++) if (netHandle(k.m, h).state !== 'read') bad.push(`part handle ${h} is ${netHandle(k.m, h).state}`);
    notes.push('three streams interleaved; a fourth OPEN is 27 and the three stay open');
    // the wrong direction and the wrong modes
    const e1 = (lines) => { k.program(lines); k.run(); return k.err(); };
    let x = e1(['h = OPEN("w:h.test/a", "r")', 'FPRINT h, "x"']);
    if (x !== 30) bad.push(`FPRINT on w:: ${x}`);
    x = e1(['h = OPEN("w:h.test/a", "w")']);
    if (x !== 25) bad.push(`mode w: ${x}`);
    x = e1(['h = OPEN("w:h.test/a", "a")']);
    if (x !== 25) bad.push(`mode a: ${x}`);
    x = e1(['h = OPEN("w:h.test/a", "x")']);
    if (x !== 14) bad.push(`mode x: ${x}`);
    x = e1(['h = OPEN("w:h.test/none", "r")']);
    if (x !== 42) bad.push(`404: ${x}`);
    x = e1(['h = OPEN("w:h.test/a", "r")', 'CLOSE h', 'CLOSE h']);
    if (x !== 30) bad.push(`CLOSE twice: ${x}`);
    x = e1(['h = OPEN("w:h.test/a", "r")', 'CLOSE h', 'a$ = FLINE$(h)']);
    if (x !== 30) bad.push(`FLINE$ on a closed handle: ${x}`);
    notes.push('FPRINT on w: 30, modes w and a 25, x 14, a missing page 42, a closed handle 30');
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p91-web-open');
