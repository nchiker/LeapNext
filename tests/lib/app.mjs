// docs/parts/APP.md: the kit of the app-build units. Every input comes through ctx. "Load" is always a cold start of the app set with the file on c:,
// junk in added RAM and in the run-table area (a kept cell that was not kept, or a byte the file does not carry, shows).
import { fileKit, diskHost, runUntil, runFrames, typeKeys, pressKeys, poisonAddedRam, chipSettled, screenRows, poke, peek, chipReg, nativeKey, resetMachine, pokeBank } from '../../tools/machine.mjs';
import * as H from '../../tools/machine.mjs';
import { createHash } from 'node:crypto';
import { exportApp, parseFile, reseal, buildFile, ExportError } from '../../tools/app-file.mjs';
export { pokeBank, diskHost, runUntil, runFrames, pressKeys, poke, peek, chipReg, nativeKey, resetMachine, parseFile, reseal, buildFile, ExportError };

export const BIG = 'plus-1792k';
// Runs to one of the addresses, taking a $2000-$3FFF one only when bank 7 is the bank shown (the other command banks share the window).
export function runApp(m, pcs, maxInstr = 300_000_000) {
  for (;;) {
    const r = runUntil(m, pcs, { maxInstr });   // (home: true would refuse bank 7's own labels)
    if (r.status !== 'HIT' || r.pc < 0x2000 || r.pc >= 0x4000 || m.added.memory.command === 7) return r;
    m.stepInstruction();
  }
}
export function appEnv(ctx) {
  const SY = ctx.syms('file:out/app/build/exrom.sym', 'app-home');
  const S = (n) => { const v = SY.get(n); if (v === undefined) throw new Error(`app kit: no symbol ${n}`); return v; };
  const info = JSON.parse(Buffer.from(ctx.file('out/app/build/app.json')).toString());
  const banks = ctx.file('out/app/build/leapnext-banks.bin');
  const S7 = (n) => ctx.sym('app-bank7', n);
  return { SY, S, S7, info, banks };
}

export function exportProg(ctx, env, lines, { atBoot = null, atBase = null } = {}) {
  const m = ctx.machine('full', { images: 'build-app', memory: BIG });
  const r = exportApp({ H, m, SY: env.SY, info: env.info, banksImage: env.banks, lines, atBoot, atBase });
  ctx.release(m);
  return r;
}

// The picture as it is shown: the text rows and a hash of the pixels the mode shows and their colours.
export function seen(m) {
  const v = chipSettled(m);
  const width = v.mode >= 3 ? 512 : 256, height = v.mode >= 5 ? 384 : 192, shown = width * height / (v.mode % 2 ? 2 : 1);
  const h = createHash('sha256').update(v.ram.subarray(v.drawn * 196608, v.drawn * 196608 + shown));
  for (let i = 0; i < 256; i++) h.update(String(v.colour(i)));
  return { mode: v.mode, picture: h.digest('hex').slice(0, 16), rows: screenRows(m).filter(Boolean).join(' | ') };
}
export const same = (a, b) => a.mode === b.mode && a.picture === b.picture && a.rows === b.rows;

// An ordinary RUN of the ordinary ROM: the reference.
export function ordinary(ctx, lines) {
  const SY = ctx.syms('build-exrom', 'build-home');
  const m = ctx.machine('full', { images: 'build', memory: BIG });
  const k = fileKit(m, SY);
  k.boot(); k.setProgram(lines); k.type('RUN');
  const r = seen(m);
  ctx.release(m);
  return r;
}

// A cold start of the app set. files: { 'NAME.APP': bytes }. home: patched HOME (a control). junk: the byte in added RAM before the boot.
export function loader(ctx, env, { files = {}, junk = 0xA7, disk = null, home = null, speed = undefined } = {}) {
  const d = disk ?? diskHost();
  for (const [n, b] of Object.entries(files)) d.put(n, b);
  const opts = { memory: BIG, disk: d.host, ...(speed ? { speed } : {}) };
  const m = home
    ? ctx.machine('full', { home, ex: ctx.file('out/app/build/leapnext-1.rom'), banks: ctx.file('out/app/build/leapnext-banks.bin'), ...opts })
    : ctx.machine('full', { images: 'build-app', ...opts });
  poisonAddedRam(m, junk);
  m.memory.ram.fill(0xB7, 0xA320, 0xE000);
  const iok = env.S('IO_READ_KEY'), st = m.cpu.state;
  const wait = (maxInstr = 300_000_000) => { if (runUntil(m, [iok], { maxInstr }).status !== 'HIT') throw new Error(`no key wait (pc $${st.pc.toString(16)}: ${screenRows(m).filter(Boolean).join(' | ')})`); };
  const key = (code, o) => { typeKeys(m, env.SY, [code], { maxInstr: 300_000_000 }); wait(o); };
  // BREAK as the matrix sees it (CAPS SHIFT + SPACE): the interrupt latches it and sets VM_HALTED, as on the board
  const brk = (frames = 6) => { pressKeys(m, [[0, 0], [7, 0]], true); runFrames(m, frames); pressKeys(m, [[0, 0], [7, 0]], false); runFrames(m, 2); };
  const rows = () => screenRows(m).filter(Boolean).join(' | ');
  const bank = () => m.added.memory.command;
  return { m, disk: d, wait, key, brk, rows, bank, seen: () => seen(m) };
}
// Loads one file (NAME.APP alone on c:) and runs it to the first key wait.
export function loadOne(ctx, env, file, opts = {}) {
  const k = loader(ctx, env, { files: { 'PROG.APP': file }, ...opts });
  k.wait();
  return k;
}
export const ENTER = 13, UP = 3, DOWN = 2, BREAK = 16, SPACE = 32;
