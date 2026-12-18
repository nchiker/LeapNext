// P8.3 t1:p83-loops: the loops of bank 6's handle module (banks/ln_hand.inc, FWH_CHECK to FWH_END). THE LISTING SCAN of out/build/banks/6/bank.lst: the backward jr/djnz are exactly those named in WANT, each in its routine
// (a plant of one more must fail the scan). Every loop is bounded: FLINE$ by the 255-character cut and the end of the file (FWH_GETB gives E = 1 at the end), FEOF by FS_NOPROG = 3 looks, the close of all handles by 3 handles;
// each exits on any FS_READ / FS_AVAIL failure, the read itself being the P2.4 loop (t1:p24-loops).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';

export function scan(text, lo, hi) {
  let parent = ''; const per = {};
  for (const raw of text.split('\n')) {
    if (raw.length < 24 || !/^[0-9A-F]{4}$/.test(raw.slice(6, 10))) continue;
    const addr = parseInt(raw.slice(6, 10), 16);
    const bytes = raw.slice(11, 23).trim().split(/\s+/).filter((x) => /^[0-9A-F]{2}$/.test(x)).map((x) => parseInt(x, 16)), src = raw.slice(24);
    const lab = /^([A-Za-z_.][\w.]*):?(\s|$)/.exec(src);
    if (lab && !/\b(EQU|MACRO|ENDM|DEFINE)\b/.test(src) && !lab[1].startsWith('.')) parent = lab[1];
    if (addr < lo || addr >= hi || bytes.length !== 2) continue;
    if ([0x18, 0x20, 0x28, 0x30, 0x38, 0x10].includes(bytes[0]) && bytes[1] >= 0x80) per[parent] = (per[parent] ?? 0) + 1;
  }
  return per;
}
export default async function run(ctx) {
  const bad = [], notes = [];
  const lst = Buffer.from(ctx.file('out/build/banks/6/bank.lst')).toString('latin1'), sym = Buffer.from(ctx.file('out/build/banks/6/bank.sym')).toString('latin1');
  const at = (n) => parseInt(new RegExp(`^${n}: EQU 0x([0-9A-Fa-f]+)`, 'm').exec(sym)?.[1] ?? 'x', 16);
  const lo = at('FWH_CHECK'), hi = at('FWH_END');
  const per = scan(lst, lo, hi), WANT = { FW_FLINE: 1, FW_FEOF: 1, FW_CLOSE3: 1 };
  if (JSON.stringify(Object.entries(per).sort()) !== JSON.stringify(Object.entries(WANT).sort())) bad.push(`backward jumps ${JSON.stringify(per)}, wanted ${JSON.stringify(WANT)}`);
  const row = (addr, bytes, src) => `  9999${addr.toString(16).toUpperCase().padStart(4, '0')} ${bytes.padEnd(12)} ${src}`;   // a listing line: 6 columns of line number, the address, the bytes, the source
  const more = scan(lst + '\n' + row(lo + 3, '20 FA', 'jr nz,$-4') + '\n', lo, hi);
  if (Object.values(more).reduce((a, b) => a + b, 0) !== Object.values(per).reduce((a, b) => a + b, 0) + 1) bad.push('a planted backward jump was not seen by the scan');
  notes.push(`${Object.values(per).reduce((a, b) => a + b, 0)} backward jr/djnz in ${Object.keys(per).length} routines of FWH_CHECK..FWH_END; a plant is seen`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p83-loops');
