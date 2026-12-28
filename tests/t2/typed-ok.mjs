// t2:typed-ok (docs/parts/ramdisk-msg.md): a typed ':' line that ends without an error and leaves the screen blank shows OK on the last row; anything drawn, printed or wrong does not.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, screen } from '../lib/p81.mjs';
import { chipWide, chipState } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const k = kit(ctx, { disk: diskHost({ files: { 'A.TXT': Uint8Array.from([1, 2, 3]) } }) });
  const typed = (line) => {
    k.type(line);
    const r = { err: k.err(), mode: chipState(k.m).mode, rows: screen(k.m).map((x) => x.trimEnd()) };
    k.key([32]); k.wait();
    return r;
  };
  const onlyOk = (r) => r.rows[r.rows.length - 1] === 'OK' && r.rows.slice(0, -1).every((x) => x === '');
  const hasOk = (r) => r.rows.some((x) => x.trim() === 'OK');
  const show = (line, r) => `${line}: error ${r.err}, mode ${r.mode}, lines ${JSON.stringify(r.rows.filter((x) => x))}`;
  for (const line of [':x=1', ':SPEED 1', ':COPY "A.TXT" TO "B.TXT"', ':DELETE "B.TXT"', ':POKE 40000,1', ':PAPER 2: CLS', ':MODE 4', ':MODE 5']) {
    const r = typed(line);
    if (r.err !== 0 || !onlyOk(r)) bad.push(show(line, r));
  }
  notes.push('OK alone for a variable, SPEED, COPY, DELETE, POKE, PAPER with CLS, MODE 4 and MODE 5');
  for (const [line, err] of [[':PRINT "a"', 0], [':PLOT 250,190', 0], [':RAMDISK 64', 0], [':DELETE "NOPE"', 22]]) {
    const r = typed(line);
    if (r.err !== err || hasOk(r) || r.rows.every((x) => x === '')) bad.push(show(line, r));
  }
  k.type(':FILL 100,100');                                                  // the whole screen filled: its text reads blank, so the pixels are read
  const filled = chipWide(k.m), full = (r, c) => filled.cell(r, c).bytes.every((b) => b === 255);
  if (k.err() !== 0 || !full(0, 0) || !full(23, 0) || !full(23, 1)) bad.push(`:FILL: error ${k.err()}, cells ${filled.cell(0, 0).bytes} / ${filled.cell(23, 0).bytes}`);
  k.key([32]); k.wait();
  k.program(['x = 1']); k.run();
  const rows = screen(k.m);
  if (k.err() !== 0 || rows.some((x) => x.trim() !== '')) bad.push(`silent RUN: ${JSON.stringify(rows.filter((x) => x))}`);
  notes.push('no OK after PRINT, PLOT, FILL, RAMDISK 64, a DELETE that fails (22) or a silent RUN');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:typed-ok');
