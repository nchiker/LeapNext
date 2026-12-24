// P13.D stage 3 t2:p13d-invert (docs/parts/P13.D_drawing.md 5): without the colour rule (modes 3-6 by the owner's decision; modes 1-2 with a colour above 7 or a loaded picture by the review's Q5) INVERT is the
// chip's FLIP: inside the box every dot changes between its own cell's two colours, no record changes, INK, PAPER, OVER and INVERSE have no effect, nothing shows where ink equals paper, and twice gives the
// picture back. Text in three colour pairs and one ink = paper cell run are turned over.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker, diskHost } from '../lib/p127.mjs';
import { chipWide } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const { bad, is, result } = checker();
  const BOX = [5, 3, 61, 44];
  const TEXT = ['INK 1 : PAPER 6 : AT 0, 0 : PRINT "ABCDEFGH";', 'INK 2 : PAPER 5 : AT 2, 0 : PRINT "IJKLMNOP";', 'INK 4 : PAPER 3 : AT 4, 0 : PRINT "QRSTUVWX";', 'INK 2 : PAPER 2 : AT 5, 0 : PRINT "SAME";'];
  const cases = [['mode 3', ['MODE 3']], ['mode 4', ['MODE 4']], ['mode 6', ['MODE 6']], ['mode 2 INK 200', ['MODE 2'], ['INK 200']], ['mode 2 after LOAD PICTURE', ['MODE 2'], ['SAVE "L" PICTURE', 'LOAD "L" PICTURE']]];
  for (const [tag, mode, extra = []] of cases) {
    const snap = (lines) => {
      const k = kit(ctx, { disk: diskHost() }), r = k.run([...mode, 'CLS', ...TEXT, ...extra, ...lines, 'AT 20, 0']);
      const w = chipWide(k.m), px = [], rec = [];
      for (let y = 0; y < 56; y++) for (let x = 0; x < 72; x++) px.push(w.pixel(x, y));
      for (let row = 0; row < 7; row++) for (let c = 0; c < 9; c++) { const cl = w.cell(row, c); rec.push([cl.ink, cl.paper, cl.flags]); }
      k.done(); is(`${tag}: run ${lines.join(' : ')}`, [r.ce, r.ve], [0, 0]); return { px, rec };
    };
    const a = snap([]), inv = `INVERT ${BOX.join(', ')}`;
    const b = snap([`OVER 0 : INK ${tag.endsWith('200') ? 201 : 3} : PAPER 4 : BRIGHT 1`, inv]);
    const want = a.px.map((v, i) => {
      const x = i % 72, y = Math.floor(i / 72), [ink, paper] = a.rec[(y >> 3) * 9 + (x >> 3)];
      return x >= BOX[0] && x <= BOX[2] && y >= BOX[1] && y <= BOX[3] ? (v === paper ? ink : paper) : v;
    });
    is(`${tag}: INVERT once, dots unlike the model`, b.px.filter((v, i) => v !== want[i]).length, 0);
    is(`${tag}: INVERT once, records`, JSON.stringify(b.rec) === JSON.stringify(a.rec), true);
    is(`${tag}: INVERT once changes dots`, b.px.filter((v, i) => v !== a.px[i]).length > 500, true);
    is(`${tag}: the ink = paper cells do not change`, b.px.filter((v, i) => v !== a.px[i] && Math.floor(i / 72) >= 40 && i % 72 < 32).length, 0);
    const c = snap([inv, 'INVERSE 1 : OVER 1', inv]);
    is(`${tag}: INVERT twice`, [c.px.filter((v, i) => v !== a.px[i]).length, JSON.stringify(c.rec) === JSON.stringify(a.rec)], [0, true]);
  }
  return result(`${cases.length} set-ups: INVERT turns each cell's own two colours over inside the box, keeps the records, shows nothing where ink = paper, and twice gives the picture back`);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p13d-invert');
