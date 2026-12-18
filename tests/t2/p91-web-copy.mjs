// P9.1 t2:p91-web-copy: COPY "w:host/path" TO "c:NAME" copies the bytes as they are (OPEN_WEB, not text): all 256 byte values exactly, a page over 70,000 bytes, an empty page, a name of 255 characters
// (the source is quoted at LN_CHUNK_BUF); the source handle (3) is closed after; a full disk keeps the old file (error 24) and FS_OWN, FS_NETU are clear; a 404 makes no file (42); a destination on w: is 25,
// COPY from w: to w: too; n: is 23 (P9.2 refuses both ways); COPY with three user handles open is 27.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, createPretendWeb, netHandle, str } from '../lib/p91.mjs';

const eq = (a, b) => a && b && a.length === b.length && a.every((v, i) => v === b[i]);

export default async function run(ctx) {
  const bad = [], notes = [];
  const all256 = Uint8Array.from({ length: 256 }, (_, i) => i);
  const big = Uint8Array.from({ length: 70001 }, (_, i) => (i * 31 + (i >> 8) * 7 + 3) & 255);
  const longName = 'h.test/' + 'p'.repeat(246);   // "w:" and this are 255 characters: the longest string
  const pages = { 'h.test/all': all256, 'h.test/big': big, 'h.test/empty': new Uint8Array(0), [longName]: all256.subarray(0, 100), 'h.test/huge': new Uint8Array(40000) };
  const d = diskHost({ files: { 'OLD.DAT': Uint8Array.from([9, 9, 9]) } });
  const k = kit(ctx, { disk: d, net: createPretendWeb(pages, { openDelay: 2, readDelay: 1 }) });
  const cp = (src, dst) => { k.program([`COPY "w:${src}" TO "c:${dst}"`]); k.run(); return k.err(); };
  let e = cp('h.test/all', 'ALL.DAT');
  if (e !== 0 || !eq(d.get('ALL.DAT'), all256)) bad.push(`256 values: error ${e}, file ${d.get('ALL.DAT')?.length}`);
  e = cp('h.test/big', 'BIG.DAT');
  if (e !== 0 || !eq(d.get('BIG.DAT'), big)) bad.push(`70,001 bytes: error ${e}, file ${d.get('BIG.DAT')?.length}`);
  e = cp('h.test/empty', 'EMPTY.DAT');
  if (e !== 0 || !d.get('EMPTY.DAT') || d.get('EMPTY.DAT').length !== 0) bad.push(`an empty page: error ${e}, file ${d.get('EMPTY.DAT')?.length}`);
  k.program(['a$ = "w:h.test/"', 'FOR i = 1 TO 246', 'a$ = a$ + "p"', 'NEXT i', 'COPY a$ TO "c:LONG.DAT"']); k.run(); e = k.err();
  if (e !== 0 || !eq(d.get('LONG.DAT'), all256.subarray(0, 100))) bad.push(`a 255-character name: error ${e}, file ${d.get('LONG.DAT')?.length}`);
  if (k.own() !== 0 || k.netu() !== 0 || k.user() !== 0 || netHandle(k.m, 3).state !== 'closed') bad.push(`after COPY: FS_OWN ${k.own()} FS_NETU ${k.netu()} FS_USER ${k.user()} part 3 ${netHandle(k.m, 3).state}`);
  notes.push('256 values exact, 70,001 bytes exact, an empty page, a 255-character name; the handles are clear');
  // full disk: the old file stays
  const d2 = diskHost({ files: { 'OLD.DAT': Uint8Array.from([9, 9, 9]) }, capacity: 20000 });
  ctx.release(k.m);
  const k2 = kit(ctx, { disk: d2, net: createPretendWeb(pages) });
  k2.program(['COPY "w:h.test/huge" TO "c:OLD.DAT"']); k2.run(); e = k2.err();
  if (e !== 24 || !eq(d2.get('OLD.DAT'), Uint8Array.from([9, 9, 9]))) bad.push(`full disk: error ${e}, OLD.DAT ${d2.get('OLD.DAT')}`);
  if (k2.own() !== 0 || k2.netu() !== 0 || netHandle(k2.m, 3).state !== 'closed') bad.push(`after the full disk: FS_OWN ${k2.own()} FS_NETU ${k2.netu()} part 3 ${netHandle(k2.m, 3).state}`);
  ctx.release(k2.m);
  const k3 = kit(ctx, { disk: d, net: createPretendWeb(pages, { openDelay: 2, readDelay: 1 }) });
  notes.push('a full disk: 24, the old file is kept, the net handle is aborted');
  e = cp('h.test/none', 'NONE.DAT');
  if (e !== 42 || d.get('NONE.DAT')) bad.push(`404: error ${e}, file ${!!d.get('NONE.DAT')}`);
  // the destination on a net volume
  k3.program(['COPY "c:ALL.DAT" TO "w:h.test/x"']); k3.run();
  if (k3.err() !== 25) bad.push(`COPY to w:: ${k3.err()}`);
  k3.program(['COPY "w:h.test/all" TO "w:h.test/x"']); k3.run();
  if (k3.err() !== 25) bad.push(`COPY w: to w:: ${k3.err()}`);
  k3.program(['COPY "w:h.test/all" TO "n:3"']); k3.run();
  if (k3.err() !== 23) bad.push(`COPY to n: (P9.2 refuses): ${k3.err()}`);
  k3.program(['COPY "n:3" TO "c:N.DAT"']); k3.run();
  if (k3.err() !== 23) bad.push(`COPY from n: (P9.2 refuses): ${k3.err()}`);
  notes.push('COPY to w: 25 (also w: to w:), n: 23');
  // three user handles open: COPY is 27
  k3.program(['a = OPEN("w:h.test/all", "r")', 'b = OPEN("w:h.test/all", "r")', 'c = OPEN("w:h.test/all", "r")', 'COPY "w:h.test/all" TO "c:Z.DAT"']); k3.run();
  if (k3.err() !== 27 || d.get('Z.DAT')) bad.push(`COPY with three open: ${k3.err()}`);
  // typed COPY (an immediate statement) after the run
  k3.program(['PRINT 1']); k3.run();
  k3.key([32]); k3.wait();
  k3.key([...Buffer.from(':COPY "w:h.test/all" TO "c:TYPED.DAT"', 'latin1'), 13]); k3.wait();
  if (!eq(d.get('TYPED.DAT'), all256)) bad.push(`typed COPY: file ${d.get('TYPED.DAT')?.length}`);
  notes.push('COPY with three handles open 27; typed :COPY works');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p91-web-copy');
