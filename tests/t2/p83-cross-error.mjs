// P8.3 t2:p83-cross-error (M1 of the plan review, docs/parts/P8.1.md 0): a background failure of ANOTHER handle is not this call's error. Handle 0 reads a long file on a host whose read fails from the
// second call; handle 1 writes: its OPEN, FPRINT and CLOSE succeed and the file holds the text; the failed read handle then gives its own error (26) at its next FLINE$ that needs the host.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost } from '../lib/p81.mjs';

const text = (d, n) => Buffer.from(d.get(n) || []).toString('latin1');

export default async function run(ctx) {
  const bad = [], notes = [];
  const big = Uint8Array.from({ length: 6000 }, (_, i) => (i % 40 === 39 ? 13 : 65 + (i % 26)));
  const d = diskHost({ files: { 'BIG.TXT': big }, fail: { method: 'read', after: 3 } });
  const k = kit(ctx, { disk: d });
  k.program(['a = OPEN("BIG.TXT", "r")', 'a$ = FLINE$(a)', 'h = OPEN("W.TXT", "w")', 'FPRINT h, "mine"', 'CLOSE h', 'PRINT "closed"']);
  k.run();
  const e1 = k.err();
  if (e1 !== 0 || text(d, 'W.TXT') !== 'mine\r') bad.push(`the write handle beside a failing reader: error ${e1}, file ${JSON.stringify(text(d, 'W.TXT'))}`);
  notes.push(`write handle beside a failing reader: error ${e1}, file written`);
  k.program(['a = OPEN("BIG.TXT", "r")', 'FOR i = 1 TO 200', 'a$ = FLINE$(a)', 'NEXT i']); k.run();
  if (k.err() !== 26) bad.push(`the reader's own failure: error ${k.err()}, want 26`);
  notes.push(`the reader's own failure: error ${k.err()}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p83-cross-error');
