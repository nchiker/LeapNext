// P9.2 t1:p92-loops: the loops of bank 6's link routines (banks/ln_net.inc, FN_LINK to FN_END). THE LISTING SCAN of out/build/banks/6/bank.lst: the backward jr/djnz are exactly those named in WANT, each in its routine (a plant of one
// more must fail the scan). Every loop is bounded: FN_LAVAIL's pass (a RECEIVE, then FN_AVAIL's wait, which ends in data, an end mark, an error or BREAK: FN_WAIT with no deadline polls VM_HALTED on every look; and a pass is only
// repeated after a RECEIVE that left the part idle without data or end, which no state of the part does) and FN_WRITE's byte loop (3 backward jumps: one byte a pass, at most the count of 65,535; a CR wait ends in W1 (31) or BREAK). The
// simulator cases: a hung link gives 31 in the 3,700 frames of FPRINT's send (t2:p92-busy's sender, bounded by the 31 and BREAK of t2:p92-break), BREAK ends every wait (t2:p92-break); interrupts at every access are t4:p92-sel-isr.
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
  const lo = at('FN_LINK'), hi = at('FN_END');
  const per = scan(lst, lo, hi), WANT = { FN_LAVAIL: 1, FN_WRITE: 3 };
  if (JSON.stringify(Object.entries(per).sort()) !== JSON.stringify(Object.entries(WANT).sort())) bad.push(`backward jumps ${JSON.stringify(per)}, wanted ${JSON.stringify(WANT)}`);
  const row = (addr, bytes, src) => `  9999${addr.toString(16).toUpperCase().padStart(4, '0')} ${bytes.padEnd(12)} ${src}`;
  const more = scan(lst + '\n' + row(lo + 3, '20 FA', 'jr nz,$-4') + '\n', lo, hi);
  if (Object.values(more).reduce((a, b) => a + b, 0) !== Object.values(per).reduce((a, b) => a + b, 0) + 1) bad.push('a planted backward jump was not seen by the scan');
  notes.push(`${Object.values(per).reduce((a, b) => a + b, 0)} backward jr/djnz in ${Object.keys(per).length} routines of FN_LINK..FN_END; a plant is seen`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p92-loops');
