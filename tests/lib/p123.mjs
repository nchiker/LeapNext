// P12.3 (docs/parts/P12.3.md): the shared kit of the p123 units (WHEN ERROR): a full machine with typed keys and programs written as the ROM stores them, optionally a patched ROM (the controls).
import { fileKit, mgrKit, diskHost, peek, poke, w16, typeKeys, chipReg, runFrames, pressKeys } from '../../tools/machine.mjs';

export { diskHost, peek, poke, w16, chipReg, runFrames, pressKeys };
export function kit(ctx, { patch = null, disk = diskHost() } = {}) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => { const v = SY.get(n); if (v === undefined) throw new Error(`no symbol ${n}`); return v; };
  let opts = { images: 'build', disk: disk.host };
  if (patch) { const img = ctx.images('build'), banks = Uint8Array.from(img.banks), home = Uint8Array.from(img.home); patch(banks, home, ctx, S); opts = { home, ex: img.ex, banks, disk: disk.host }; }
  const m = ctx.machine('full', opts), k = mgrKit(m, SY), F = fileKit(m, SY);
  const rows = () => F.rows().map((r) => r.trim()).filter(Boolean);
  const key = (...c) => { typeKeys(m, SY, c, { maxInstr: 600_000_000 }); F.wait(); };
  const out = (line) => { typeKeys(m, SY, [...Buffer.from(line, 'latin1'), 13], { maxInstr: 600_000_000 }); F.wait(); const r = rows(); F.dismiss(); return r; };
  const end = () => { for (let i = 0; i < 4; i++) key(S('KEY_PAGE_DOWN')); };
  // RUN the stored program: the screen's rows as one string; then the key that leaves it and the cursor to the append line
  const run = () => { const r = out('RUN').join('|'); end(); return r; };
  // RUN and stop at the first key wait (an INPUT in the program, or its end)
  const go = () => { typeKeys(m, SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 600_000_000 }); F.wait(); };
  const byte = (n, i = 0) => peek(m, S(n) + i)[0];
  const word = (n) => w16(m, S(n));
  const ce = () => byte('COMPILE_ERROR_CODE'), ve = () => byte('VM_ERROR_CODE');
  const prog = (lines) => F.setProgram(lines);
  // fresh program, run it: { text, ce, ve }
  const exec = (lines) => { prog(lines); const text = run(); return { text, ce: ce(), ve: ve() }; };
  return { m, S, SY, F, k, disk, rows, key, out, end, run, go, byte, word, ce, ve, prog, exec };
}
// The programs' output rows without the status and message rows' noise: the rows before the first one that is not printed by the program.
export const text = (s) => s;
// a bank's symbol: the address in $2000-$3FFF
export function bankSym(ctx, bank, name) {
  const t = Buffer.from(ctx.file(`out/build/banks/${bank}/bank.sym`)).toString('utf8'), m = new RegExp(`^${name.replace(/\./g, '\\.')}: EQU 0x([0-9A-Fa-f]+)`, 'm').exec(t);
  if (!m) throw new Error(`no symbol ${name} in bank ${bank}`);
  return parseInt(m[1], 16);
}
// patch a byte sequence found once in [from, from + len)
export function patchAt(bytes, from, len, pat, repl) {
  const hits = [];
  for (let i = from; i <= from + len - pat.length; i++) if (pat.every((b, j) => b === null || bytes[i + j] === b)) hits.push(i);
  if (hits.length < 1) throw new Error('mutant pattern not found');
  repl.forEach((b, j) => { if (b !== null) bytes[hits[0] + j] = b; });
}
