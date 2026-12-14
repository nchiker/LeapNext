// P3.2 t2:p32-key-equiv: every mapped native key, pressed for real (the key held for 4 frame interrupts through the keyboard part's registers $20-$23, the foreground in a spin loop), gives the code the
// stock matrix gives for the same character, or the editor's own code. Shift two ways (finding 13): CAPS SHIFT in the matrix (what the FPGA keyboard does) and the simulator's quietShift (what the HW page
// does while the keys are quiet); both must give the shifted character. Right Ctrl (key 17, SYMBOL SHIFT right) with a letter gives the SYMBOL SHIFT code of the matrix (plan review finding 1). The
// unmapped keys (CAPS LOCK, the video keys, EXTEND, SYMBOL SHIFT right alone) latch nothing.
// P4.7b (docs/parts/P4.7b.md 2): F1-F5 and EDIT latch $11-$16 with or without Shift (P4.7d: Shift+F1 is $1D, Shift+EDIT $1C), Shift+arrows and Shift+DELETE their own codes $17-$1B, keys 20-22 give [ ] \ (the matrix: SYMBOL SHIFT+Y, U, D).
import { pathToFileURL } from 'node:url';
import { fileKit, runFrames, poke, peek, pressKeys, nativeKey, spinLoop } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SS = [7, 1], CS = [0, 0];
// the stock matrix presses of each character (STOCK_LAYOUT of tools/machine.mjs: row, bit)
const M = { '-': [SS, [6, 3]], '=': [SS, [6, 1]], ';': [SS, [5, 1]], "'": [SS, [4, 3]], ',': [SS, [7, 3]], '.': [SS, [7, 2]], '/': [SS, [0, 4]],
  '[': [SS, [5, 4]], ']': [SS, [5, 3]], '\\': [SS, [1, 2]],
  _: [SS, [4, 0]], '+': [SS, [6, 2]], ':': [SS, [0, 1]], '"': [SS, [5, 0]], '<': [SS, [2, 3]], '>': [SS, [2, 4]], '?': [SS, [0, 3]] };
