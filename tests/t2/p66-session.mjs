// P6.6b t2:p66-session (docs/parts/P6.6.md 3, 6): SAVE "x" ALL and LOAD "x" ALL: the file's layout, the text part with its padding, the program brought back, and what a plain LOAD makes of a session file.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, lns, parse, text, latin } from '../lib/p66.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  // ---- the text part ----
  {
    const k = kit(ctx, bad);
    for (const n of [255, 256, 257, 512]) {
      // one line, or two, whose text and CRs are n bytes
      const lines = n <= 256 ? ['REM ' + 'a'.repeat(n - 5)] : n === 257 ? ['REM ' + 'b'.repeat(195), 'REM ' + 'c'.repeat(52)] : ['REM ' + 'b'.repeat(195), 'REM ' + 'c'.repeat(195), 'REM ' + 'd'.repeat(107)];
      k.F.setProgram(lines);
      k.chk(`SAVE "t${n}" ALL`, 'SAVED, NO VARIABLES');
      const f = k.d.get(`T${n}.LNS`);
      if (!f) { bad.push(`T${n}.LNS was not made`); continue; }
      const want = lns({ lines });
      if (!want.equals(Buffer.from(f))) bad.push(`${n} B of text: the file is ${f.length} B, wanted ${want.length}`);
      k.F.setProgram(['PRINT 9']);
      k.chk(`LOAD "t${n}" ALL`, 'NO VARIABLES');
      if (k.F.prog().toString('latin1') !== Buffer.concat(lines.map((l) => Buffer.from([(l.length + 1) & 255, (l.length + 1) >> 8, ...latin(l), 13]))).toString('latin1')) bad.push(`${n} B of text: the program is not back`);
    }
    notes.push('255, 256, 257 and 512 B of text: the file byte for byte, and the program back');
    // a program of no lines
    k.F.type('NEW'); k.chk('SAVE "none" ALL', 'SAVED, NO VARIABLES');
    if (!lns({ lines: [] }).equals(Buffer.from(k.d.get('NONE.LNS') ?? []))) bad.push('no lines: the file differs');
    k.F.setProgram(['PRINT 9']); k.chk('LOAD "none" ALL', 'NO VARIABLES');
    if (k.F.prog().length !== 0) bad.push('no lines: LOAD ALL left a program');
    notes.push('a program of no lines saves and loads');
    // names, volumes, VERIFY
    k.F.setProgram(['PRINT 1']);
    k.chk('SAVE "a.dat" all', 'SAVED, NO VARIABLES'); if (!k.d.get('A.DAT')) bad.push('a typed extension was not used');
    k.chk('VERIFY "a.dat" ALL', 'SYNTAX ERROR'); k.chk('SAVE "a" ALLX', 'SYNTAX ERROR'); k.chk('SAVE "a" ALL 1', 'SYNTAX ERROR'); k.chk('SAVE "w:a" ALL', 'RUNTIME ERROR 23'); k.chk('LOAD "nothing" ALL', 'RUNTIME ERROR 22');
    k.chk('SAVE "m:a" ALL', 'RUNTIME ERROR 21');
    notes.push('a typed extension is used; VERIFY ALL, ALLX: SYNTAX ERROR; w: 23');
  }
  // ---- what is refused, and what a newer file gives ----
  {
    const lines = ['PRINT 1', 'PRINT 2'];
    const k = kit(ctx, bad, { files: { 'S.LNS': lns({ lines }), 'NEW.LNS': lns({ lines, fmt: 2, store: [Buffer.from([9, 9, 9])] }), 'MAGIC.LNS': lns({ lines, magic: 'LNX' }), 'ZERO.LNS': lns({ lines, fmt: 0 }), 'TXT.LNS': text(lines), 'EMPTY.BAS': new Uint8Array(0) } });
    const old = () => { k.F.setProgram(['REM old']); return k.F.prog().toString('latin1'); };
    for (const f of ['MAGIC', 'ZERO', 'TXT']) { const p = old(); k.chk(`LOAD "${f}" ALL`, f === 'TXT' ? 'BAD FILE' : 'BAD FILE'); if (k.F.prog().toString('latin1') !== p) bad.push(`${f}: the old program went`); }
    { const p = old(); k.chk('LOAD "s.lns"', 'BAD FILE'); if (k.F.prog().toString('latin1') !== p) bad.push('a plain LOAD of a session file dropped the old program'); }
    old(); k.chk('LOAD "empty"', 'LOADED'); if (k.F.prog().length !== 0) bad.push('an empty .BAS did not give an empty program');
    old(); k.chk('LOAD "new" ALL', 'NO VARIABLES'); if (!k.F.prog().toString('latin1').includes('PRINT 2')) bad.push('a newer format: the text did not load');
    notes.push('a wrong magic, format 0, plain LOAD of a session file: refused, program kept; format 2: the text only');
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') + (bad.length > 4 ? ` (+${bad.length - 4})` : '') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p66-session');
