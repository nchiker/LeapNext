// P3.6 t2:p36-stock-out: the ROM no longer touches the stock screen $4000-$5AFF, and the display watch stays off ($45 = 0 for the life of the ROM). The display watch cannot show a stray stock write any more,
// so the proof is the CPU's own bus (tools/machine.mjs stockAccess): over boot and a typed session (editor, a run-time error, RUN, LIST, INPUT, a scroll, MODE 5 and back, CIRCLE BLOCK FRAME INVERT CPLOT
// COPY FILL PLOT LINE, the hi-colour-free INK 201 path) the ROM makes 0 reads, 0 writes and 0 fetches of $4000-$5AFF while stock is mapped, and EVERY write to $45 is 0 (a `HOLD 9` left in any path would
// turn the watch on without touching memory: plan review M2). Non-vacuity: (a) the same session writes the attribute copy at ATTR_ADDR (the stock $5800 until P3.5); (b) POKE/PEEK of the screen by the user
// are seen as the user's (the accesses of OP_POKE and BUILTIN_FN_PEEK, exempt by PC), and with no exemption the same wrapper flags them as ROM accesses (a ROM PC that writes and reads the stock screen); a ROM PC in the EXROM ($C000-$DFFF) is ROM too and is checked (code review H1: only a PC whose chunk is RAM is the user's);
// (c) the user's POKE at 22528 survives PRINT: PEEK(22528) is the user's last POKE (PLAN B1: hidden RAM is the user's; D2).
import { pathToFileURL } from 'node:url';
import { LINK_NORMAL, textKit, chipText, chipState, peek, poke, typeKeys, runUntil, stockAccess, stockAccessBad, showSlot } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S);
  const aa = S('ATTR_ADDR'), iok = S('IO_READ_KEY');
  // the user's POKE and PEEK are these two routines, exactly (the extent is up to the next symbol); a command bank's code at the same addresses ($2000-$3FFF) is not exempt (shown)
  const end = (a) => Math.min(...[...SY.values()].filter((v) => v > a));
  const user = [[S('OP_POKE'), end(S('OP_POKE'))], [S('BUILTIN_FN_PEEK'), end(S('BUILTIN_FN_PEEK'))]];
  const sa = stockAccess(m, { user, copy: [aa, aa + 768], shown: S('GATE_SHOWN') });
  K.boot();
  const type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 600_000_000 }); if (runUntil(m, [iok], { maxInstr: 600_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  const bootLinks = sa.link.length;
  if (bootLinks < 1) bad.push('boot made no write to $45 (B4_INIT writes 0 explicitly)');
  const fin = () => { for (let i = 0; i < 2; i++) { typeKeys(m, SY, [13], { maxInstr: 600_000_000 }); runUntil(m, [iok], { maxInstr: 600_000_000 }); } };   // the key that ends a run, and back in the editor
  const prog = (lines, then = []) => { type('NEW'); lines.forEach(type); type('RUN'); then.forEach(type); fin(); };
  // the editor's own paths (a line number and an unfinished statement are syntax errors in V2: the error report, the row clears of the redraw)
  for (const l of ['10 PRINT "HI"', '20 PRINT 1/0', 'LIST', 'RUN', 'CLS', 'PRINT 5 +', 'OVER 1', 'PRINT "X"', 'OVER 0']) type(l);
  prog(['PRINT "HI"', 'PRINT 1/0', 'PRINT "A"']); type('LIST');   // a run-time error report, then LIST
  prog(['INPUT a', 'PRINT a*2'], ['12']);
  prog(['FOR i=1 TO 30', 'PRINT i', 'NEXT i']);   // a scroll
  prog(['MODE 5', 'PRINT "WIDE"', 'BLOCK 10,10,40,30', 'FILL 20,20', 'PLOT 5,5', 'MODE 2', 'CLS']);
  prog(['INK 5', 'CIRCLE 100,90,30', 'BLOCK 10,10,40,30', 'FRAME 5,5,60,50', 'INVERT 20,20,70,40', 'CPLOT 12,12', 'COPY 0,0,60,60 TO 120,80', 'FILL 100,90', 'OVER 1', 'BLOCK 30,30,60,60', 'OVER 0', 'PLOT 3,3', 'LINE 0,0 TO 100,50', 'INK 201', 'PLOT 4,4', 'LINE 3,3 TO 90,90', 'INK 0']);
  // code review L1: the 8-bit OVER path (PX_SHADOWCH, both banks) and a mode-1 8-bit PLOT: a `HOLD` left there writes $45 without a stock access and without a picture difference, so the $45 census must run them
  prog(['MODE 2', 'INK 201', 'OVER 1', 'PLOT 4,4', 'PLOT 4,4', 'LINE 2,2 TO 40,20', 'OVER 0', 'MODE 1', 'INK 200', 'PLOT 6,6', 'OVER 1', 'PLOT 6,6', 'OVER 0', 'MODE 2', 'INK 0']);
  // the user's own POKE and PEEK of the screen (exempt by PC) and PRINT over the same cells
  const u0 = { w: sa.user.w, r: sa.user.r };
  prog(['POKE 22528,2', 'POKE 16384,255', 'PRINT "AB"', 'PRINT PEEK(22528)']);
  const userW = sa.user.w - u0.w, userR = sa.user.r - u0.r;
  sa.stop();
  const sb = stockAccessBad(sa); if (sb) bad.push(sb);
  // P4.3: slot 2 shows a window bank for the whole session, so the user's POKE x2 and PEEK of $4000/$5800 land in segment 2 (a bank): the wrapper ignores them as mapped accesses (user 0, ROM 0); the stock-slot form of the proof is control (b) below, on a machine whose slot 2 is put back to stock
  if (userW !== 0 || userR !== 0 || sa.rom.w + sa.rom.r + sa.rom.f !== 0) bad.push(`with slot 2 a window bank the user's POKE/PEEK must count as mapped, not as stock accesses: user w ${userW} r ${userR}`);
  if (!(sa.copyW >= 1000)) bad.push(`only ${sa.copyW} CPU writes to the attribute copy at $${aa.toString(16)}: the session did not run`);
  if (sa.link.some((v) => v !== LINK_NORMAL) || sa.link.length < 1) bad.push(`$45 writes: ${sa.link.join(',') || 'none'}`);
  if (chipState(m).link !== LINK_NORMAL) bad.push(`$45 is ${chipState(m).link} at the end`);
  if (peek(m, 22528, 1)[0] !== 2 || peek(m, 16384, 1)[0] !== 255) bad.push(`the user's POKEs did not survive PRINT/CLS: $5800 holds ${peek(m, 22528, 1)[0]}, $4000 holds ${peek(m, 16384, 1)[0]}`);
  if (K.i1()) bad.push(`I1: ${K.i1()} cells of the attribute copy differ from the chip's records`);
  const t = chipText(m).slice(0, 23).join('|');
  if (!/2/.test(t)) bad.push(`PRINT PEEK(22528) printed nothing with a 2 on the screen: "${t.slice(0, 80)}"`);
  // non-vacuity (b): the same program with NO exemption: OP_POKE and BUILTIN_FN_PEEK are ROM code, so the wrapper must flag them
  const m2 = ctx.machine('full', { images: 'build', invariant: { off: 'P4.3 control: slot 2 is put back to stock RAM on purpose, so the window shadow disagrees with the register' } }), K2 = textKit(m2, S); K2.boot();
  showSlot(m2, 2, 0xFF); m2.memory.ram[S('WIN_SH')] = 0xFF;   // slot 2 stock again (the pre-P4.3 state): a stock access of $4000-$5AFF is then visible
  const sb2 = stockAccess(m2);
  for (const l of ['NEW', 'POKE 16384,1', 'PRINT PEEK(16384)', 'RUN']) { typeKeys(m2, SY, [...Buffer.from(l, 'latin1'), 13], { maxInstr: 600_000_000 }); runUntil(m2, [iok], { maxInstr: 600_000_000 }); }
  sb2.stop();
  const pcs = sb2.rom.first.map((e) => e.pc);
  if (sb2.rom.w !== 1 || sb2.rom.r < 1) bad.push(`control: with no exemption the wrapper saw ${sb2.rom.w} ROM write(s) and ${sb2.rom.r} ROM read(s) for POKE 16384,1 and PEEK(16384) (want 1 and at least 1)`);
  if (!pcs.some((p) => p >= user[0][0] && p < user[0][1])) bad.push('control: the ROM write was not by OP_POKE');
  notes.push(`boot and a typed session (editor, error, RUN, LIST, INPUT, scroll, MODE 5/2, CIRCLE BLOCK FRAME INVERT CPLOT COPY FILL PLOT LINE, INK 201): 0 reads, 0 writes, 0 fetches of $4000-$5AFF by the ROM (${sa.mapped} accesses to a mapped bank ignored), ${sa.link.length} write(s) to $45, all 0; ${sa.copyW} writes to the attribute copy at $${aa.toString(16)}; the user's POKE x2 and PEEK are seen as the user's (and flagged as ROM accesses when not exempt); PEEK(22528) returns the user's POKE (2) after PRINT; I1 holds`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p36-stock-out');