const NATIVE = [['LEFT', 0, 1, 0x17], ['RIGHT', 1, 4, 0x18], ['UP', 2, 3, 0x19], ['DOWN', 3, 2, 0x1A], ['DELETE', 10, 8, 0x1B], ['F1', 4, 0x11, 0x1D], ['F2', 5, 0x12], ['F3', 6, 0x13], ['F4', 7, 0x14], ['F5', 8, 0x15], ['EDIT', 9, 0x16, 0x1C], ['[', 20, '[', '['], [']', 21, ']', ']'], ['\\', 22, '\\', '\\'], ['-', 18, '-', '_'], ['=', 19, '=', '+'], [';', 23, ';', ':'], ["'", 24, "'", '"'], [',', 25, ',', '<'], ['.', 26, '.', '>'], ['/', 27, '/', '?']];

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], notes = [];
  const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY);
  F.boot();
  if (!m.keyboard.quiet) bad.push('the keys are not quiet after boot');
  const LASTK = SY.get('KBD_LASTK'), HIT = SY.get('KBD_KEYHIT');
  spinLoop(m);
  const settle = () => { runFrames(m, 3); poke(m, HIT, [0]); poke(m, LASTK, [0]); };
  // hold: press the matrix keys and native keys, 4 frames, read the latch, release, settle. -> [code, latched]
  const hold = ({ matrix = [], native = [], quietShift = false }) => {
    settle(); m.keyboard.quietShift = quietShift;
    pressKeys(m, matrix, true); native.forEach((n) => nativeKey(m, n, true));
    runFrames(m, 4);
    const got = [peek(m, LASTK)[0], peek(m, HIT)[0] !== 0];
    pressKeys(m, matrix, false); native.forEach((n) => nativeKey(m, n, false)); m.keyboard.quietShift = false;
    settle();
    return got;
  };
  const code = (ch) => ch.charCodeAt(0);
  let checks = 0;
  for (const [name, n, plain, shifted] of NATIVE) {
    const want = typeof plain === 'number' ? plain : null;
    // plain
    let [c, hit] = hold({ native: [n] });
    const wantPlain = want ?? hold({ matrix: M[plain] })[0];
    checks++;
    if (!hit || c !== wantPlain || (want === null && c !== code(plain))) bad.push(`${name} (key ${n}): native ${c}, matrix/editor ${wantPlain}`);
    // shifted, both ways
    const wantShift = typeof shifted === 'number' ? shifted : want ?? hold({ matrix: M[shifted] })[0];
    for (const [way, opts] of [['CAPS SHIFT in the matrix', { matrix: [CS], native: [n] }], ['quietShift', { native: [n], quietShift: true }]]) {
      [c, hit] = hold(opts); checks++;
      if (!hit || c !== wantShift) bad.push(`${name} (key ${n}) with ${way}: ${c}, wanted ${wantShift}${want === null ? ` (${shifted})` : ''}`);
      if (want === null && c !== code(shifted)) bad.push(`${name} with ${way}: ${c} is not the character ${shifted}`);
    }
  }
  notes.push(`${NATIVE.length} mapped native keys, plain and shifted both ways: ${checks} presses`);
  // unmapped keys latch nothing
  const unmapped = [11, 12, 13, 14, 15, 16, 17, 28, 29, 30];
  for (const n of unmapped) { const [c, hit] = hold({ native: [n] }); if (hit) bad.push(`unmapped key ${n} latched code ${c}`); }
  notes.push(`${unmapped.length} unmapped keys (CAPS LOCK, video, EXTEND, SYMBOL SHIFT right alone, spares) latch nothing`);
  // right Ctrl = SYMBOL SHIFT right
  for (const letter of [[1, 0, 'A'], [1, 1, 'S'], [5, 1, 'O']]) {
    const viaMatrix = hold({ matrix: [SS, [letter[0], letter[1]]] }), viaRCtrl = hold({ matrix: [[letter[0], letter[1]]], native: [17] });
    if (!viaMatrix[1] || viaMatrix[0] === 0 || viaRCtrl[0] !== viaMatrix[0] || !viaRCtrl[1]) bad.push(`right Ctrl + ${letter[2]}: ${viaRCtrl} against SYMBOL SHIFT + ${letter[2]} ${viaMatrix}`);
    const plainKey = hold({ matrix: [[letter[0], letter[1]]] });
    if (plainKey[0] === viaMatrix[0]) bad.push(`the letter ${letter[2]} alone gives the same code as with SYMBOL SHIFT (${plainKey[0]}): the test proves nothing`);
  }
  notes.push('right Ctrl (key 17) + A, S, O gives the SYMBOL SHIFT code of the matrix');
  // P3.2 code review L1: native repeat. RIGHT held, the latch cleared after every interrupt: the code is latched at interrupts 2 (debounce), then 35 later (KBD_REPDEL) and every 5 (KBD_REPPER), as Leap's repeat does for the matrix.
  {
    settle(); m.keyboard.quietShift = false; nativeKey(m, 1, true);
    const at = [];
    for (let i = 1; i <= 50; i++) { runFrames(m, 1); if (peek(m, HIT)[0] !== 0) { at.push(i); poke(m, HIT, [0]); } }
    nativeKey(m, 1, false); settle();
    if (JSON.stringify(at) !== JSON.stringify([2, 37, 42, 47])) bad.push(`native RIGHT held: latched at interrupts ${at.join(',')}, wanted 2,37,42,47 (debounce, KBD_REPDEL 35, KBD_REPPER 5)`);
    notes.push(`a held native RIGHT latches at interrupts ${at.join(', ')} (repeat delay 35, then every 5)`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p32-key-equiv');
