// P8.1 t2:p81-files: FILES lists a volume (16 entries a page, 20 files = 2 pages, then the free line), "m:" and "c:" in any case, a bad volume is error 23, a BREAK between lines ends the run (error 66, handle 3 closed).
import { pathToFileURL } from 'node:url';
import { watchFetches, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, rowsOf, part } from '../lib/p81.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const names = Array.from({ length: 20 }, (_, i) => `F${String(i).padStart(2, '0')}.TXT`);
  const files = Object.fromEntries(names.map((n, i) => [n, new Uint8Array(i * 100 + (i === 19 ? 70000 : 0))]));
  const d = diskHost({ files });
  const k = kit(ctx, { disk: d });
  k.program(['FILES']); k.run();
  const rows = rowsOf(k), want = [...d.names()].sort().map((n) => ({ n, s: files[n].length }));
  const got = rows.slice(0, 20).map((r) => r.trim().split(/\s+/));
  if (got.length !== 20 || got.some((g, i) => g[0] !== want[i].n || +g[1] !== want[i].s)) bad.push(`20 entries: ${JSON.stringify(rows.slice(0, 3))} ... ${rows.length} rows`);
  if (!/^\d+ BYTES FREE$/.test(rows[20] ?? '') || rows.length !== 21 || k.err() !== 0) bad.push(`free line: ${rows[20]}, ${rows.length} rows, error ${k.err()}`);
  if (k.own() !== 0) bad.push('FS_OWN left set');
  notes.push('20 entries over 2 pages with their sizes, then the free line');
  // m: and the volume strings
  k.ram(64);
  for (const [s, ok] of [['"m:"', 1], ['"M:"', 1], ['"c:"', 1], ['"C:"', 1], ['""', 1], ['"w:"', 0], ['"m"', 0], ['"mm:"', 0]]) {
    k.program([`FILES ${s}`]); k.run();
    const e = k.err(), r = rowsOf(k);
    if (ok ? (e !== 0 || !/BYTES FREE$/.test(r[r.length - 1] ?? '')) : e !== 23) bad.push(`FILES ${s}: error ${e}, ${JSON.stringify(r.slice(-1))}`);
    if (ok && s.toLowerCase().includes('m') && r.length !== 1) bad.push(`FILES ${s} on an empty m: shows ${r.length} rows`);
  }
  notes.push('volumes m: c: "" in any case; w:, m, mm: are error 23; an empty m: shows only the free line');
  // BREAK between lines: after the 5th line
  k.program(['FILES']);
  let hits = 0;
  watchFetches(k.m, [k.S('OP_FILES.line')], () => { if (++hits === 6) poke(k.m, k.S('VM_HALTED'), [1]); });
  k.run();
  const r2 = rowsOf(k);
  if (r2.length < 4 || r2.length >= 20) bad.push(`BREAK after 5 lines: ${r2.length} rows`);
  if (k.own() !== 0) bad.push('BREAK left handle 3 owned');
  notes.push(`BREAK after 5 lines: ${r2.length} rows, handle 3 closed`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p81-files');
