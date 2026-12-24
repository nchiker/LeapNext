// P2.5 T2 t2:p25-errors: typed commands each followed by: the row-23 text, FS_OWN = 0, the part showing handle 3 closed, and the file state. Media off (RUNTIME ERROR 21), file not found (22), bad name (23), DISK FULL ON SAVE OVER AN EXISTING FILE (24; the old
// file intact; the flush recorder empty), read-only (25), a failed host call (26), m: not formatted (21), m: full (24), a hung host (31 within 400 frames), no storage part (21); and P2.5's own 12-15: BAD FILE (a $00 byte), VERIFY FAILED,
// SYNTAX ERROR, PROGRAM FULL. LOAD of a missing name leaves the program, the variable session and the arrays untouched.
import { pathToFileURL } from 'node:url';
import { fileKit, diskHost, part, runFrames, partHandle, peek, w16 } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], notes = [], pool = SY.get('V2_SOURCE_END') - SY.get('PROG_AREA_START');
  const bigLines = Array.from({ length: Math.floor(pool / 100) - 2 }, (_, i) => `REM ${String(i).padStart(3, '0')} ${'x'.repeat(88)}`);
  const mk = (opt = {}, disk = true) => { const d = diskHost(opt), m = ctx.machine('full', { images: 'build', disk: disk ? d.host : null }), F = fileKit(m, SY); F.boot(); return { d, m, F, shut: (tag) => { if (F.own() !== 0 || (disk && partHandle(m, 3).state !== 'closed')) bad.push(`${tag}: handle 3 or FS_OWN left open`); } }; };
  const chk = (E, line, want) => { const t = E.F.cmd(line); if (t !== want) bad.push(`${line}: "${t}", wanted "${want}"`); E.shut(line); return t; };
  { const E = mk({ mediaOn: false }); E.F.setProgram(['PRINT 1']); chk(E, 'SAVE "x"', 'RUNTIME ERROR 21'); chk(E, 'LOAD "x"', 'RUNTIME ERROR 21'); chk(E, 'VERIFY "x"', 'RUNTIME ERROR 21'); notes.push('media off: 21 for all three'); }
  { const E = mk(); E.F.setProgram(['PRINT 1']); chk(E, 'LOAD "NONE"', 'RUNTIME ERROR 22'); chk(E, 'VERIFY "c:NONE"', 'RUNTIME ERROR 22'); chk(E, 'LOAD "NONE" CODE', 'RUNTIME ERROR 22'); chk(E, 'SAVE "a b"', 'RUNTIME ERROR 23'); chk(E, 'SAVE "t:x"', 'RUNTIME ERROR 23'); chk(E, 'SAVE "x" CODE 1,1', 'SYNTAX ERROR'); notes.push('not found 22, bad name 23, syntax'); }
  { const E = mk({ capacity: 3000, files: { 'OLD.BAS': new Uint8Array(50).fill(7) }, flush: 'record' }); E.F.setProgram(bigLines); const t = chk(E, 'SAVE "OLD"', 'RUNTIME ERROR 24');
    const f = E.d.get('OLD.BAS'); if (!f || f.length !== 50 || !f.every((v) => v === 7)) bad.push(`disk full: OLD.BAS is not intact (${f ? f.length : 'gone'} B)`); if (E.d.kept.length) bad.push(`disk full: the flush recorder shows ${E.d.kept}`); void t; notes.push('disk full over an existing file: 24, OLD.BAS intact, no flush'); }
  { const E = mk({ readOnly: true }); E.F.setProgram(['PRINT 1']); chk(E, 'SAVE "x"', 'RUNTIME ERROR 25'); notes.push('read-only: 25'); }
  { const E = mk({ fail: { method: 'write', after: 1 } }); E.F.setProgram(['PRINT 1']); chk(E, 'SAVE "x"', 'RUNTIME ERROR 26'); notes.push('a failed host write: 26'); }
  { const E = mk(); E.F.setProgram(['PRINT 1']); chk(E, 'SAVE "m:x"', 'RUNTIME ERROR 21'); chk(E, 'LOAD "m:x"', 'RUNTIME ERROR 21'); notes.push('m: not formatted: 21'); }
  { const E = mk(); part(E.m, 0xC8, 1); part(E.m, 0xC9, 0); part(E.m, 0xCA, 0); part(E.m, 0xCB, 0); part(E.m, 0xC2, 10); runFrames(E.m, 4); E.F.setProgram(bigLines); chk(E, 'SAVE "m:x"', 'RUNTIME ERROR 24'); notes.push('m: full (1 KB): 24'); }
  { const E = mk({ slow: 1e12 }); E.F.setProgram(['PRINT 1']); const f0 = E.F.w16(SY.get('FRAMES')); E.F.type('SAVE "x"'); const fr = (E.F.w16(SY.get('FRAMES')) - f0) & 0xFFFF; const t = E.F.row23(); E.F.dismiss();
    if (t !== 'RUNTIME ERROR 31') bad.push(`hung host: "${t}"`); if (fr > 460) bad.push(`hung host: ${fr} frames (the wait is 180 each, at most 2 waits, plus typing)`); E.shut('hung host'); notes.push(`a hung host: 31 after ${fr} frames in all (typing included)`); }
  { const E = mk({}, false); E.F.setProgram(['PRINT 1']); chk(E, 'SAVE "x"', 'RUNTIME ERROR 21'); notes.push('no storage part: 21'); }
  // P2.5's own statuses
  { const E = mk({ files: { 'Z.BAS': Uint8Array.from([0x50, 0x00, 0x0D]), 'H.BAS': Uint8Array.from(Buffer.from('PRINT 1\rPRINT 2\r')) } }); E.F.setProgram(['PRINT 1']);
    chk(E, 'LOAD "Z"', 'BAD FILE'); E.F.setProgram(['PRINT 1']); chk(E, 'VERIFY "H"', 'VERIFY FAILED'); chk(E, 'SAVE "x" ALLX', 'SYNTAX ERROR'); chk(E, 'SAVE "x', 'SYNTAX ERROR'); notes.push('12 BAD FILE, 13 VERIFY FAILED, 14 SYNTAX ERROR'); }
  { const E = mk({ files: { 'HUGE.BAS': Uint8Array.from(Buffer.from(Array.from({ length: 1800 }, () => 'REM ' + 'h'.repeat(251) + '\r').join(''))) } }); chk(E, 'LOAD "HUGE"', 'PROGRAM FULL'); if (E.F.end() !== E.F.START) bad.push('PROGRAM FULL left a program'); notes.push('15 PROGRAM FULL (empty program)'); }
  // a missing file leaves the program, the session and the Array Store alone
  { const E = mk(); const F = E.F; F.type('NEW'); F.type('A = 5'); F.type('DIM z(100)'); F.type('PRINT A'); F.type('RUN'); F.dismiss();
    const held = () => [...['SESS_VALID', 'VARS_START', 'SRC_LINES'].map((n) => F.w16(SY.get(n))), ...Array.from(peek(E.m, SY.get('DS_NEXT'), 3)), ...Array.from(peek(E.m, SY.get('MGR_DATA_N'), 1)), ...Array.from(peek(E.m, SY.get('MGR_BITMAP'), SY.get('MGR_BITMAP_SIZE')))];
    const cells = held(), store = Buffer.from(F.prog());
    if (peek(E.m, SY.get('MGR_DATA_N'), 1)[0] === 0) bad.push('set-up: the RUN left no data bank for the array');
    chk(E, 'LOAD "NONE"', 'RUNTIME ERROR 22');
    const after = held();
    if (JSON.stringify(cells) !== JSON.stringify(after) || !store.equals(Buffer.from(F.prog()))) bad.push(`a missing file changed the program, the session or the arrays: ${JSON.stringify(cells)} -> ${JSON.stringify(after)}`);
    notes.push('LOAD of a missing name leaves the program, the session and the arrays (data space, banks, bitmap) untouched'); void w16; }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') + (bad.length > 4 ? ` (+${bad.length - 4})` : '') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p25-errors');
