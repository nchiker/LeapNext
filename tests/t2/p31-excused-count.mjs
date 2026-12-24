// P3.1 t2:p31-excused-count: the count of expected_diffs.json entries per class W, P, O, I and in total, and the generator's refusal: a difference no class explains is not classified.
// The pins below are the numbers the generator wrote at P3.1; a change to a class detector, the corpus or the build that moves a count fails here and the generator is re-run on purpose.
import { pathToFileURL } from 'node:url';
import { classify, CLASSES, trimNumTokens } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

const PIN = { W: 14, P: 0, O: 0, I: 17, B: 33, F: 16, H: 4, E: 25, L: 3, R: 12, K: 72, S: 37, B55: 14, Y: 5, X: 16, V: 2, Z: 282, G: 189, J: 55, T: 26, U: 7, M: 23, total: 932 };   // Night fix A: class M, 23 entries of three cases (DIM again with the same number of dimensions)   // P12.5b (step 9b): class U, 7 entries of corpus:fn.def_string (DEF FN string functions)   // P12.5 (step 9a): class T, 26 entries of four cases (several parameters, PROC p())   // P12.1 (OD21 a-f, step 7): class J (part P12.1) adds 55 entries written by the generator (the four compile cases of OD21 a, b, c, e; the INT cases fn.int.fneg, fn.int.neg_trunc, kw.int.1, kw.plot.1, prog.spiral.1; manual:kw.input.4); total 821 -> 876   // P10.2: CBEEP is built: the four cases that use it (manual:kw.cbeep.1, manual:pkg.cbeep.1, manual:app.verr.ve15.h and .i) run equal to the oracle; their 34 NOT YET and carried screen entries leave; total 855 -> 821   // P7.2: class G (cell sprites replaced, OD17): 189 entries, its cases' carried NOT YET entries leave; total 863 -> 855   // P6.5 part c: class Z (number display trimmed, OD21): 282 entries (163 rows, 119 pixels) of 119 cases, the generator writes them; total 581 -> 863 (the 17 FREE and array entries keep their class and only their text changes)   // P6.5 part a: class N ends (its 2 entries go); class Y (block IF nesting lifted: the 5 entries of manual:app.cerr.ce60) and class X (ELSEIF now built: the 16 entries of corpus:if.elseif_kw and corpus:ns.elseif, moved from the P2.3 NOT YET pins), total 568 -> 581 (the generator writes them)   // P6.2b stage B: class W is back, for another reason (wide ids; the old watch-erase W ended at P3.4): the 14 entries of manual:app.cerr.ce1 and ce39 (the generator writes them), total 554 -> 568   // P6.3: the T3c bytecode field is no longer compared (PLAN 5.1): its 137 entries leave (class D, 59, retired; B 59 -> 33, F 18 -> 16, K 86 -> 72, S 40 -> 37, B55 16 -> 14; the six P2.1 package cases run equal and leave the list), class N (nesting limit, manual:app.cerr.ce60 line 212 -> 159, t3c and t3r) is new: total 687 -> 552   // P5.5: EXP LN ASN ACS ATN BANKS are built: corpus:ns.atn and corpus:ns.exp (oracle ce 64) run now: class B, part P5.5, 16 entries; their 6 NOT YET entries (P2.3) leave; the 16 FREE() entries change their numbers only (total 677 -> 687)
   // P5.4: class S +40; total 640 -> 677   // P5.3: class K +10 (arr.float_value, promoted_value, mem.float_store, app.verr.ve11 run now), total 630 -> 640   // P4.3: class L (changed memory sizes): the four manual FREE cases, 15 entries (rows[n] and pixels); total 480 -> 495   // P3.5: the seven words are built: the 18 oracle cases of ce 72 (package and keyword cases) now run, so their ~278 NOT YET and carried screen entries leave (758 -> 480); class B 22 -> 59 (the six words are keywords, also as a variable name, as `FOR frame`); class I 0 -> 17 (manual:pkg.shapes.1: nested CIRCLEs plotted in INK 7 = the paper, then FILL; the chip stores them as paper)
// earlier:   // P3.4: classes W and P ended (their 16 class-P entries, all in manual:app.chars.3, vanish: the pixel family is the chip's; total 774 -> 758)   // P3.3 (code review M2, L2): W stays 0 (the 4 hi-colour MODE 1 entries are class H; class H is tried before W), B/F/H/E are the P3.3 classes (part P3.3); E: pkg.mode.bad ends in MODE 5, whose end screen T3 now marks as wide (no stale stock memory)

