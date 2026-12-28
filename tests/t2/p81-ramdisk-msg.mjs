// t2:p81-ramdisk-msg (docs/parts/ramdisk-msg.md): a typed RAMDISK says what it did; in a stored program, also one a typed line CALLs, it is silent; an error shows no line.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, rowsOf } from '../lib/p81.mjs';
import { peek } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const k = kit(ctx, { disk: diskHost() });
  const typed = (line) => {
    k.type(line);
    const r = { err: k.err(), rows: rowsOf(k).map((x) => x.trim()) };
    k.key([32]); k.wait();
    return r;
  };
  const said = (r) => r.rows.filter((x) => /RAM DISK/.test(x) && !/RAMDISK/.test(x));
  const want = (line, text) => {
    const r = typed(line), s = said(r);
    if (r.err !== 0 || s.length !== 1 || s[0] !== text) bad.push(`${line}: error ${r.err}, lines ${JSON.stringify(r.rows)}`);
  };
  for (const kb of [1, 64, 1024]) want(`:RAMDISK ${kb}`, `RAM DISK ${kb}K`);
  want(':RAMDISK 0', 'RAM DISK REMOVED');
  notes.push('typed: RAM DISK 1K, 64K, 1024K and REMOVED');
  for (const [line, code] of [[':RAMDISK 1025', 24], [':RAMDISK 0 - 1', 14]]) {
    const r = typed(line);
    if (r.err !== code || said(r).length) bad.push(`${line}: error ${r.err}, lines ${JSON.stringify(r.rows)}`);
  }
  notes.push('errors 24 and 14 unchanged, no line');
  k.type('NEW');
  k.program(['RAMDISK 64', 'RAMDISK 0', 'RAMDISK 8', 'PRINT 7']); k.run();
  let rows = rowsOf(k).map((x) => x.trim());
  if (k.err() !== 0 || rows.join('|') !== '7') bad.push(`program: error ${k.err()}, lines ${JSON.stringify(rows)}`);
  k.program(['PRINT 7', 'END', 'PROC mk()', 'RAMDISK 16', 'PRINT 5', 'ENDP']); k.run();
  if (k.err() !== 0) bad.push(`PROC program: error ${k.err()}`);
  k.key([32]); k.wait(); k.ran = false;
  const end = () => peek(k.m, k.S('CUR_EDIT_INDEX'), 2).join() === peek(k.m, k.S('SRC_LINES'), 2).join();
  for (let i = 0; i < 400 && !end(); i++) { k.key([k.S('KEY_PAGE_DOWN')]); k.wait(); }
  const r = typed(':CALL mk()');
  if (r.err !== 0 || said(r).length || !r.rows.includes('5')) bad.push(`typed CALL: error ${r.err}, lines ${JSON.stringify(r.rows)}`);
  want(':RAMDISK 32', 'RAM DISK 32K');
  notes.push('silent in a program and in a PROC a typed line calls; typed after it says the line');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p81-ramdisk-msg');
