// P3.4 t1:p34-entries: the pixel entries of bank 4 and the slot-0 stubs that keep the P3.5 contracts (plan review M2, L1). (1) The entry table: `JP` at $202B, $202E, $2031, $2034, $2037, $203A goes to B4_PLOT, B4_PLOTS,
// B4_LINE, B4_LINES, B4_POINT, B4_ATTR, and the six addresses equal the B4_E_* constants of src/include/ln_text.inc; B4_INIT still starts at $2040. (2) Through the stubs and the gate (K.call): GFX_WRITE_PIXEL
// (B x, C y, A attribute, D over: 8-bit), GFX_PLOT_CLIPPED (HL x, DE y signed 16-bit, B over: CIRCLE's contract: a point outside 0-255 x 0-191 draws nothing, with no chip point and no shadow write), GFX_READ_PIXEL (B x,
// C y -> A 0 or 1), GFX_LINE (the byte cells, both ends drawn); any nonzero B is OVER. (3) R8 over all of it (a status poll before every register write after a command), the bank comes back (GATE_SHOWN is what it
// was), $45 = 1 on exit, the engine is idle after a poll, TXT_GFX is not touched (the stock bitmap has no writer), the stock memory holds nothing, and the point count is exactly the number of pixels drawn.
import { pathToFileURL } from 'node:url';
import { textKit, chipPicture, chipState, peek, poke, portTrace, pollCheck } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });
const setPx = (img, x, y) => (img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | (x >> 3)] >> (7 - (x & 7))) & 1;

