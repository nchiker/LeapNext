// P10.1 (docs/parts/P10.1.md 5, 7): the shared kit of the p101 units: the p71 kit (a full machine, typed programs) plus the two sound chips: the registers each holds, the logs of every register write
// (chip 1 through the simulator's debugger hook, chip 2 through its part's write), and the hardware registers $08 (the speed) and $F1 (the DMA status).
import { kit as kit71 } from './p71.mjs';
import { chipReg, chipPort, runFrames, poke, peek, screenRows, pressKeys } from '../../tools/machine.mjs';

export const SILENT2 = '255,0,0,0';   // AY 2 after a VM exit: R7, R8, R9, R10
export function kit(ctx, opts) {
  const k = kit71(ctx, opts), m = k.m, log1 = [], log2 = [];
  if (!m.added.sound2) throw new Error('p101 kit: the machine has no second AY');
  m.sound.onRegisterWrite = (r, v) => log1.push([r, v]);
  const w = m.added.sound2.write.bind(m.added.sound2);
  m.added.sound2.write = (r, v, tick) => { log2.push([r - 0x80, v]); return w(r, v, tick); };
  return Object.assign(k, {
    log1, log2,
    clear: () => { log1.length = 0; log2.length = 0; },
    ay1: () => Array.from(m.sound.regs),
    ay2: () => Array.from({ length: 16 }, (_, r) => chipReg(m, 0x80 + r)),
    sil: () => { const a = k.ay2(); return [a[7], a[8], a[9], a[10]].join(); },   // SILENT2 when quiet
    hw: (r) => chipReg(m, r),
    setHw: (r, v) => chipPort(m, r, v),
    err: () => k.cell('VM_ERROR_CODE')[0],
    brk: () => poke(m, k.S('VM_HALTED'), [1]),
    // BREAK as the keys do it (CAPS SHIFT + SPACE held for a few frames): the run ends with error 66 and the wait for a key comes
    breakKey: () => { pressKeys(m, [[0, 0], [7, 0]], true); runFrames(m, 5); k.wait(); pressKeys(m, [[0, 0], [7, 0]], false); },
    frames: (n) => runFrames(m, n),
    text: () => screenRows(m).map((r) => r.trimEnd()),     // the editor's text or a run's screen
    // the message or the run's screen goes (a space), then PAGE DOWN walks the cursor from the failing line to the append line (as the p91 kit's clear)
    dismiss: () => {
      k.key([32]); k.wait();
      const idx = k.S('CUR_EDIT_INDEX'), cnt = k.S('SRC_LINES'), pgdn = k.S('KEY_PAGE_DOWN');
      for (let i = 0; i < 400 && peek(m, idx, 2).join() !== peek(m, cnt, 2).join(); i++) { k.key([pgdn]); k.wait(); }
    },
  });
}

// The mutant for the negative control: B5_HW answers function 0 (the VM exit) with a return: or a / jr z,B5_HW_EXIT becomes or a / ret z / nop. (Functions 1-4 are untouched.)
export const noExit = (banks) => {
  const pat = [0xB7, 0x28, null, 0xFE, 0x02, 0x28, null, 0xD2];   // or a / jr z / cp 2 / jr z / jp nc (P10.2: SPEED and CBEEP are functions 3 and 4)
  let at = -1;
  for (let i = 5 * 8192; i < 6 * 8192 - pat.length && at < 0; i++) if (pat.every((b, j) => b === null || banks[i + j] === b)) at = i;
  if (at < 0) throw new Error('noExit: B5_HW head not found');
  banks[at + 1] = 0xC8; banks[at + 2] = 0;
};
