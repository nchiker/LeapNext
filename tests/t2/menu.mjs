// t2:menu (docs/parts/menu.md): the typed word MENU. Without register $0A: a message, nothing changed. With it (a model): the files closed, the three writes with
// interrupts off, and a Reset then keeps the program. `menu = 1` stays an ordinary line.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { fileKit, diskHost, partHandle, typeKeys, runFrames, resetMachine, poke, pressKeys, nativeKey } from '../../tools/machine.mjs';
import { menuModel, WANT_WRITES } from '../lib/menu.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home');
  const rig = (version) => {
    const d = diskHost(), m = ctx.machine('full', { images: 'build', disk: d.host }), F = fileKit(m, SY);
    const model = version === null ? null : menuModel(m, { version, onMenu: () => [0, 1, 2, 3].map((n) => partHandle(m, n)) });
    F.boot();
    return { d, m, F, model };
  };
  const screen = (F) => F.rows().slice(0, 23).map((r) => r.trim()).filter(Boolean).join(' | ');
  const open = (m) => [0, 1, 2, 3].filter((n) => partHandle(m, n).name).length;

  // no register (the pinned core), and a register that reads something else
  for (const [tag, version] of [['the pinned core', null], ['$0A reads 0', 0], ['$0A reads 2', 2]]) {
    const { m, F, model } = rig(version);
    F.type('menu = 1'); F.type('PRINT menu + 6');
    F.type(':h = OPEN("a.txt", "w")'); F.dismiss();
    const store = F.prog().toString('latin1'), was = open(m);
    if (was !== 1) bad.push(`${tag}: ${was} handles open before MENU: the case proves nothing`);
    for (const line of ['MENU', 'menu', 'Menu  ']) {
      F.type(line);
      if (F.row23().trim() !== 'HOLD S1 FOR MENU') bad.push(`${tag}: "${line}": row 23 is "${F.row23()}"`);
      F.dismiss();
    }
    if (F.prog().toString('latin1') !== store) bad.push(`${tag}: the program changed`);
    if (open(m) !== was) bad.push(`${tag}: ${open(m)} handles open after MENU, ${was} before`);
    if (model && (model.asked || model.writes.some(([p, v]) => p === 0x2F && (v === 0x42 || v === 0xBD) ))) bad.push(`${tag}: the request was written`);
    F.type('RUN');
    if (!screen(F).startsWith('7')) bad.push(`${tag}: RUN of menu = 1: "${screen(F)}"`);
    F.dismiss();
    ctx.release(m);
  }
  notes.push('no $0A, or a value other than 1: HOLD S1 FOR MENU, program and open file as before; MENU in any case; menu = 1 is a line and runs');

  // the register is there
  {
    const { d, m, F, model } = rig(1);
    F.type('menu = 1'); F.type('PRINT menu * 42');
    F.type(':h = OPEN("a.txt", "w")'); F.dismiss();
    F.type(':FPRINT h, "kept"'); F.dismiss();
    const store = F.prog().toString('latin1');
    if (open(m) !== 1) bad.push(`present: ${open(m)} handles open before MENU: the case proves nothing`);
    if (model.asked) bad.push('asked before MENU was typed');
    poke(m, SY.get('VM_HALTED'), [1]);       // a BREAK left over must not cut the CLOSE short
    typeKeys(m, SY, [...Buffer.from('MENU', 'latin1'), 13], { maxInstr: 200_000_000 });
    for (let i = 0; i < 600 && !model.asked; i++) runFrames(m, 1);
    if (model.asked !== 1) bad.push(`present: asked ${model.asked} times`);
    else {
      if (JSON.stringify(model.at.writes) !== WANT_WRITES) bad.push(`writes ${JSON.stringify(model.at.writes)}`);
      if (model.at.state.some((h) => h.name || h.closing)) bad.push(`a file was not closed at the request: ${JSON.stringify(model.at.state)}`);
      const n = model.writes.length, last = JSON.stringify(model.writes);
      runFrames(m, 50);
      if (model.writes.length !== n || JSON.stringify(model.writes) !== last || m.cpu.state.iff1) bad.push('the machine went on after the request');
      const got = d.get('a.txt') ?? d.get('A.TXT');
      if (!got || !Buffer.from(got).toString('latin1').startsWith('kept')) bad.push(`a.txt on the disk: ${got ? JSON.stringify(Buffer.from(got).toString('latin1')) : 'absent'}`);
    }
    resetMachine(m);
    typeKeys(m, SY, [32], { maxInstr: 200_000_000 });
    F.type('RUN');
    if (F.prog().toString('latin1') !== store) bad.push('after the Reset the program differs');
    if (!screen(F).startsWith('42')) bad.push(`RUN after the Reset: "${screen(F)}"`);
    F.dismiss();
    ctx.release(m);
  }
  notes.push('present: files closed and written, $0A $42 $BD with interrupts off and nothing between, then a stop; a Reset keeps the program and it runs');
  // the request waits for the keys to come up (ENTER held would be a press in the menu), but a stuck key does not hang it
  const ENTER_KEY = [[6, 0]];
  for (const [tag, down, up] of [
    ['ENTER held', (m) => pressKeys(m, ENTER_KEY, true), (m) => pressKeys(m, ENTER_KEY, false)],
    ['a native key held', (m) => nativeKey(m, 0, true), (m) => nativeKey(m, 0, false)],
    ['a stuck key', (m) => pressKeys(m, ENTER_KEY, true), null]]) {
    const { m, F, model } = rig(1);
    typeKeys(m, SY, [...Buffer.from('MENU', 'latin1')], { maxInstr: 200_000_000 });
    down(m);
    typeKeys(m, SY, [13], { maxInstr: 200_000_000 });
    runFrames(m, 150);
    if (model.asked) bad.push(`${tag}: asked while held`);
    if (up) up(m);
    let n = 0;
    for (; n < 400 && !model.asked; n++) runFrames(m, 1);
    if (model.asked !== 1 || (up ? n > 10 : n < 50)) bad.push(`${tag}: asked ${model.asked} times, ${n} frames later`);
    else if (JSON.stringify(model.at.writes) !== WANT_WRITES) bad.push(`${tag}: writes ${JSON.stringify(model.at.writes)}`);
    resetMachine(m);
    F.boot();                                // back at a key wait: the end-of-unit invariants hold
    ctx.release(m);
  }
  notes.push('not written while ENTER or a native key is held, written on release; a stuck key: after the time limit');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:menu');
