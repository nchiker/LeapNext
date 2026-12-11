// P2.4 T2 t2:p24-disk-full: capacity 600, 1,000 bytes saved over an existing 50-byte file: status 4 (at FS_WRITE or at FS_CLOSE), handle closed, the old file intact (50 bytes);
// a new file name is gone; the same on a 1 KB m: (docs/parts/P2.4.md "Disk full"). Memory host [M]; the browser and Pi hosts are read, not run.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, part, peek, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const d = diskHost({ files: { 'OLD.BIN': new Uint8Array(50).fill(9) }, capacity: 600 });
  const m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, (n) => ctx.sym('build-home', n)), bad = [], notes = [];
  K.boot();
  const closed = (h) => { part(m, 0xC4, h); return (part(m, 0xC1) & 0x20) === 0; };
  const save = (vol, name) => {            // an owned write of 1,000 bytes: the status, wherever it shows
    poke(m, K.BUF, K.bytes(1000));
    let r = K.open(2, name, { vol, owned: true, h: 0 });
    if (r.carry) return { at: 'open', a: r.a };
    r = K.rdwr('write', 0, K.BUF, 1000);
    if (r.carry) return { at: 'write', a: r.a };
    r = K.close(0);
    return r.carry ? { at: 'close', a: r.a } : { at: 'none', a: 0 };
  };
  let s = save(0, 'OLD.BIN');
  if (s.a !== 4) bad.push(`c: save over OLD.BIN: ${JSON.stringify(s)}`);
  const old = d.get('OLD.BIN');
  if (!old || old.length !== 50 || old[0] !== 9) bad.push(`c: OLD.BIN is ${old ? old.length : 'gone'} B after the failed save`);
  if (K.own() !== 0 || !closed(0)) bad.push(`c: FS_OWN ${K.own()}, handle closed ${closed(0)}`);
  notes.push(`c: failed save over OLD.BIN: status 4 at ${s.at}, OLD.BIN 50 B`);
  s = save(0, 'NEW.BIN');
  if (s.a !== 4 || d.get('NEW.BIN') !== undefined) bad.push(`c: a new name: ${JSON.stringify(s)}, file ${d.get('NEW.BIN')?.length}`);
  notes.push(`a new name: status 4 at ${s.at}, the file is gone`);
  // m: of 1 KB (FORMAT_VOLUME); the first save fits, the second does not
  part(m, 0xC8, 1); part(m, 0xC9, 0); part(m, 0xCA, 0); part(m, 0xCB, 0); part(m, 0xC2, 10); K.idle(4);
  poke(m, K.BUF, K.bytes(600));
  let r = K.open(2, 'M1.BIN', { vol: 1, owned: true, h: 0 }); r = K.rdwr('write', 0, K.BUF, 600); r = K.close(0);
  if (r.carry) bad.push(`m: the first save (600 B in 1 KB): ${r.a}`);
  s = save(1, 'M2.BIN');
  if (s.a !== 4) bad.push(`m: second save: ${JSON.stringify(s)}`);
  if (K.own() !== 0 || K.wr() !== 0 || !closed(0)) bad.push(`m: FS_OWN ${K.own()} FS_WR ${K.wr()}`);
  notes.push(`m: (1 KB) second save: status 4 at ${s.at}, handle closed`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p24-disk-full');
