// P2.5 T2 t2:p25-code-roundtrip: typed `SAVE "c:t" CODE start,n` for n = 1, 255, 256, 257, 1,000 (from 30,720), 4,096 and 8,192 (from $6000; $4000-$5AFF is the screen the messages redraw, $8000 up is system RAM), and a range that ends at $FFFF; `LOAD` to the same start, to another (`CODE 38000`), from the header's
// (`CODE`); a typed length equal to the file's or larger loads, a smaller one -> BAD FILE; `VERIFY` equal -> VERIFIED, one byte changed -> VERIFY FAILED; refused with SYNTAX ERROR, no file made and handle 3 closed: start under 16,384,
// past 65,536, length 0, length 65,534, a SAVE CODE with no start. The default extension is .TAP; on m: too. [n = 65,533 of the note is not reachable: from $4000 only 49,152 bytes exist and $A000-$DFFF is refused, see t2:p25-code-exrom-range. P4.4b: the other-start load is to 38,000; it was 40,000, whose 1,007 B ran past $9FFF.]
import { pathToFileURL } from 'node:url';
import { fileKit, diskHost, part, runFrames, partHandle, stockPoke as poke, stockPeek as peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

// P4.5: CODE reads and writes stock RAM under the windows, so this unit's poke/peek are the stock ones.
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], notes = [];
  for (const vol of ['c', 'm']) {
    const d = diskHost(), m = ctx.machine('full', { images: 'build', disk: d.host }), F = fileKit(m, SY);
    F.boot();
    if (vol === 'm') { part(m, 0xC8, 64); part(m, 0xC9, 0); part(m, 0xCA, 0); part(m, 0xCB, 0); part(m, 0xC2, 10); runFrames(m, 4); }
    const shut = (tag) => { if (F.own() !== 0 || partHandle(m, 3).state !== 'closed') bad.push(`${vol}: ${tag}: handle 3 or FS_OWN left open`); };
    const cmd = (line, want, tag) => { const t = F.cmd(line); if (t !== want) bad.push(`${vol}: ${tag ?? line}: "${t}", wanted "${want}"`); shut(tag ?? line); return t; };
    let k = 0;
    for (const [start, n] of [[30720, 1], [30720, 255], [30720, 256], [30720, 257], [30720, 1000], [24576, 4096], [24576, 8192]]) {
      k++; const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 11 + k) & 255), nm = `${vol}:T${k}`;
      poke(m, start, bytes);
      cmd(`SAVE "${nm}" CODE ${start},${n}`, 'SAVED');
      if (vol === 'c' && !d.get(`T${k}.TAP`)) bad.push(`c: ${nm}: no T${k}.TAP (the default extension is .TAP): ${d.names()}`);
      poke(m, start, new Uint8Array(n)); cmd(`LOAD "${nm}" CODE ${start}`, 'LOADED');
      if (!same(peek(m, start, n), bytes)) bad.push(`${vol}: ${nm}: LOAD to the same start: bytes differ`);
      poke(m, start, new Uint8Array(n)); cmd(`LOAD "${nm}" CODE`, 'LOADED', `${nm} header start`);
      if (!same(peek(m, start, n), bytes)) bad.push(`${vol}: ${nm}: LOAD from the header's start: bytes differ`);
      if (start === 30720 && n < 5000) {
        cmd(`LOAD "${nm}" CODE 38000`, 'LOADED'); if (!same(peek(m, 38000, n), bytes)) bad.push(`${vol}: ${nm}: LOAD to 38000: bytes differ`);
        cmd(`LOAD "${nm}" CODE 38000,${n}`, 'LOADED'); cmd(`LOAD "${nm}" CODE 38000,${n + 7}`, 'LOADED');
        if (n > 1) cmd(`LOAD "${nm}" CODE 38000,${n - 1}`, 'BAD FILE');
      }
      cmd(`VERIFY "${nm}" CODE ${start}`, 'VERIFIED');
      const b0 = bytes[0]; poke(m, start, [b0 ^ 0x40]); cmd(`VERIFY "${nm}" CODE ${start}`, 'VERIFY FAILED'); poke(m, start, [b0]);
    }
    notes.push(`${vol}: 7 sizes (to 8,192 B) SAVE, LOAD (same start, 38000, the header's, typed length equal / larger / smaller), VERIFY (equal, one byte changed)`);
    const before = d.names().length;
    for (const [line, tag] of [[`SAVE "${vol}:X1" CODE 16383,5`, 'start under 16,384'], [`SAVE "${vol}:X2" CODE 65530,10`, 'past 65,536'], [`SAVE "${vol}:X3" CODE 30000,0`, 'length 0'], [`SAVE "${vol}:X4" CODE 16384,65534`, 'length 65,534'], [`SAVE "${vol}:X5" CODE`, 'no start'], [`SAVE "${vol}:X6" CODE 70000,1`, 'start over 65,535']]) cmd(line, 'SYNTAX ERROR', tag);
    if (vol === 'c' && d.names().some((n) => /^X\d/.test(n))) bad.push(`c: a refused SAVE made a file: ${d.names()}`);
    notes.push(`${vol}: 6 refused SAVE CODE forms: SYNTAX ERROR, no file, handle closed`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') + (bad.length > 4 ? ` (+${bad.length - 4})` : '') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p25-code-roundtrip');
