// P12.7 t2:p127-input: a number and a string INPUT with DELETE in a window, on its last row and in a full window.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker, patchBank, patchHome, runFrames, bankSym, diskHost } from '../lib/p127.mjs';

export default async function run(ctx) {
  const { bad, is, result } = checker();

  const k = kit(ctx);
  k.prog(['WINDOW 1, 2, 2, 8, 3 : WINDOW 1', 'PRINT "a" : PRINT "b"', 'INPUT n', 'INPUT s$', 'PRINT n; s$;', 'INPUT q$']);
  k.go();
  const w = () => k.box(2, 2, 8, 3);
  is('waiting on the last row', [k.ve(), w()], [0, ['a', 'b', '']]);
  k.key(49, 50, k.S('KEY_DELETE'), 51);
  is('typed with DELETE', w(), ['a', 'b', '13']);
  k.key(13);
  is('the line end leaves it full', [w(), k.state().pos], [['a', 'b', '13'], [3, 0]]);
  k.key(120, 121, k.S('KEY_DELETE'), 122);
  is('the next letter scrolls, DELETE in the new row', [w(), k.state().pos], [['b', '13', 'xz'], [2, 2]]);
  k.key(13);
  is('output', [k.ve(), w()], [0, ['13', 'xz', '13xz']]);
  is('outside untouched', [k.screen()[1], k.screen()[5], k.sel()], ['', '', 0]);
  k.key(13); k.end();

  return result("number and string INPUT with DELETE on the last row and in a full window");
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p127-input');
