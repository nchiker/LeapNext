// P9.1 t1:p91-loops: the loops of bank 6's network module (banks/ln_net.inc, FN_NAME to FN_LINK: the P9.1 part; P9.2's routines from FN_LINK on are t1:p92-loops; P9.2: FN_NAME has the 2-digit check of n:, a second loop of at most 2). THE LISTING SCAN of out/build/banks/6/bank.lst: the backward jr/djnz are exactly those named in WANT, each in its routine (a plant of
// one more must fail the scan). Every loop is bounded: FN_NAME by the 255-character count and the 2 digits of n: (a 256th is status 3) and the end of the text, FN_WAIT's .look by 65,536 looks without a frame tick and its two rearm jumps by the
// 3,700-frame deadline (or BREAK), FN_OPEN's name copy by 255 characters, FN_READ by the bytes asked for (each pass moves 1-256 bytes or ends in FN_FAIL) and BREAK, FN_ABORTALL by 4 handles. The simulator cases: a hung host gives 31
// after 3,700 frames (t2:p91-hung), BREAK ends the waits (t2:p91-break), a 255-character name passes and 256 do not (t2:p91-names); interrupts at every access are t4:p91-sel-isr.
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
  const lo = at('FN_NAME'), hi = at('FN_LINK');
  const per = scan(lst, lo, hi), WANT = { FN_NAME: 2, FN_WAIT: 4, FN_DONE: 1, FN_OPEN: 1, FN_READ: 1, FN_ABORTALL: 1, FN_ABORTU: 1 };   // FN_ABORTU: its one jr goes back to FN_ABORTALL.go: the entry of the same loop (4 passes at NEW, 3 from FN_ABORTU: B = 3), not a second loop (fix pass I1)
  if (JSON.stringify(Object.entries(per).sort()) !== JSON.stringify(Object.entries(WANT).sort())) bad.push(`backward jumps ${JSON.stringify(per)}, wanted ${JSON.stringify(WANT)}`);
  const row = (addr, bytes, src) => `  9999${addr.toString(16).toUpperCase().padStart(4, '0')} ${bytes.padEnd(12)} ${src}`;
  const more = scan(lst + '\n' + row(lo + 3, '20 FA', 'jr nz,$-4') + '\n', lo, hi);
  if (Object.values(more).reduce((a, b) => a + b, 0) !== Object.values(per).reduce((a, b) => a + b, 0) + 1) bad.push('a planted backward jump was not seen by the scan');
  // the driver and the handle module keep their own pins (t1:p24-loops, t1:p83-loops): no new backward jump came with the prologues
  notes.push(`${Object.values(per).reduce((a, b) => a + b, 0)} backward jr/djnz in ${Object.keys(per).length} routines of FN_NAME..FN_END; a plant is seen`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p91-loops');
