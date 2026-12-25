// P3.3 t2:p33-colour: INK and PAPER 0-255 in every mode (BASIC statements on the full machine). The cell record and the pixels carry the 8-bit colour (the 16-colour modes keep the low 4 bits, BRIGHT lifts 0-7
// to 8-15 before the cut), INK 300 keeps the low 8 bits (44) with no error (plan review O2), INVERSE swaps the 8-bit pair, only the printed cell takes the colours (all 768 records read in modes 1-2, also after INK 9 and INVERSE with
// INK 200), and the print path follows the colours: the narrow GFX_PRINT_STRING_ATTR for ink and paper 0-7 in modes 1-2, the wide stub for 8 and up and in modes 3-6 (fetch probe on VM_PRINT_WIDE).
import { pathToFileURL } from 'node:url';
import { textKit, chipWide, chipPicture, peek, typeKeys, runUntil, watchFetches, homeShown } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 300_000_000 }); if (runUntil(m, [iok], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  const fin = () => { for (let i = 0; i < 2; i++) { typeKeys(m, SY, [13], { maxInstr: 300_000_000 }); runUntil(m, [iok], { maxInstr: 300_000_000 }); } };
  const cell = (n) => peek(m, S(n), 1)[0], vec = () => { const v = peek(m, S('TXT_PVEC'), 3); return [v[0], v[1] | (v[2] << 8)]; };
  let wideFetches = 0; watchFetches(m, [S('VM_PRINT_WIDE')], () => { if (homeShown(m)) wideFetches++; });   // P4.4-2: VM_PRINT_WIDE is in HOME chunk 1; the editor in bank 4 has code at the same addresses
  const hexs = (a) => a.map((b) => b.toString(16).padStart(2, '0')).join('');
  const rom = ctx.file('out/build/leapnext-0.rom'), ft = S('FONT_TABLE'), glyph = (ch) => { const c = ch.charCodeAt(0); return [...rom.subarray(ft + 8 * (c - 54), ft + 8 * (c - 54) + 8)]; };
  const prog = (line, check) => { wideFetches = 0; type(`:${line}: INPUT a$`); const r = check(chipWide(m)); fin(); return r; };
  // the records: cell 0,0 holds the printed attribute (8-bit colours read back as their low 3 bits), every other cell the default $38
  const only = (at0, what) => { const off = K.attrsOff((i) => (i ? 0x38 : at0)); if (off) bad.push(`${what}: records ${off}`); };
  // mode 2: the path follows the colours
  prog('PRINT "a"', () => { if (wideFetches !== 0 || cell('TXT_X') !== 0 || vec()[1] !== S('GFX_PRINT_STRING_ATTR')) bad.push(`mode 2, INK 0 PAPER 7: path wide ${wideFetches}, TXT_X ${cell('TXT_X')}`); });
  prog('INK 9: PAPER 3: PRINT "i"', (w) => {
    const c = w.cell(0, 0); if (hexs(c.bytes) !== hexs(glyph('i')) || c.ink !== 9 || c.paper !== 3) bad.push(`mode 2 INK 9 PAPER 3: record ${c.ink}/${c.paper} bytes ${hexs(c.bytes)}`);
    if (wideFetches < 1 || cell('TXT_X') === 0 || vec()[1] !== S('VM_PRINT_WIDE')) bad.push(`mode 2, INK 9: the wide path was not taken (fetches ${wideFetches}, TXT_X ${cell('TXT_X')})`);
    only(0x19, 'after INK 9: PAPER 3: PRINT in mode 2');
    if (c.inkPx.join() !== '9' || c.paperPx !== 3) bad.push(`mode 2 INK 9 PAPER 3: pixel colours ${c.inkPx}/${c.paperPx}`);
  });
  prog('INK 300: PRINT "j"', (w) => { const c = w.cell(0, 0); if (c.ink !== 44 || cell('TXT_INK8') !== 44 || peek(m, S('CURRENT_INK'), 1)[0] !== 4) bad.push(`INK 300: record ink ${c.ink}, TXT_INK8 ${cell('TXT_INK8')}, CURRENT_INK ${peek(m, S('CURRENT_INK'), 1)[0]}, want 44, 44, 4 (the low 8 bits, no error)`); only(0x3C, 'INK 300'); });
  prog('INVERSE 1: INK 200: PAPER 5: PRINT "n"', (w) => { const c = w.cell(0, 0); if (c.ink !== 5 || c.paper !== 200) bad.push(`INVERSE 1, INK 200, PAPER 5: record ink ${c.ink} paper ${c.paper}, want 5 and 200 (swapped)`); only(0x05, 'INVERSE with INK 200'); });
  prog('INK 9: INK 2: PRINT "k"', (w) => { const c = w.cell(0, 0); if (c.ink !== 2 || wideFetches !== 0 || cell('TXT_X') !== 0 || vec()[1] !== S('GFX_PRINT_STRING_ATTR')) bad.push(`INK 9 then INK 2: the narrow path was not restored (ink ${c.ink}, wide fetches ${wideFetches}, TXT_X ${cell('TXT_X')})`); });
  notes.push('mode 2: INK 9/PAPER 3 (record, pixels, the other records untouched, the wide stub is fetched), INK 300 -> 44 (CURRENT_INK 4), INVERSE with INK 200 swaps the pair, INK 9 then INK 2 returns to the narrow path');
  // the other modes
  for (const md of [1, 3, 4, 5, 6]) {
    const mask = md % 2 ? 15 : 255;
    prog(`MODE ${md}: INK 200: PAPER 150: PRINT "c"`, (w) => { const c = w.cell(0, 0); if (hexs(c.bytes) !== hexs(glyph('c')) || c.ink !== (200 & mask) || c.paper !== (150 & mask) || c.inkPx.join() !== String(200 & mask) || c.paperPx !== (150 & mask)) bad.push(`MODE ${md} INK 200 PAPER 150: record ${c.ink}/${c.paper}, pixels ${c.inkPx}/${c.paperPx}, want ${200 & mask}/${150 & mask}`); });
    prog(`MODE ${md}: BRIGHT 1: INK 3: PAPER 5: PRINT "b"`, (w) => { const c = w.cell(0, 0); if (c.inkPx.join() !== '11' || c.paperPx !== 13) bad.push(`MODE ${md} BRIGHT: pixels ink ${c.inkPx} paper ${c.paperPx}, want 11 and 13`); });
    if (md >= 3) prog(`MODE ${md}: PRINT "w"`, () => { if (wideFetches < 1) bad.push(`MODE ${md}, INK 0 PAPER 7: the wide path was not taken`); });
    if (md === 1) prog(`MODE ${md}: PRINT "w"`, () => { if (wideFetches !== 0) bad.push('MODE 1, INK 0 PAPER 7: the wide path was taken (the narrow path serves mode 1)'); only(0x38, 'MODE 1'); });
  }
  notes.push('MODEs 1,3,4,5,6: INK 200/PAPER 150 keep 8 bits (4 in the 16-colour modes), BRIGHT lifts 3 and 5 to 11 and 13, modes 3-6 always take the wide path, mode 1 with ink and paper 0-7 the narrow one');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p33-colour');
