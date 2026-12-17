// P6.5 t2:p65-list-page (docs/parts/P6.5.md section 5, part d: the probe of the owner's "LIST page end" fault, P4.7a code review L1). LIST (mode 4, 64 columns) moves a line that would cross row 23 whole to the next page
// (V2_LIST, P4.7c); this unit pins the cases t2:p47a-list lacks, each with a 64-column wrapped line at the page end:
//  A a two-row line starting on row 21 fits (rows 21-22); B a two-row line starting on row 22 goes whole to the next page (its second row is not lost: the fault the owner described);
//  C a three-row line starting on row 21 goes whole to the next page; D a four-row line (251 characters) starting on row 22 goes whole to the next page, all four rows and in order;
//  E a short list waits for a key at its end, and the key returns to the editor; F a list that fills rows 0-21 and ends there does the same, with no empty second page.
// Control: the first row of each moved line is NOT on page 1 (the pages differ).
import { pathToFileURL } from 'node:url';
import { fileKit, editorText, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const T2 = 'PRINT "a" : PRINT "' + 'q'.repeat(50) + '"';
const T3 = 'PRINT "a" : PRINT "' + 'q'.repeat(55) + '" : PRINT "' + 'q'.repeat(55) + '"';
const T4 = 'REM ' + 'abcdefg '.repeat(31).trim();
const ones = (n) => Array(n).fill('PRINT 1');

export default async function run(ctx) {
  const bad = [], notes = [], SY = ctx.syms('build-exrom', 'build-home'), IOK = SY.get('IO_READ_KEY');
  const list = (prog) => {
    const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot(); F.setProgram(prog);
    const keys = (codes) => { typeKeys(m, SY, codes, { maxInstr: 300_000_000 }); if (runUntil(m, [IOK], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
    keys([...Buffer.from('LIST', 'latin1'), 13]);
    const p1 = editorText(m).map((x) => x.trim());
    const back = /^LINE \d+\//.test(p1[23]);   // the editor's status row: the listing is over
    let p2 = null;
    if (!back) { keys([13]); p2 = editorText(m).map((x) => x.trim()); }
    return { p1, p2, back };
  };
  const nonblank = (p) => p.slice(0, 23).filter((x) => x !== '');
  const join = (rows) => rows.join(' ').toUpperCase();
  // A
  { const r = list([...ones(21), T2, 'PRINT 2']); const rows = r.p1.slice(21, 23);
    if (join(rows) !== T2.toUpperCase() || r.p1.slice(0, 21).some((x) => x !== 'PRINT 1')) bad.push(`A: page 1 rows 21-22 ${JSON.stringify(rows)}`);
    else if (r.p2?.[0] !== 'PRINT 2') bad.push(`A: page 2 starts ${JSON.stringify(r.p2?.[0])}`); else notes.push('A fits'); }
  // B
  { const r = list([...ones(22), T2]); const n = nonblank(r.p1);
    if (n.length !== 22 || n.some((x) => x !== 'PRINT 1') || r.p1[22] !== '') bad.push(`B: page 1 is not 22 short lines then a blank row 22: ${JSON.stringify(r.p1.slice(20, 24))}`);
    else if (r.p2 === null || join(nonblank(r.p2)) !== T2.toUpperCase()) bad.push(`B: page 2 ${JSON.stringify(r.p2?.slice(0, 3))}`); else notes.push('B whole to page 2'); }
  // C
  { const r = list([...ones(21), T3, 'PRINT 2']); const n = nonblank(r.p1);
    if (n.length !== 21 || r.p1[21] !== '' || r.p1[22] !== '') bad.push(`C: page 1 ${JSON.stringify(r.p1.slice(19, 23))}`);
    else if (r.p2 === null || join(nonblank(r.p2)) !== (T3 + ' PRINT 2').toUpperCase()) bad.push(`C: page 2 ${JSON.stringify(r.p2?.slice(0, 5))}`); else notes.push('C three rows whole to page 2'); }
  // D
  { const r = list([...ones(22), T4, 'PRINT 2']); const n = nonblank(r.p1);
    if (n.length !== 22 || r.p1[22] !== '') bad.push(`D: page 1 ${JSON.stringify(r.p1.slice(20, 23))}`);
    else { const rows = nonblank(r.p2 ?? []); const four = rows.slice(0, rows.length - 1);
      if (four.length !== 4 || join(four) !== T4.toUpperCase() || rows.at(-1) !== 'PRINT 2') bad.push(`D: page 2 ${JSON.stringify(rows)}`); else notes.push('D four rows whole to page 2'); } }
  // E, F: the end of the listing waits for a key; the key shows the editor (its status row)
  const editor = (p) => p !== null && /^LINE \d+\//.test(p[23]);
  { const r = list(['PRINT 1', 'PRINT 2']); if (r.back) bad.push('E: the editor is back before a key'); else if (join(nonblank(r.p1)) !== 'PRINT 1 PRINT 2') bad.push(`E: ${JSON.stringify(r.p1.slice(0, 3))}`); else if (!editor(r.p2)) bad.push('E: a key at the end does not return to the editor'); else notes.push('E a key at the end returns'); }
  { const r = list([...ones(21), 'PRINT 5']); if (r.back) bad.push('F: the editor is back before a key'); else if (nonblank(r.p1).length !== 22) bad.push(`F: ${nonblank(r.p1).length} rows`); else if (!editor(r.p2)) bad.push(`F: a key after exactly 22 rows shows ${JSON.stringify(r.p2?.slice(0, 2))}, not the editor (an empty second page)`); else notes.push('F 22 rows then the editor'); }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `LIST at 64 columns, wrapped lines at a page end: ${notes.join(', ')} (the probe passes: no ROM change)` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p65-list-page');