export default async function run(ctx) {
  const bad = [], notes = [], S = (n) => ctx.sym('build-home', n), B4 = ctx.syms('file:out/build/banks/4/bank.sym');
  const bank = ctx.file('out/build/banks/4/bank.bin'), inc = Buffer.from(ctx.file('src/include/ln_text.inc')).toString('utf8');
  // (1) the table
  const want = [['B4_E_PLOT', 0x202B, 'B4_PLOT'], ['B4_E_PLOTS', 0x202E, 'B4_PLOTS'], ['B4_E_LINE', 0x2031, 'B4_LINE'], ['B4_E_LINES', 0x2034, 'B4_LINES'], ['B4_E_POINT', 0x2037, 'B4_POINT'], ['B4_E_ATTR', 0x203A, 'B4_ATTR']];
  for (const [name, at, label] of want) {
    const m = new RegExp(`^${name}\\s+EQU\\s+\\$([0-9A-Fa-f]+)`, 'm').exec(inc);
    if (!m || parseInt(m[1], 16) !== at) bad.push(`${name} in ln_text.inc is ${m?.[1]}, want ${at.toString(16)}`);
    const o = at - 0x2000, tgt = bank[o + 1] | (bank[o + 2] << 8);
    if (bank[o] !== 0xC3 || tgt !== B4.get(label)) bad.push(`$${at.toString(16)}: ${bank[o].toString(16)} ${tgt.toString(16)}, want JP ${label} ($${B4.get(label)?.toString(16)})`);
  }
  if (B4.get('B4_INIT') !== 0x2040) bad.push(`B4_INIT is at $${B4.get('B4_INIT')?.toString(16)}, want $2040`);
  // (2) the stubs through the gate
  const m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const shown = () => peek(m, S('GATE_SHOWN'), 1)[0], gfx0 = peek(m, S('TXT_GFX'), 1)[0] ?? peek(m, 0xF510, 1)[0];
  const pts = () => chipState(m).seen.points, X0 = S('GFX_LINE_X0'), AT = S('GFX_LINE_ATTR'), OV = S('GFX_LINE_OVER');
  const gfx = () => peek(m, 0xF510, 1)[0];   // TXT_GFX
  K.call('GFX_CLS');
  const g0 = gfx(), tr = portTrace(m), s0 = shown(), p0 = pts();
  const px = (x, y) => setPx(chipPicture(m), x, y);
  const R = [];
  const after = (what) => { if (chipState(m).link !== 1) bad.push(`${what}: $45 is ${chipState(m).link}`); if (shown() !== s0) bad.push(`${what}: the bank shown is ${shown()}, was ${s0}`); };
  // GFX_WRITE_PIXEL: (3,4) set, (255,191) set, attribute $0F (ink 7 paper 1, bright): the cell takes it
  K.call('GFX_WRITE_PIXEL', { b: 3, c: 4, a: 0x0F, d: 0 }); after('WRITE_PIXEL');
  K.call('GFX_WRITE_PIXEL', { b: 255, c: 191, a: 0x07, d: 0 });
  if (!px(3, 4) || !px(255, 191)) bad.push('GFX_WRITE_PIXEL drew nothing at (3,4) or (255,191)');
  if (pts() - p0 !== 2) bad.push(`WRITE_PIXEL x2 made ${pts() - p0} chip points, want 2`);
  // OVER with any nonzero D: twice restores
  K.call('GFX_WRITE_PIXEL', { b: 10, c: 10, a: 0x38 ^ 0x07, d: 5 }); K.call('GFX_WRITE_PIXEL', { b: 10, c: 10, a: 0x38 ^ 0x07, d: 5 });
  if (px(10, 10)) bad.push('GFX_WRITE_PIXEL with D = 5 (OVER) twice leaves the pixel set');
  // GFX_PLOT_CLIPPED: outside draws nothing and makes no chip point
  const p1 = pts(), sh1 = peek(m, 0x5800, 768);
  for (const [h, l, d, e, why] of [[1, 0, 0, 5, 'x = 256'], [0xFF, 0xFF, 0, 5, 'x = -1'], [0, 5, 0, 192, 'y = 192'], [0, 5, 0xFF, 0xFF, 'y = -1'], [0x80, 0, 0, 5, 'x = -32768'], [0, 5, 1, 0, 'y = 256']])
    K.call('GFX_PLOT_CLIPPED', { h, l, d, e, a: 0x16, b: 0 });
  if (pts() !== p1) bad.push(`GFX_PLOT_CLIPPED outside the screen made ${pts() - p1} chip points`);
  if (peek(m, 0x5800, 768).some((v, i) => v !== sh1[i])) bad.push('GFX_PLOT_CLIPPED outside the screen changed the shadow');
  K.call('GFX_PLOT_CLIPPED', { h: 0, l: 255, d: 0, e: 191, a: 0x16, b: 0 }); K.call('GFX_PLOT_CLIPPED', { h: 0, l: 0, d: 0, e: 0, a: 0x16, b: 0 }); after('PLOT_CLIPPED');
  if (pts() - p1 !== 2 || !px(255, 191) || !px(0, 0)) bad.push('GFX_PLOT_CLIPPED at the corners did not draw both');
  // GFX_READ_PIXEL
  const r1 = K.call('GFX_READ_PIXEL', { b: 3, c: 4 }), r2 = K.call('GFX_READ_PIXEL', { b: 4, c: 4 }), r3 = K.call('GFX_READ_PIXEL', { b: 255, c: 191 });
  if (r1.a !== 1 || r2.a !== 0 || r3.a !== 1) bad.push(`GFX_READ_PIXEL gave ${r1.a}, ${r2.a}, ${r3.a}, want 1, 0, 1`);
  after('READ_PIXEL');
  // GFX_LINE through the byte cells: both ends drawn (a 11-pixel line), OVER 0
  K.call('GFX_CLS'); const p2 = pts();
  poke(m, X0, [20, 30, 30, 35]); poke(m, AT, [0x16]); poke(m, OV, [0]);
  K.call('GFX_LINE'); after('LINE');
  let n = 0; for (let y = 0; y < 192; y++) for (let x = 0; x < 256; x++) n += px(x, y);
  if (n !== 11 || !px(20, 30) || !px(30, 35)) bad.push(`GFX_LINE (20,30)-(30,35) drew ${n} pixels (want 11 with both ends)`);
  if (pts() - p2 !== 11) bad.push(`the line made ${pts() - p2} chip points, want 11`);
  // review L7 (mutant m31): a statement LINE leaves a nonzero high byte in PX_X0..PX_Y1 (a negative end gives $FF); the package GFX_LINE must zero-extend its byte cells over them
  K.call('GFX_CLS');
  for (const n of ['PX_X0', 'PX_Y0', 'PX_X1', 'PX_Y1']) poke(m, S(n) + 1, [0xFF]);
  poke(m, X0, [20, 30, 30, 35]); poke(m, AT, [0x16]); poke(m, OV, [0]);
  K.call('GFX_LINE'); after('LINE after stale high bytes');
  { let n2 = 0; for (let y = 0; y < 192; y++) for (let x = 0; x < 256; x++) n2 += px(x, y);
    if (n2 !== 11 || !px(20, 30) || !px(30, 35)) bad.push(`GFX_LINE after stale high bytes in PX_X0..PX_Y1 drew ${n2} pixels (want 11, both ends): B4_LINE does not zero-extend`); }
  // the box filter sees the last column and the last row: only the line's last cell differs, and the line recolours it (plan review L4, mutant boxlast)
  for (const [px, py, x1, y1, cell] of [[20, 0, 20, 0, 2], [0, 20, 0, 20, 64]]) {
    K.call('GFX_CLS'); K.call('GFX_WRITE_PIXEL', { b: px, c: py, a: 0x3A, d: 0 });
    poke(m, X0, [0, 0, x1, y1]); poke(m, AT, [0x38]); K.call('GFX_LINE'); after('box line');
    const sh = peek(m, 0x5800 + cell, 1)[0];
    if (sh !== 0x38) bad.push(`a line to (${x1},${y1}) left its last cell at $${sh.toString(16)}, want $38 (the box filter skipped the last column or row)`);
  }
  // the chip's own rule (TXT_X set, mode 2, INK 201): the shadow takes the ink bits under the hold (PX_SHADOWRC), which must end at 1; the colour is 201 and the line is still both ends
  poke(m, S('TXT_INK8'), [201]); poke(m, S('TXT_X'), [1]); K.call('GFX_CLS'); const p3 = pts();
  K.call('GFX_WRITE_PIXEL', { b: 40, c: 40, a: 0x07, d: 0 }); after('wide WRITE_PIXEL');
  poke(m, X0, [20, 30, 30, 35]); K.call('GFX_LINE'); after('wide LINE');
  if (pts() - p3 !== 12) bad.push(`the wide plot and line made ${pts() - p3} chip points, want 12`);
  poke(m, S('TXT_X'), [0]);
  tr.stop();
  const pc = pollCheck(tr.ev);
  for (const b of pc.bad.slice(0, 2)) bad.push(`R8: ${b}`);
  if (pc.commands < 20) bad.push(`the traffic is too thin: ${pc.commands} commands`);
  if (gfx() !== g0 || g0 !== 0) bad.push(`TXT_GFX is ${gfx()} (was ${g0}): the pixel family must not touch it`);
  if (peek(m, 0x4000, 0x1800).some((b) => b)) bad.push('stock $4000-$57FF is not zero: something wrote the stock bitmap');
  notes.push(`the 6 entries and constants agree; WRITE_PIXEL, PLOT_CLIPPED (outside draws nothing, no shadow write), READ_PIXEL and GFX_LINE through the gate: bank and $45 restored, R8 over ${pc.commands} commands, TXT_GFX untouched, stock bitmap zero`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p34-entries');
