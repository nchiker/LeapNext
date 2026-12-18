// P9.1 t2:p91-web-load: typed LOAD "w:host/path" of a text program. The page has LF, CR LF and a tab; the program runs. A page that is not there (404) keeps the old program (error 42); a typed
// LOAD after a RUN and after a BREAK (P2.4's VM_HALTED rule) works the same.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, createPretendWeb, rowsOf, bytesOf, netHandle } from '../lib/p91.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const web = createPretendWeb({
    'example.com/lf.bas': 'PRINT 11\nPRINT 12\n',
    'example.com/crlf.bas': bytesOf('PRINT 21\r\nPRINT 22\r\n'),
    'example.com/tab.bas': 'PRINT\t31\nPRINT 32',
  });
  const k = kit(ctx, { net: web });
  const prog = (url) => { k.type('NEW'); k.type('PRINT 99'); k.type('LOAD "w:' + url + '"'); k.key([32]); k.wait(); };
  for (const [url, want] of [['example.com/lf.bas', ['11', '12']], ['example.com/crlf.bas', ['21', '22']], ['example.com/tab.bas', ['31', '32']]]) {
    prog(url);
    k.run();
    const t = rowsOf(k);
    if (k.err() !== 0 || !want.every((w) => t.some((r) => r.trim() === w)) || t.some((r) => r.trim() === '99')) bad.push(`${url}: error ${k.err()}, screen ${t.join('|')}`);
    k.ran = true; k.key([32]); k.wait(); k.ran = false;
  }
  notes.push('LF, CRLF and a tab (a space) all load and run; the old line is gone');
  // 404: the old program stays
  k.type('NEW'); k.type('PRINT 77'); k.type('LOAD "w:example.com/none.bas"');
  const msg = k.text().join('|');
  k.key([32]); k.wait();
  if (!/RUNTIME ERROR 42/.test(msg)) bad.push(`404: ${msg}`);
  k.run();
  if (k.err() !== 0 || !rowsOf(k).some((r) => r.trim() === '77')) bad.push(`after the 404 the old program must run: error ${k.err()} ${rowsOf(k).join('|')}`);
  notes.push('404: RUNTIME ERROR 42, the old program is kept and runs');
  if (k.user() !== 0 || k.own() !== 0 || k.netu() !== 0) bad.push(`cells after: FS_USER ${k.user()} FS_OWN ${k.own()} FS_NETU ${k.netu()}`);
  if (netHandle(k.m, 3).state !== 'closed') bad.push('the part handle 3 is not closed');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p91-web-load');
