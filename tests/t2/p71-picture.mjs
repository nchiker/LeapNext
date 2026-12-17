// P7.1 t2:p71-picture: PICTURE d,s in modes 2, 4, 6: registers and pixels of each picture; a latch wait only when s changes; error 14 writes nothing; compile errors.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit } from '../lib/p71.mjs';
import { ctxEnv, runCase } from '../lib/t3.mjs';

export default async function run(ctx) {
  const bad = [];
  for (const mode of [2, 4, 6]) {
    const k = kit(ctx);
    k.program([`MODE ${mode}`, 'PICTURE 1, 0', 'BLOCK 0, 0, 7, 7', 'PICTURE 0, 0', 'BLOCK 32, 0, 39, 7', 'INPUT a$']); k.run();
    const any = (p, x) => { for (let y = 0; y < (mode >= 5 ? 384 : 192); y++) if (k.px(p, x + 3, y) !== 7) return true; return false; };
    const got = [any(0, 0), any(0, 32), any(1, 0), any(1, 32), k.v.drawn, k.v.shown, k.v.mode].join();
    if (got !== [false, true, true, false, 0, 0, mode].join()) bad.push(`mode ${mode}: ${got}`);
  }
  const num = (lines) => { const k = kit(ctx); k.program(lines); k.run(); const n = k.text().map((r) => r.trim()).find((r) => /^\d+$/.test(r)); return [Number(n), k]; };
  const [same] = num(['a = FRAMES()', 'FOR i = 1 TO 30', 'PICTURE 1, 0 : PICTURE 0, 0', 'NEXT i', 'PRINT FRAMES() - a']);
  const [swap, k] = num(['a = FRAMES()', 'FOR i = 1 TO 30', 'PICTURE 1, 1 : PICTURE 0, 0', 'NEXT i', 'PRINT FRAMES() - a']);
  if (!(same < 15 && swap >= 59)) bad.push(`frames: s unchanged ${same}, s changing ${swap}`);
  k.enter();
  k.program(['PICTURE 1, 1', 'INPUT a$']); k.run();
  if (k.v.shown !== 1 || k.v.drawn !== 1) bad.push(`PICTURE 1,1: drawn ${k.v.drawn} shown ${k.v.shown}`);
  for (const s of ['PICTURE 2, 0', 'PICTURE 0, 2', 'PICTURE 0 - 1, 0', 'PICTURE 1, 0 - 1']) {
    const e = kit(ctx); let writes = 0, sel = 0;
    e.program([s]);
    e.go(); e.wait();
    if (e.cell('VM_ERROR_CODE')[0] !== 14 || e.v.drawn !== 0 || e.v.shown !== 0) bad.push(`${s}: error ${e.cell('VM_ERROR_CODE')[0]}, drawn ${e.v.drawn}, shown ${e.v.shown}`);
  }
  const env = ctxEnv(ctx);
  for (const [line, ce] of [['PICTURE 1', 28], ['CAMERA 1', 28], ['FLIP 1', 64]]) {
    const got = runCase(env, { id: 'p71', set: 'p71', lines: [line], keys: [], maxi: 60_000_000, packages: [], post_lost: false, tags: [] }, 'compile').t3c.ce;
    if (got !== ce) bad.push(`${line}: compile error ${got}, want ${ce}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : `modes 2, 4, 6 draw on d and show s; unchanged s: ${same} frames for 60 PICTUREs, changing: ${swap}; error 14 and the compile errors` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p71-picture');
