// P12.8b t2:p128b-words: the old MOVE forms still compile, a CALL or FN after MOVE s(,) is right (STR_ARG), spaces in the mark, typed lines, LIST and SAVE / LOAD keep the text. Mutants: STR_ARG not cleared; the old path not taken for a function's name.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, fill, patchBank, diskHost, runFrames } from '../lib/p128.mjs';

const S = fill('s', [[11, 12], [13, 14]]);
export default async function run(ctx) {
  const bad = [];
  const is = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
  const xy = (k, n) => k.rec(n).slice(0, 2);
  const calls = [...S, 'MOVE s(,) : CALL p(1)', 'MOVE s(,), FN f(1)', 'PRINT "f"; FN f(2)', 'INPUT q$', 'END', 'DEF FN f(a) = a + 1', 'PROC p(a):', 'PRINT "p"; a', 'ENDP'];
  const stranded = (patch) => { const k = kit(ctx, { patch }); k.prog(calls); k.go(); runFrames(k.m, 3); const out = [k.ce(), k.ve(), k.rows().includes('p1'), k.rows().includes('f3')]; return { k, out }; };
  {
    const { k, out } = stranded(null);
    is('a CALL and an FN after MOVE s(,)', out, [0, 0, true, true]);
    is('n from FN f(1)', xy(k, 3), [13, 14]);
  }
  if (stranded(patchBank(3, 'COMPILE_MOVE', 40, [0xAF, 0x32, null, null], [0, 0, 0, 0])).out.join() === '0,0,true,true') bad.push('the mutant that leaves STR_ARG set passes');
  const old = [...S, 'MOVE FRAMES() * 0, 70, 71', 'MOVE s(0, 0) - 9, 80, 81', 'x = 90 : MOVE 3, x, x + 1', 'MOVE s ( , ) , 5'];
  {
    const k = kit(ctx), r = k.run(old);
    is('the three-value forms and a spaced mark', [r.ce, r.ve, xy(k, 0), xy(k, 2), xy(k, 3), xy(k, 5), xy(k, 6)], [0, 0, [70, 71], [80, 81], [90, 91], [11, 12], [13, 14]]);
    k.done();
    const m = kit(ctx, { patch: patchBank(3, 'COMPILE_MOVE', 20, [0x78, 0xFE, 0x02, 0x20], [0x78, 0xFE, 0x03, 0x28]) }), r2 = m.run(old);
    if (r2.ce === 0) bad.push('the mutant that takes a function name for an array passes');
  }
  {
    // typed lines after a run (the editor clears the sprites, so the write-back is what is read): MOVE t(,) and a CALL on the same line, twice
    const k = kit(ctx); k.run([...fill('t', [[11, 12, 1, 1]]), 'PRINT 1', 'INPUT q$', 'END', 'PROC p(a):', 'PRINT "p"; a', 'ENDP']); k.done();
    const a = k.out(':MOVE t(,) : CALL p(1) : PRINT t(0, 0); " "; t(0, 1)');
    is('a typed MOVE t(,) after a run, then a CALL', [k.ce(), k.ve(), a.includes('p1'), a.includes('12 13')], [0, 0, true, true]);
    const b = k.out(':MOVE t(,), 30 : PRINT t(0, 0); " "; t(0, 1)');
    is('typed again', [k.ce(), k.ve(), b.includes('13 14')], [0, 0, true]);
  }
  {
    const disk = diskHost(), k = kit(ctx, { disk }), lines = [...S, 'MOVE s(,), 40', 'PRINT "m"'];
    k.prog(lines);
    const listed = k.out('LIST').join('|');
    is('LIST', listed.includes('MOVE s(,), 40'), true);
    k.out('SAVE "m"'); k.out('NEW'); k.out('LOAD "m"');
    const r = k.run([]);
    is('SAVE, NEW, LOAD (the program kept, then run)', [r.ce, r.ve], [0, 0]);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : 'CALL and FN after MOVE s(,), three-value MOVE forms, a spaced mark, typed lines, LIST and SAVE/LOAD; both mutants seen' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p128b-words');
