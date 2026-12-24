// P3.1 t1:p31-census (P3.6: rewritten, the display watch is off): a session that types, lists, runs, errors and clears makes NO CPU access (read, write or fetch) to the stock screen $4000-$5AFF by the ROM while stock is mapped, and every write to the link register $45 is 0; the attribute copy (ATTR_ADDR) is written (the non-vacuity proof: it is live there, 200+ writes) (P13.D 2b: no longer compared with the chip's records). P3.4: PLOT and LINE are in the session.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks, typeKeys, runUntil, stockAccess, stockAccessBad } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); return { S, m, K }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { S, m, K } = SETUP(ctx);
  const iok = S('IO_READ_KEY'), SY = ctx.syms('build-exrom', 'build-home');
  const type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  const aa = S('ATTR_ADDR'), sa = stockAccess(m, { copy: [aa, aa + 768] });
  type('10 PRINT "HI"'); type('20 PRINT 1/0'); type('LIST'); type('RUN'); type('CLS'); type('PRINT 5 +'); type('OVER 1'); type('PRINT "X"'); type('OVER 0');
  // P3.4: the PLOT family draws through the chip and writes no stock memory at all, so it is part of the session
  for (const l of ['NEW', 'CLS', 'PLOT 3,3', 'PLOT 100,100', 'LINE 0,0 TO 100,50', 'PRINT "HI"', 'INK 3', 'PLOT 4,4', 'LINE 3,3 TO 90,90', 'INK 0']) type(l);
  type('RUN');
  sa.stop();
  const badStock = stockAccessBad(sa);
  if (badStock) bad.push(badStock);
  // non-vacuity: the driver wrote its attribute copy at ATTR_ADDR (it was the stock $5800-$5AFF until P3.5), and none of those writes reached the stock screen
  if (!(sa.copyW >= 200)) bad.push(`only ${sa.copyW} CPU writes to the attribute copy at $${aa.toString(16)}: the session did not run`);
  // P13.D 2b (owner Q4, review change 3): the I1 check (copy = records) is gone: PLOT and LINE no longer write the copy, and nothing reads it for a colour.
  notes.push(`editor, LIST, RUN, a run-time error, CLS, a syntax error, OVER 1, PLOT and LINE (narrow and 8-bit colour): 0 reads, 0 writes, 0 fetches of $4000-$5AFF by the ROM while stock is mapped (${sa.mapped} accesses to a mapped bank ignored), ${sa.link.length} write(s) to $45, all 0; the driver made ${sa.copyW} writes to its attribute copy at ATTR_ADDR`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-census');
