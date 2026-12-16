// P2.5 T2 t2:p25-host-bas ("a .BAS written on the host loads", PLAN 5.1): files made by the host as a PC would: GAME.BAS with LF, with CRLF, with no final end mark, with blank lines, with lowercase keywords. `LOAD "c:game"` loads each (blank lines
// skipped) into the same store bytes as typing the lines, and RUN gives the same rows; a 255-character line loads (P6.1; the 127 and 128 cases stay), a 256-character line -> BAD FILE and an empty program; a $00 byte -> BAD FILE and an empty program; a file past the free banks -> PROGRAM FULL and an
// empty program; a 0-byte file -> an empty program and LOADED; a failure at the first read leaves the old program (the policy of "LOAD failure policy"). Handle 3 closed after each.
import { pathToFileURL } from 'node:url';
import { fileKit, diskHost, partHandle } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const LINES = ['for i = 1 to 3', 'print i + 10', 'next i'];
const enc = (s) => Uint8Array.from(Buffer.from(s, 'latin1'));

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], notes = [];
  const files = {
    'LF.BAS': enc(LINES.join('\n') + '\n'), 'CRLF.BAS': enc(LINES.join('\r\n') + '\r\n'), 'NOEND.BAS': enc(LINES.join('\r')), 'BLANKS.BAS': enc('\n\n' + LINES.join('\n\n') + '\n\n'),
    'LONG.BAS': enc('REM ' + 'a'.repeat(252) + '\n'), 'L128.BAS': enc('REM ' + 'a'.repeat(124) + '\n'), 'L255.BAS': enc('REM ' + 'a'.repeat(251) + '\n'), 'ZERO.BAS': Uint8Array.from([0x50, 0x52, 0x00, 0x0D]), 'EMPTY.BAS': new Uint8Array(0),
    'HUGE.BAS': enc(Array.from({ length: 1800 }, () => 'REM ' + 'h'.repeat(251)).join('\n')), 'OK127.BAS': enc('REM ' + 'b'.repeat(123) + '\n'),
  };
  const d = diskHost({ files }), m = ctx.machine('full', { images: 'build', disk: d.host }), F = fileKit(m, SY);
  F.boot();
  // the reference: the same lines typed
  F.type('NEW'); for (const l of LINES) F.type(l);
  const ref = Buffer.from(F.prog()), refEnd = F.end(); F.type('RUN'); const refRows = F.rows().join('|'); F.dismiss();
  const shut = (tag) => { if (F.own() !== 0 || partHandle(m, 3).state !== 'closed') bad.push(`${tag}: handle 3 or FS_OWN left open`); };
  for (const f of ['LF', 'CRLF', 'NOEND', 'BLANKS']) {
    F.type('NEW'); const t = F.cmd(`LOAD "c:${f}"`);
    if (t !== 'LOADED') { bad.push(`${f}: LOAD -> "${t}"`); continue; }
    if (F.end() !== refEnd || !ref.equals(Buffer.from(F.prog()))) bad.push(`${f}: the loaded store differs from the typed program`);
    F.type('RUN'); if (F.rows().join('|') !== refRows) bad.push(`${f}: RUN rows differ from the typed program`); F.dismiss();
    shut(f);
  }
  notes.push('LF, CRLF, no final end mark, blank lines and lowercase keywords load to the typed program\'s store bytes and RUN rows');
  const lines = () => Buffer.from(F.prog()).length;
  let t = F.cmd('LOAD "c:ok127"'); if (t !== 'LOADED' || F.end() !== F.START + 130) bad.push(`a 127-character line: "${t}", store end $${F.end().toString(16)}`);
  F.type('NEW'); t = F.cmd('LOAD "c:l128"'); if (t !== 'LOADED' || F.end() !== F.START + 131) bad.push(`a 128-character line: "${t}", store end $${F.end().toString(16)}`);
  F.type('NEW'); t = F.cmd('LOAD "c:l255"'); if (t !== 'LOADED' || F.end() !== F.START + 258) bad.push(`a 255-character line: "${t}", store end $${F.end().toString(16)}`);
  // the free banks: 1,800 lines of 255 characters (464,400 B) are more than the 56 blocks the manager gives (the floor keeps 4)
  for (const [f, want] of [['LONG', 'BAD FILE'], ['ZERO', 'BAD FILE'], ['HUGE', 'PROGRAM FULL']]) {
    F.type('NEW'); F.setProgram(['PRINT 9']);
    t = F.cmd(`LOAD "c:${f}"`);
    if (t !== want) bad.push(`${f}: "${t}", wanted ${want}`);
    if (F.end() !== F.START) bad.push(`${f}: the program is not empty (store end $${F.end().toString(16)})`);
    shut(f);
  }
  void lines;
  F.setProgram(['PRINT 9']); t = F.cmd('LOAD "c:empty"'); if (t !== 'LOADED' || F.end() !== F.START) bad.push(`a 0-byte file: "${t}", PROG_END $${F.end().toString(16)}`);
  // a failure before the first read leaves the old program
  F.setProgram(['PRINT 9']); const keep = Buffer.from(F.prog()); t = F.cmd('LOAD "c:NONE"');
  if (t !== 'RUNTIME ERROR 22' || !keep.equals(Buffer.from(F.prog()))) bad.push(`a missing file changed the program: "${t}"`);
  notes.push('127, 128 and 255-character lines load; 256-character line, $00 byte -> BAD FILE and empty; past the free banks -> PROGRAM FULL and empty; 0-byte file -> empty, LOADED; a missing file leaves the program');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p25-host-bas');