export default async function run(ctx) {
  const bad = [], entries = JSON.parse(Buffer.from(ctx.file('expected_diffs.json')).toString('utf8'));
  const got = { W: 0, P: 0, O: 0, I: 0 };
  const got3 = { B: 0, F: 0, H: 0, E: 0 };
  for (const e of entries) if (e.part === 'P3.3') { if (!(e.class in got3)) bad.push(`${e.unit} ${e.field}: P3.3 class "${e.class}"`); else got3[e.class]++; }
  for (const c of ['B', 'F', 'H', 'E']) if (got3[c] !== PIN[c]) bad.push(`class ${c}: ${got3[c]} entries, pinned ${PIN[c]}`);
  const gotL = { L: 0 };
  for (const e of entries) if (e.part === 'P4.3') { if (!(e.class in gotL)) bad.push(`${e.unit} ${e.field}: P4.3 class "${e.class}"`); else gotL[e.class]++; }
  if (gotL.L !== PIN.L) bad.push(`class L: ${gotL.L} entries, pinned ${PIN.L}`);
  // P4.4b: class R (the run tables left the pool) took the FREE() cases over from class L (12 entries); FREE(1)'s case stays L (3 entries); the total is unchanged
  const gotR = entries.filter((e) => e.part === 'P4.4b');
  if (gotR.length !== PIN.R || gotR.some((e) => e.class !== 'R')) bad.push(`class R: ${gotR.length} entries, pinned ${PIN.R}`);
  // P5.2 (owner-approved): class K (limits lifted by arrays in the data space) and class D (the array bytecode format), pinned apart from the total
  const got5 = { K: 0 };
  for (const e of entries) if (e.part === 'P5.2') { if (!(e.class in got5)) bad.push(`${e.unit} ${e.field}: P5.2 class "${e.class}"`); else got5[e.class]++; }
  for (const c of ['K']) if (got5[c] !== PIN[c]) bad.push(`class ${c}: ${got5[c]} entries, pinned ${PIN[c]}`);
  // P5.5 (plan review M5): class B again, for the words built by P5.5 (the oracle stopped at compile error 64), part P5.5, pinned apart from the total
  const got55 = entries.filter((e) => e.part === 'P5.5');
  if (got55.length !== PIN.B55 || got55.some((e) => e.class !== 'B')) bad.push(`P5.5 class B: ${got55.length} entries, pinned ${PIN.B55}`);
  { const ids = new Set(got55.map((e) => e.unit.replace(/^t3[cr]:/, ''))); for (const id of ids) if (!['corpus:ns.atn', 'corpus:ns.exp'].includes(id)) bad.push(`P5.5 class B excuses ${id}`); }
  if (classify({ lines: ['x = ATN(1)'] }, { rows: [], ce: 64 }, { field: 'ce', want: 64, got: 0 }, 't3c') !== 'B') bad.push('x = ATN(1) (oracle ce 64) is not class B');
  if (classify({ lines: ['x = ATN(1)'] }, { rows: [], ce: 0 }, { field: 'ce', want: 0, got: 1 }, 't3c') === 'B') bad.push('class B excuses a built word where the oracle compiled');
  if (classify({ lines: ['x = FOO(1)'] }, { rows: [], ce: 64 }, { field: 'ce', want: 64, got: 0 }, 't3c') === 'B') bad.push('class B excuses a word that is not one of the six');
  // P6.5: class N (nesting limit, P6.3) is retired; class Y is the five entries of manual:app.cerr.ce60 only (block IF nesting lifted); class X the ELSEIF cases (corpus:if.elseif_kw, corpus:ns.elseif), both part P6.5
  { const gotY = entries.filter((e) => e.part === 'P6.5' && e.class === 'Y'), gotX = entries.filter((e) => e.part === 'P6.5' && e.class === 'X');
    if (entries.some((e) => e.part === 'P6.5' && e.class !== 'Y' && e.class !== 'X' && e.class !== 'Z')) bad.push('a P6.5 entry that is neither class Y, X nor Z');
    const gotZ = entries.filter((e) => e.class === 'Z');
    if (gotZ.length !== PIN.Z || gotZ.some((e) => e.part !== 'P6.5' || !e.unit.startsWith('t3r:') || !(/^rows\[\d+\]$/.test(e.field) || e.field === 'pixels'))) bad.push(`class Z: ${gotZ.length} entries, pinned ${PIN.Z}`);
    if (gotZ.some((e) => e.field.startsWith('rows[') && trimNumTokens(e.want).trimEnd() !== String(e.got).trimEnd())) bad.push('a class Z row entry whose got is not its want with the number tokens trimmed');
    if (gotY.length !== PIN.Y || gotY.some((e) => !e.unit.endsWith(':manual:app.cerr.ce60'))) bad.push(`class Y: ${gotY.length} entries, pinned ${PIN.Y}`);
    if (gotX.length !== PIN.X || gotX.some((e) => !/:(corpus:if\.elseif_kw|corpus:ns\.elseif)$/.test(e.unit))) bad.push(`class X: ${gotX.length} entries, pinned ${PIN.X}`);
    if (entries.some((e) => e.class === 'N')) bad.push('an entry of the retired class N'); }
  { const gotT = entries.filter((e) => e.class === 'T'); if (gotT.length !== PIN.T || gotT.some((e) => e.part !== 'P12.5' || !/:(corpus:proc\.two_params|corpus:fn\.def_two_args|corpus:proc\.no_params|manual:app\.cerr\.ce19)$/.test(e.unit))) bad.push(`class T: ${gotT.length} entries, pinned ${PIN.T}`); }
  { const gotM = entries.filter((e) => e.class === 'M'); if (gotM.length !== PIN.M || gotM.some((e) => e.part !== 'night-A' || !/:(corpus:arr\.redim|corpus:clear\.arrays|manual:app\.cerr\.ce38)$/.test(e.unit))) bad.push(`class M: ${gotM.length} entries, pinned ${PIN.M}`); }
  { const gotU = entries.filter((e) => e.class === 'U'); if (gotU.length !== PIN.U || gotU.some((e) => e.part !== 'P12.5b' || !/:corpus:fn\.def_string$/.test(e.unit))) bad.push(`class U: ${gotU.length} entries, pinned ${PIN.U}`); }
  if (CLASSES.some((c) => c.id === 'N')) bad.push('classes.mjs still has class N (retired at P6.5)');
  // P6.4: class V is two entries (ve and msg of manual:app.verr.ve6, t3r only); corpus:proc.runaway is not excused
  { const gotV = entries.filter((e) => e.part === 'P6.4'); if (gotV.length !== PIN.V || gotV.some((e) => e.class !== 'V' || !e.unit.endsWith(':manual:app.verr.ve6') || !e.unit.startsWith('t3r:') || !['ve', 'msg'].includes(e.field))) bad.push(`class V: ${gotV.length} entries, pinned ${PIN.V}`); }
  if (entries.some((e) => e.unit.endsWith('corpus:proc.runaway'))) bad.push('corpus:proc.runaway is excused (it must still end in error 6 like Leap)');
  if (classify({ lines: ['CALL r(5000)'] }, { ve: 6 }, { field: 've', want: 6, got: 0 }, 't3r', { id: 'manual:app.verr.ve6' }) !== 'V') bad.push('manual:app.verr.ve6 (ve 6 -> 0) is not class V');
  if (classify({ lines: ['CALL r(5000)'] }, { ve: 6 }, { field: 've', want: 6, got: 0 }, 't3r', { id: 'corpus:proc.runaway' }) === 'V') bad.push('class V excuses corpus:proc.runaway');
  if (classify({ lines: ['CALL r(5000)'] }, { ve: 0 }, { field: 've', want: 0, got: 6 }, 't3r', { id: 'manual:app.verr.ve6' }) === 'V') bad.push('class V excuses a case where Leap did not stop with error 6');
  if (CLASSES.some((c) => c.id === 'D')) bad.push('classes.mjs still has class D (retired at P6.3)');
  if (classify({ lines: ['PRINT 1'] }, { ce: 0 }, { field: 'bytecode', want: 'a', got: 'b' }, 't3c') !== null) bad.push('a bytecode difference was classified (the field is not compared)');
  if (classify({ lines: ['IF 1 THEN'] }, { ce: 60 }, { field: 'line', want: 212, got: 159 }, 't3c', { id: 'corpus:arith.add' }) === 'Y') bad.push('class Y excuses a case outside manual:app.cerr.ce60');
  if (classify({ lines: ['IF 1 THEN'] }, { ce: 60 }, { field: 'ce', want: 60, got: 0 }, 't3r', { id: 'manual:app.cerr.ce60' }) !== 'Y') bad.push('manual:app.cerr.ce60 (ce 60 -> 0) is not class Y');
  if (classify({ lines: ['IF 1 THEN'] }, { ce: 0 }, { field: 'ce', want: 0, got: 60 }, 't3r', { id: 'manual:app.cerr.ce60' }) === 'Y') bad.push('class Y excuses ce60 where Leap did not stop with error 60');
  // P6.5: class X (ELSEIF now built) needs the word and an oracle that stopped at compile error 2; a plain ce difference without the word is refused
  if (classify({ lines: ['IF 1 THEN : ELSEIF 2 THEN : ENDIF'] }, { ce: 2, rows: [] }, { field: 'ce', want: 2, got: 0 }, 't3c', { id: 'corpus:ns.elseif' }) !== 'X') bad.push('an ELSEIF program (oracle ce 2) is not class X');
  if (classify({ lines: ['PRINT 1'] }, { ce: 2, rows: [] }, { field: 'ce', want: 2, got: 0 }, 't3c', { id: 'corpus:arith.add' }) === 'X') bad.push('class X excuses a program without ELSEIF');
  if (classify({ lines: ['IF 1 THEN : ELSEIF 2 THEN : ENDIF'] }, { ce: 0, rows: [] }, { field: 'ce', want: 0, got: 2 }, 't3c', { id: 'corpus:ns.elseif' }) === 'X') bad.push('class X excuses an ELSEIF program where the oracle compiled');
  // P6.5 part c: class Z detector is exact: every row is the oracle's row with its number tokens trimmed (needs the LeapNext record in the witness); any other row difference is refused
  { const pad = (rows) => [...rows, ...Array(23 - rows.length).fill('')], zb = { rows: pad(['3.5000', '-0.0000 x', '1.50002']) }, zr = (rows) => ({ rec: { rows: pad(rows) } }), zd = { field: 'rows[0]', want: '3.5000', got: '3.5' };
    if (classify({ lines: ['PRINT 3.5'] }, zb, zd, 't3r', zr(['3.5', '0 x', '1.52'])) !== 'Z') bad.push('a trimmed screen (3.5, 0, 1.52) is not class Z');
    if (classify({ lines: ['PRINT 3.5'] }, zb, zd, 't3r', zr(['3.5', '0 x', '1.53'])) === 'Z') bad.push('class Z excuses a row that is not the trimmed oracle row');
    if (classify({ lines: ['PRINT 3.5'] }, zb, zd, 't3r', zr(['3.5', '-0 x', '1.52'])) === 'Z') bad.push('class Z excuses -0');
    if (classify({ lines: ['PRINT 3.5'] }, zb, zd, 't3r') === 'Z') bad.push('class Z without the LeapNext record');
    if (classify({ lines: ['PRINT 3.5'] }, zb, { field: 'ce', want: 0, got: 1 }, 't3r', zr(['3.5', '0 x', '1.52'])) === 'Z') bad.push('class Z excuses a ce difference');
    if (classify({ lines: ['PRINT 3.5'] }, { rows: pad(['3.5']) }, zd, 't3r', zr(['3.5'])) === 'Z') bad.push('class Z where no row differs');
    if (trimNumTokens('-0.0000') !== '0' || trimNumTokens('65535.0000') !== '65535' || trimNumTokens('-3.5000') !== '-3.5' || trimNumTokens('0.3333') !== '0.3333' || trimNumTokens('100.0100') !== '100.01') bad.push('trimNumTokens is wrong'); }
  // P5.4 (plan review M5): class S (strings to 255 and INSTR), six cases, pinned apart from the total
  const gotS = entries.filter((e) => e.part === 'P5.4');
  if (gotS.length !== PIN.S || gotS.some((e) => e.class !== 'S')) bad.push(`class S: ${gotS.length} entries, pinned ${PIN.S}`);
  { const ids = new Set(gotS.map((e) => e.unit.replace(/^t3[cr]:/, ''))); for (const id of ids) if (!['corpus:str.instr', 'corpus:lit.str.32', 'manual:app.cerr.ce70', 'corpus:str.concat_cap', 'corpus:print.wrap', 'manual:con.str.1'].includes(id)) bad.push(`class S excuses ${id}`); }
  if (classify({ lines: ['a$ = "x"'] }, { rows: [], ce: 0 }, { field: 'rows[0]', want: '1', got: '2' }, 't3r', { id: 'corpus:arith.add' }) === 'S') bad.push('class S excuses a case outside its six');
  if (classify({ lines: ['PRINT FREE()'] }, { rows: [] }, { field: 'rows[0]', want: '1', got: '2' }) !== 'R') bad.push('FREE() with a row difference is not class R');
  if (classify({ lines: ['PRINT FREE(1)'] }, { rows: [] }, { field: 'rows[0]', want: '1', got: '2' }) !== 'L') bad.push('FREE(1) with a row difference is not class L');
  if (classify({ lines: ['PRINT FREE()'] }, { rows: [] }, { field: 'ce', want: 0, got: 1 }) !== null) bad.push('a ce difference of a FREE() case was classified');
  if (entries.filter((e) => e.class === 'G' && e.part === 'P7.2').length !== PIN.G) bad.push(`class G: ${entries.filter((e) => e.class === 'G').length} entries, pinned ${PIN.G}`);
  for (const e of entries) if (e.part === 'P3.1') { if (!(e.class in got)) bad.push(`${e.unit} ${e.field}: class "${e.class}"`); else got[e.class]++; }
  got.W = entries.filter((e) => e.class === 'W' && e.part === 'P6.2b').length;   // P6.2b code review L5: class W entries carry part P6.2b
  for (const c of ['W', 'P', 'O', 'I']) if (got[c] !== PIN[c]) bad.push(`class ${c}: ${got[c]} entries, pinned ${PIN[c]}`);
  if (entries.filter((e) => e.class === 'J').length !== PIN.J || entries.some((e) => e.class === 'J' && e.part !== 'P12.1')) bad.push(`class J: ${entries.filter((e) => e.class === 'J').length} entries, pinned ${PIN.J}`);
  if (entries.length !== PIN.total) bad.push(`${entries.length} entries in total, pinned ${PIN.total}`);
  if (entries.some((e) => e.part === 'P3.1' && /\*/.test(e.unit))) bad.push('a wildcard unit in a P3.1 entry');
  // refusal: an unexplained difference is not classified (the generator stops on null); an explained one gives its class
  const k = (lines) => ({ lines }), base = { rows: ['hello', ...Array(22).fill('')], attrs: '38'.repeat(768) };
  if (classify(k(['PRINT 1']), base, { field: 'pixels', want: 'a', got: 'b' }) !== null) bad.push('a plain PRINT with a pixel difference was explained: the generator would not refuse');
  if (classify(k(['PRINT 1']), base, { field: 'ce', want: 0, got: 1 }) !== null) bad.push('a ce difference was classified');
  // P3.4: classes W and P are gone (the chip draws and reads every pixel): the same differences are refused now
  if (classify(k(['PLOT 1,1', 'PRINT "A"']), base, { field: 'rows[0]', want: 'a', got: '' }) !== null) bad.push('PLOT + text rows[0] is still explained (class W ended at P3.4)');
  if (classify(k(['PRINT POINT(1,1)']), base, { field: 'rows[0]', want: 'a', got: '' }) !== null) bad.push('POINT( after text is still explained (class P ended at P3.4)');
  if (CLASSES.some((c) => c.id === 'P')) bad.push('classes.mjs still has class P'); const cw = CLASSES.find((c) => c.id === 'W'); if (!cw || !/wide ids/.test(cw.name)) bad.push('class W (P6.2b wide ids) is missing');   // P6.2b: W is the wide-id class now; the old watch-erase W is still gone (the PLOT + text check above)
  // P3.4 (plan review M1): class I's graphics half needs the witness of the LeapNext run (a pixel entry called with INK = PAPER); a pixel difference without it is refused, with it class I
  const pxd = { field: 'pixels', want: 'a', got: 'b' };
  if (classify(k(['INK 7', 'PLOT 1,1']), base, pxd) !== null) bad.push('a pixels difference without the clash witness was explained');
  if (classify(k(['INK 7', 'PLOT 1,1']), base, pxd, 't3r', { clash: false }) !== null) bad.push('a pixels difference with clash false was explained');
  if (classify(k(['INK 7', 'PLOT 1,1']), base, pxd, 't3r', { clash: true }) !== 'I') bad.push('a pixels difference with the clash witness is not class I');
  // code review M2: a PLOT program with MODE 1 is Leap's hi-colour (class H), never watch-erase (W); an unloaded-package case (oracle ce 2) has its screen excused by B; code review L3: a variable called mode is no MODE statement
  if (classify(k(['MODE 1', 'PLOT 1,1', 'PRINT "A"']), base, { field: 'rows[0]', want: 'a', got: '' }) !== 'H') bad.push('PLOT + MODE 1 rows[0] is not class H');
  if (classify(k(['MODE 3']), { ...base, ce: 2 }, { field: 'attrs', want: 'a', got: 'b' }) !== 'B') bad.push('MODE 3 with the oracle at ce 2: the screen is not class B');
  if (classify(k(['IF mode THEN PRINT 1']), base, { field: 'ce', want: 2, got: 0 }) !== null) bad.push('a variable called mode was taken for a MODE statement');
  // P3.5 code review L4: REM text is not code: a comment that says fill or frame does not make a difference class B; the same word as a statement does
  if (classify(k(['REM fill the frame', 'PRINT 1']), base, { field: 'ce', want: 2, got: 0 }) !== null) bad.push('a REM that says fill made a ce difference class B');
  if (classify(k(['PRINT 1: REM block here']), base, { field: 'ce', want: 2, got: 0 }) !== null) bad.push('a REM after a colon that says block made a ce difference class B');
  if (classify(k(['REM x', 'FILL 1,1']), base, { field: 'ce', want: 2, got: 0 }) !== 'B') bad.push('a FILL statement after a REM line is not class B');
  // P4.2: class B2 (the old system-variable block $8000-$8259 was PEEKed or POKEd) keys on the case text and the address; a planted control for each side
  const scr = { field: 'rows[0]', want: '20', got: '0' };
  if (classify(k(['t = PEEK(33141)', 'PAUSE 20', 'PRINT PEEK(33141) - t']), base, scr) !== 'B2') bad.push('PEEK(33141) with a screen difference is not class B2');
  if (classify(k(['POKE 32768,1', 'PRINT PEEK(32768)']), base, scr) !== 'B2') bad.push('POKE 32768 with a screen difference is not class B2');
  if (classify(k(['PRINT PEEK(33370)']), base, scr) !== null) bad.push('PEEK(33370) ($825A, the first pool byte) was taken for the old system-variable block');
  if (classify(k(['PRINT PEEK(40000)']), base, scr) !== null) bad.push('PEEK(40000) was taken for the old system-variable block');
  if (classify(k(['PRINT PEEK(33141)']), base, { field: 'ce', want: 0, got: 1 }) !== null) bad.push('a ce difference was classified B2');
  const gen = Buffer.from(ctx.file('tools/gen-expected-diffs.mjs')).toString('utf8');
  if (!/no class explains it/.test(gen)) bad.push('the generator has no refusal for an unexplained difference');
  // code review finding 4 (a unit may not spawn a process, so the generator's own planted run is `node tools/gen-expected-diffs.mjs --selftest`): it reads no previous output and carries the pinned screens from tools/p31-carried.json
  if (/oldEntries|existsSync\(join\(LN, outFile\)\)/.test(gen)) bad.push('the generator reads its own previous output');
  if (!/p31-carried\.json/.test(gen)) bad.push('the generator does not read tools/p31-carried.json');
  if (!/--selftest/.test(gen) || !/no class explains it/.test(gen)) bad.push('the generator has no --selftest (planted baseline refused, unplanted accepted); run it with node tools/gen-expected-diffs.mjs --selftest');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : `the generator reads no previous output and carries tools/p31-carried.json (its refusal of a planted baseline difference is run by node tools/gen-expected-diffs.mjs --selftest); classes ${CLASSES.map((c) => c.id + ' ' + (({ ...got, ...got3, ...got5, L: gotL.L, R: gotR.length })[c.id] ?? 0)).join(', ')}, ${entries.length} entries in total; unexplained differences are refused, explained ones classified` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p31-excused-count');
