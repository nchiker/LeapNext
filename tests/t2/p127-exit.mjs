// P12.7 t2:p127-exit: windows closed on end, STOP, BREAK (also in INPUT), error, typed line, NEW and MODE, before the message, the pixels kept; a trapped error keeps them; a program ending in mode 4 then LIST; CAMERA and a sprite in use at the end. Mutant: no close at exit.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { pressKeys, typeKeys, poke } from '../../tools/machine.mjs';
import { kit, checker, patchBank, patchHome, runFrames, bankSym, diskHost } from '../lib/p127.mjs';

export default async function run(ctx) {
  const { bad, is, result } = checker();

  const closed = (k) => [k.state().cur, k.state().open, k.sel(), k.state().pr];
  const WIN = 'WINDOW 1, 0, 1, 8, 3 : WINDOW 1 : PRINT "in win"';
  const ended = (lines, patch) => { const k = kit(ctx, { patch }); k.prog(lines); k.go(); return k; };
  for (const [tag, lines, err] of [['end', [WIN], 0], ['STOP', [WIN, 'STOP'], 0], ['error', [WIN, 'a = 1 / 0'], 5], ['error with a window over row 23', [WIN, 'WINDOW 2, 0, 20, 32, 4', 'a = 1 / 0'], 5], ['with a camera and a sprite', ['SPRITE 0, 20, 20, 0 : CAMERA 8, 8', WIN], 0]]) {
    const k = ended(lines);
    is(`${tag}: closed at the message`, [k.ve(), closed(k), k.rec(1)[2], k.screen()[1]], [err, [0, 0, 0, [32, 24]], 0, 'in win']);
    if (err && !k.screen().some((r) => /ERROR 5/.test(r))) bad.push(`${tag}: message not seen`);
    k.end();
  }
  for (const [tag, lines] of [['BREAK in a loop', [WIN, 'again: PRINT "x"; : GOTO again']], ['BREAK in INPUT', [WIN, 'INPUT a$', 'PRINT "no"']]]) {
    const k = kit(ctx); k.prog(lines);
    if (tag === 'BREAK in INPUT') k.go();
    else { typeKeys(k.m, k.SY, [82, 85, 78]); poke(k.m, k.S('KBD_LASTK'), [13]); poke(k.m, k.S('KBD_KEYHIT'), [1]); }   // RUN, not waited for
    runFrames(k.m, 30);
    pressKeys(k.m, [[0, 0], [7, 0]], true); runFrames(k.m, 5); if (tag === 'BREAK in INPUT') { k.key(13); } else k.F.wait(); pressKeys(k.m, [[0, 0], [7, 0]], false);
    is(tag, [k.ve(), closed(k)], [66, [0, 0, 0, [32, 24]]]);
    k.end();
  }
  {
    // the last window number is closed too
    const open6 = (patch) => { const k = ended([WIN, 'WINDOW 6, 20, 10, 4, 2'], patch); const o = [k.state().open, k.rec(6)[2]]; k.end(); return o; };
    is('window 6 closed at the end', open6(null), [0, 0]);
    if (JSON.stringify(open6(patchBank(5, 'UW_CLOSEALL', 8, [0x0E, 0x06], [null, 0x05]))) === JSON.stringify([0, 0])) bad.push('the mutant that skips window 6 passes');
  }
  {
    // a trapped error keeps the windows and the current one
    const k = ended([WIN, 'WHEN ERROR', 'a = 1 / 0', 'END WHEN', 'PRINT "after"', 'INPUT q$']);
    is('trapped', [k.state().cur, k.state().open, k.sel(), k.box(0, 1, 8, 3)], [1, 1, 0, ['in win', 'after', '']]);
    k.key(13); k.end();
  }
  {
    // a typed line's windows last for that line only; NEW
    const k = kit(ctx); k.out(':WINDOW 1, 0, 0, 8, 2 : WINDOW 1 : PRINT "typed"');
    is('typed line', closed(k).slice(0, 3), [0, 0, 0]);
    k.prog([WIN]); k.out('RUN'); k.end(); k.out('NEW');
    is('NEW', closed(k).slice(0, 3), [0, 0, 0]);
  }
  for (const mode of [4, 6]) {
    const k = kit(ctx); k.prog([`MODE ${mode}`, WIN]); k.go(); k.end();
    const listed = k.out('LIST').join('|');
    is(`ended in mode ${mode} with a window open, then LIST`, [listed.includes('PRINT "in win"'), listed.includes('MODE ' + mode), closed(k).slice(0, 3)], [true, true, [0, 0, 0]]);
    k.end();
  }
  {
    // MODE with a window current: closed, the screen current, the colours in force stay
    const k = ended([WIN, 'INK 3 : MODE 2 : PRINT "m"', 'INPUT q$']);
    is('MODE', [closed(k), k.screen()[0], k.cell(0, 0).ink], [[0, 0, 0, [32, 24]], 'm', 3]);
    k.key(13); k.end();
  }
  {
    // LOAD ... PICTURE: the same mode keeps the windows open and overwrites what they show; another mode closes them
    const lines = ['PRINT "picture"', 'SAVE "P2" PICTURE', 'CLS', WIN, 'LOAD "P2" PICTURE', 'INPUT a$', 'MODE 4 : SAVE "P4" PICTURE : MODE 2', WIN, 'LOAD "P4" PICTURE', 'INPUT b$'];
    const k = kit(ctx, { disk: diskHost() }); k.prog(lines); k.go();
    is('LOAD PICTURE, same mode', [k.ve(), k.state().cur, k.state().open, k.sel(), k.screen().slice(0, 2)], [0, 1, 1, 0, ['picture', '']]);
    k.key(13);
    is('LOAD PICTURE, another mode', [k.ve(), closed(k)], [0, [0, 0, 0, [64, 24]]]);
    k.key(13); k.end();
  }
  {
    // Reset in a waiting program with a window open: the warm start closes them
    const k = ended([WIN, 'INPUT q$']);
    k.m.reset(); runFrames(k.m, 200);
    is('Reset', [closed(k), k.rec(1)[2]], [[0, 0, 0, [64, 24]], 0]);
  }
  {
    const k = ended([WIN], patchBank(5, 'B5_MOTION.exit', 8, [0xB7, 0x28], [null, 0x18]));
    if (k.state().open === 0) bad.push('the mutant without the close at exit passes');
  }

  return result("closed at end, STOP, error, BREAK, typed line, NEW, MODE and before LIST from modes 4 and 6; kept by a trap; window 6 too; mutants seen");
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p127-exit');
