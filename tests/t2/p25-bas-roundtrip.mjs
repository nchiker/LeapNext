// P2.5 T2 t2:p25-bas-roundtrip: programs (.BAS) through SAVE, NEW, LOAD, VERIFY, on c: and on m: (formatted through part()). Programs: empty, one line, a 127-character line, lines with quotes and lowercase, three short programs, one near the pool
// limit (9,207 of 9,211 bytes). On c: the host file equals the records' text joined with CR (no header); after NEW and LOAD the store bytes and PROG_END equal the original; LIST rows equal; RUN rows equal before and after (the 3 short
// programs); VERIFY -> VERIFIED; a changed byte in RAM, a longer program and a shorter program -> VERIFY FAILED (controls). Handle 3 closed (FS_OWN 0) after every command.
import { pathToFileURL } from 'node:url';
import { fileKit, diskHost, part, runFrames, partHandle } from '../../tools/machine.mjs';
import { pokeStore } from '../../tools/srcstore.mjs';
import { standalone } from '../lib/standalone.mjs';

const big = [`REM ${"x".repeat(92)}`];   // a 97-byte line template: the real big program is sized from the pool below
const PROGS = {
  empty: [], one: ['PRINT 1'], long127: ['REM ' + 'a'.repeat(123)], long255: ['REM ' + 'b'.repeat(251), 'PRINT 1', 'REM ' + 'c'.repeat(251)],   // P6.1: 255-character lines
  twoBlocks: Array.from({ length: 40 }, (_, i) => `REM ${String(i).padStart(2, '0')} ${'d'.repeat(248)}`),   // P6.1: 40 x 258 B = 10,320 B: two source blocks
 quotes: ['PRINT "Hello, ""World"""', 'print "lower"', 'LET a$ = "x:y"'],
  loop: ['FOR I = 1 TO 3', 'PRINT I * I', 'NEXT I'], str: ['A$ = "AB" + "CD"', 'PRINT A$', 'PRINT LEN(A$)'], calc: ['X = 6', 'Y = 7', 'PRINT X * Y'],
  big,
};
const RUNS = ['loop', 'str', 'calc'];

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], notes = [];
  const pool = SY.get('V2_SOURCE_END') - SY.get('PROG_AREA_START');
  // size the big program: the most 100-byte records that fit
  const nBig = Math.floor((pool - 4) / (big[0].length + 3));
  PROGS.big = big.slice(0, 1).flatMap(() => Array.from({ length: nBig }, (_, i) => `REM ${String(i).padStart(3, '0')} ${'x'.repeat(big[0].length - 8)}`));
  const total = PROGS.big.reduce((a, l) => a + l.length + 3, 0);
  if (total > pool || pool - total > 120) bad.push(`the big program is ${total} of ${pool} bytes`);
  for (const vol of ['c', 'm']) {
    const d = diskHost(), m = ctx.machine('full', { images: 'build', disk: d.host }), F = fileKit(m, SY);
    F.boot();
    if (vol === 'm') { part(m, 0xC8, 64); part(m, 0xC9, 0); part(m, 0xCA, 0); part(m, 0xCB, 0); part(m, 0xC2, 10); runFrames(m, 4); if (!(part(m, 0xCD) & 2)) bad.push('m: was not made by FORMAT_VOLUME'); }
    const handleShut = (tag) => { if (F.own() !== 0 || partHandle(m, 3).state !== 'closed') bad.push(`${vol}: ${tag}: handle 3 or FS_OWN left open`); };
    let n = 0;
    for (const [name, lines] of Object.entries(PROGS)) {
      n++; const nm = `${vol}:P${n}`;
      F.type('NEW'); const rec = F.setProgram(lines), end = F.end(), store = Buffer.from(F.prog());
      let before = null;
      if (RUNS.includes(name)) { F.type('RUN'); before = F.rows().join('|'); F.dismiss(); }
      let t = F.cmd(`SAVE "${nm}"`); if (t !== 'SAVED') { bad.push(`${vol}: ${name}: SAVE -> "${t}"`); continue; }
      handleShut(`${name} SAVE`);
      if (vol === 'c') { const f = d.get(`P${n}.BAS`); const want = lines.map((l) => l + '\r').join(''); if (!f || Buffer.from(f).toString('latin1') !== want) bad.push(`c: ${name}: the host file is not the lines joined with CR (${f ? f.length : 'none'} B, wanted ${want.length})`); }
      F.type('NEW'); if (F.end() !== F.START) bad.push(`${vol}: ${name}: NEW left PROG_END $${F.end().toString(16)}`);
      t = F.cmd(`LOAD "${nm}"`); if (t !== 'LOADED') { bad.push(`${vol}: ${name}: LOAD -> "${t}"`); continue; }
      handleShut(`${name} LOAD`);
      if (F.end() !== end || !store.equals(Buffer.from(F.prog()))) bad.push(`${vol}: ${name}: the store after LOAD differs (PROG_END $${F.end().toString(16)}, wanted $${end.toString(16)})`);
      if (rec.length && name !== 'big' && name !== 'twoBlocks') { F.type('LIST'); const a = F.rows().join('|'); F.dismiss(); F.type('NEW'); F.setProgram(lines); F.type('LIST'); const b = F.rows().join('|'); F.dismiss(); if (a !== b) bad.push(`${vol}: ${name}: LIST rows differ`); F.cmd(`LOAD "${nm}"`); }
      if (before !== null) { F.type('RUN'); const after = F.rows().join('|'); F.dismiss(); if (after !== before) bad.push(`${vol}: ${name}: RUN rows differ before and after`); }
      t = F.cmd(`VERIFY "${nm}"`); if (t !== 'VERIFIED') bad.push(`${vol}: ${name}: VERIFY -> "${t}"`);
      handleShut(`${name} VERIFY`);
      if (name === 'one' || name === 'big') {   // controls
        const at = 5; const b0 = store[at]; pokeStore(F.m, F.S, at, b0 ^ 1);   // P6.1: a byte of the first source block
        t = F.cmd(`VERIFY "${nm}"`); if (t !== 'VERIFY FAILED') bad.push(`${vol}: ${name}: one changed byte: "${t}"`);
        pokeStore(F.m, F.S, at, b0); handleShut(`${name} VERIFY changed`);
      }
    }
    // a longer program and a shorter one than the file
    F.type('NEW'); F.setProgram(['PRINT 1', 'PRINT 2']); F.cmd(`SAVE "${vol}:LL"`);
    F.type('NEW'); F.setProgram(['PRINT 1']); let t = F.cmd(`VERIFY "${vol}:LL"`); if (t !== 'VERIFY FAILED') bad.push(`${vol}: file longer than the program: "${t}"`);
    F.type('NEW'); F.setProgram(['PRINT 1', 'PRINT 2', 'PRINT 3']); t = F.cmd(`VERIFY "${vol}:LL"`); if (t !== 'VERIFY FAILED') bad.push(`${vol}: file shorter than the program: "${t}"`);
    handleShut('the length controls');
    if (vol === 'c') {   // P2.5 review L1 (mutant noVerShort): the file ends INSIDE a line (a file cut at 1, 3 and 8 bytes before its end, mid-record) -> VERIFY FAILED, not VERIFIED, handle closed
      F.type('NEW'); F.setProgram(['PRINT 11', 'PRINT 22']); F.cmd('SAVE "c:CUT"');   // equal lengths: with the cut at 1 byte a stale CR in CHUNK_BUF would equal the missing CR
      const whole = Uint8Array.from(d.get('CUT.BAS'));
      for (const cut of [1, 3, 8]) {
        d.put('CUT.BAS', whole.slice(0, whole.length - cut)); t = F.cmd('VERIFY "c:CUT"');
        if (t !== 'VERIFY FAILED') bad.push(`c: VERIFY of a program file cut ${cut} byte(s) before its end: "${t}"`);
        handleShut(`VERIFY cut ${cut}`);
      }
      notes.push('c: VERIFY of a program file cut inside a line (3 cuts) -> VERIFY FAILED');
      // P2.5 review L3: the editor's insert key stores an EMPTY record (V2_BLANK_RECORD, a lone CR). SAVE writes it as a lone CR, VERIFY passes, but LOAD skips empty lines, so the reloaded program has one line less: a stated limit, pinned here.
      F.type('NEW'); const withBlank = F.setProgram(['PRINT 1', '', 'PRINT 2']); F.cmd('SAVE "c:BL"');
      const bl = d.get('BL.BAS'); if (!bl || Buffer.from(bl).toString('latin1') !== 'PRINT 1\r\rPRINT 2\r') bad.push(`c: empty-line file: ${bl ? JSON.stringify(Buffer.from(bl).toString('latin1')) : 'none'}`);
      t = F.cmd('VERIFY "c:BL"'); if (t !== 'VERIFIED') bad.push(`c: VERIFY of a program with an empty line: "${t}"`);
      F.type('NEW'); t = F.cmd('LOAD "c:BL"'); const reloaded = Buffer.from(F.prog());
      F.type('NEW'); const two = F.setProgram(['PRINT 1', 'PRINT 2']); const want2 = Buffer.from(two);
      if (t !== 'LOADED' || !reloaded.equals(want2)) bad.push(`c: LOAD of a file with an empty line: "${t}", store ${reloaded.length} B, wanted the two lines (${want2.length} B)`);
      notes.push(`c: empty line (insert key) -> file has a lone CR, VERIFY passes, LOAD drops the empty line (limit, ${withBlank.length} B stored became ${reloaded.length})`);
    }
    notes.push(`${vol}: ${n} programs (empty ... ${PROGS.big.length} lines, ${total} of ${pool} bytes) SAVE, NEW, LOAD, VERIFY; store, LIST and RUN rows equal; 3 VERIFY controls`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') + (bad.length > 4 ? ` (+${bad.length - 4})` : '') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p25-bas-roundtrip');
