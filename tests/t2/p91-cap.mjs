// P9.1 t2:p91-cap: the host's cap is 1 MB (HW's web host fetches the whole page before OPEN answers): a page of exactly 1,048,576 bytes copies to c: whole (COPY, raw); one byte more is the part's error 4 (44) at
// OPEN, with no file made and the handles clear; for a typed LOAD the old program is kept. A server that answers 404 is 42, any other status 45, a fetch that throws 45.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, createWebHost, MOST_BYTES, diskHost, netHandle } from '../lib/p91.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const body = (n) => Uint8Array.from({ length: n }, (_, i) => (i * 13 + (i >> 9)) & 255);
  const answers = {
    'cap.test/exact': () => new Response(body(MOST_BYTES), { status: 200 }), 'cap.test/over': () => new Response(body(MOST_BYTES + 1), { status: 200 }),
    'cap.test/gone': () => new Response('', { status: 404 }), 'cap.test/removed': () => new Response('', { status: 410 }), 'cap.test/err': () => new Response('', { status: 500 }),
    'cap.test/throws': () => { throw new Error('no route'); }, 'cap.test/small': () => new Response('PRINT 42\n', { status: 200 }),
  };
  const host = createWebHost({ fetch: async (url) => answers[url.replace('https://', '')]() });
  host.setOn(true);
  const d = diskHost({ capacity: 4 << 20 });
  const k = kit(ctx, { net: host, disk: d });
  const cp = async (src) => { k.program([`COPY "w:${src}" TO "c:X.DAT"`]); await k.arun(); return k.err(); };
  let e = await cp('cap.test/exact');
  const f = d.get('X.DAT');
  if (e !== 0 || !f || f.length !== MOST_BYTES || f.some((v, i) => v !== ((i * 13 + (i >> 9)) & 255))) bad.push(`1 MB: error ${e}, file ${f?.length}`);
  d.put('X.DAT', Uint8Array.from([1, 2, 3]));
  e = await cp('cap.test/over');
  if (e !== 44 || d.get('X.DAT')?.length !== 3) bad.push(`1 MB + 1: error ${e}, X.DAT ${d.get('X.DAT')?.length} B (the old file stays)`);
  if (k.own() !== 0 || k.netu() !== 0 || netHandle(k.m, 3).state !== 'closed') bad.push(`after the 44: FS_OWN ${k.own()} FS_NETU ${k.netu()} part 3 ${netHandle(k.m, 3).state}`);
  notes.push('1,048,576 bytes copy whole; 1,048,577 is 44 and the old file stays');
  for (const [name, want] of [['cap.test/gone', 42], ['cap.test/removed', 42], ['cap.test/err', 45], ['cap.test/throws', 45]]) {
    e = await cp(name);
    if (e !== want) bad.push(`${name}: error ${e}, want ${want}`);
  }
  notes.push('404 and 410 are 42; status 500 and a fetch that throws are 45');
  // a typed LOAD that fails keeps the old program
  k.program(['PRINT 7']); k.run(); k.key([32]); k.wait();
  await k.atype('LOAD "w:cap.test/over"');
  if (!/RUNTIME ERROR 44/.test(k.text().join('|'))) bad.push(`typed LOAD of 1 MB + 1: ${k.text().join('|')}`);
  k.key([32]); k.wait();
  await k.arun();
  if (k.err() !== 0 || !k.text().some((r) => r.trim() === '7')) bad.push(`the old program after the 44: error ${k.err()} ${k.text().join('|')}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p91-cap');
