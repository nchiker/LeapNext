// P12.3 t2:p123-r6 (docs/parts/P12.3.md, acceptance tests): after a trap: AY 2 keeps its sound (P12.9, named change), DMA stopped, $08 as the user's, no bank taken or left by the trapped statement, no statement-owned handle, the user's handle still usable, the pool mapped as before, the screen engine the ROM's. Control: no HW call at the trap.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, poke, chipReg } from '../lib/p123.mjs';
import { SILENT2 } from '../lib/p101.mjs';
import { chipWide, chipPort, chipState, slotState, watchOuts, partHandle, LINK_NORMAL } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [];
  const LINES = ['DIM a(3) : a(1) = 7 : a$ = "keep"', 'h = OPEN("U.TXT", "w")', 'SPEED 2', 'WHEN ERROR c', 'SOUND 2,7,0 : SOUND 2,8,15 : SOUND 2,9,16 : SOUND 2,10,12', 'INPUT k$', 'CLS : LINE 0,0 TO 50,40', 'LOAD "CUT" PICTURE', 'PRINT "no"', 'ELSE',
    'INPUT k$', 'a$ = a$ + "!" : a(2) = a(1) + 1', 'FPRINT h, a$ : CLOSE h', 'PLOT 100,100', 'PRINT c; " "; a(2); " "; a$', 'INPUT k$', 'END WHEN'];
  const sil = (m) => [7, 8, 9, 10].map((r) => chipReg(m, 0x80 + r)).join();
  // one run: the state at the INPUT in the body and at the INPUT in the handler
  const trip = (patch) => {
    const d = diskHost(), s = kit(ctx, { disk: d, patch });
    s.m.setSpeed(8);
    s.exec(['CIRCLE 60,60,40', 'SAVE "CUT" PICTURE']);
    const good = d.get('CUT.TAP');
    if (!good) return { s, fail: `no picture file (ce ${s.ce()} ve ${s.ve()})` };
    d.put('CUT.TAP', good.subarray(0, good.length >> 1));
    s.prog(LINES); s.go();
    const body = { sil: sil(s.m), free: s.byte('MGR_FREE_CNT') };
    // what CBEEP leaves half way: the speed saved in CB_SAVED, $08 at the ceiling
    poke(s.m, s.S('CB_SAVED'), [1]); chipPort(s.m, 0x08, 3);
    const dma = []; let sel = 0;
    watchOuts(s.m, (port, value) => { if ((port & 255) === 0x27) sel = value; else if ((port & 255) === 0x2F && sel === 0xF1) dma.push(value); });
    s.key(13);
    const at = { slots: slotState(s.m).slots.slice(2, 4).join(), pool: [s.byte('WIN_POOL_LO'), s.byte('WIN_POOL_HI')].join(), sil: sil(s.m), dma: dma.join(), speed: chipReg(s.m, 8), cb: s.byte('CB_SAVED'), free: s.byte('MGR_FREE_CNT'), mgr: s.k.rebuild(), own: s.byte('FS_OWN'), user: s.byte('FS_USER'), link: chipState(s.m).link, ve: s.ve() };
    return { s, d, body, at };
  };
  const real = trip(null);
  if (real.fail) return { pass: false, detail: real.fail };
  const { s, d, body, at } = real;
  if (body.sil === SILENT2) bad.push('before the error AY 2 is not loud: the case tests nothing');
  if (at.sil !== body.sil) bad.push(`AY 2 R7-R10 in the handler: ${at.sil}, wanted the body's ${body.sil}`);
  if (at.dma !== '0') bad.push(`DMA control writes at the trap: "${at.dma}", wanted one write of 0`);
  if (at.speed !== 1 || at.cb !== 255) bad.push(`$08 = ${at.speed} (wanted 1, SPEED 2), CB_SAVED ${at.cb}`);
  if (at.free !== body.free) bad.push(`${at.free} banks free in the handler, ${body.free} in the body`);
  if (at.mgr.length) bad.push(`the manager in the handler: ${at.mgr[0]}`);
  if (at.own !== 0) bad.push(`a statement-owned handle is left: FS_OWN ${at.own}`);
  if (at.user === 0) bad.push("the user's handle is gone");
  if (at.slots !== at.pool) bad.push(`slots 2 and 3 in the handler show banks ${at.slots}, the pool is ${at.pool}`);
  if (at.link !== LINK_NORMAL) bad.push(`the chip's link $45 = ${at.link}`);
  if (at.ve !== 0) bad.push(`VM_ERROR_CODE ${at.ve} in the handler`);
  s.key(13);
  const rows = s.rows();
  if (!rows.includes('26 8 keep!')) bad.push(`the handler's line: ${JSON.stringify(rows.slice(-3))}, wanted "26 8 keep!"`);
  const px = chipWide(s.m).pixel(100, 100), paper = chipWide(s.m).pixel(200, 10);
  if (px === paper) bad.push(`PLOT 100,100 after the trap drew nothing (${px})`);
  const text = Buffer.from(d.get('U.TXT') || []).toString('latin1');
  if (text !== 'keep!\r') bad.push(`the user's file: "${text}"`);
  s.key(13);
  if (s.ve() !== 0 || s.byte('FS_USER') !== 0) bad.push(`after the run: error ${s.ve()}, FS_USER ${s.byte('FS_USER')}`);
  // The trap uses function 8 (the keep exit: DMA STOP and $08 only): B5_HW_P103's cp 8 / jp z,B5_HW_SOFT becomes cp 8 / ret z
  const noSoft = (banks) => {
    let at = -1;
    for (let i = 5 * 8192; i < 6 * 8192 && at < 0; i++) if (banks[i] === 0xFE && banks[i + 1] === 0x08 && banks[i + 2] === 0xCA && banks[i + 5] === 0xFE && banks[i + 6] === 0x09) at = i;
    if (at < 0) throw new Error('noSoft: cp 8 / jp z not found in bank 5');
    banks[at + 2] = 0xC8; banks[at + 3] = banks[at + 4] = 0;
  };
  const ctl = trip(noSoft);
  if (ctl.at.dma !== '' || ctl.at.speed === 1) bad.push(`control: with the HW call answered by a return DMA writes "${ctl.at.dma}", $08 = ${ctl.at.speed}: the test cannot see the call`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.join(' | ') : 'after a trapped storage error: AY 2 keeps its sound, DMA stop written, $08 back, no bank taken or left, no statement handle, the user file written and closed, the pool mapped, PLOT draws; control (no HW call) leaves DMA and the speed' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p123-r6');
