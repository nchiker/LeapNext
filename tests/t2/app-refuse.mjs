// t2:app-refuse (docs/parts/APP.md section 4): every bad file is named with its reason, never run, the copy to the cells is never reached, the manager,
// map, symbol and window cells are as before the load, and a key brings the list.
import { appEnv, exportProg, loader, runApp, reseal, parseFile, ENTER } from '../lib/app.mjs';

const CELL_SPANS = [[0xE250, 0xE400], [0xED00, 0xED50], [0xEC00, 0xEC10]];
export default async function run(ctx) {
  const env = appEnv(ctx), bad = [], notes = [];
  const good = exportProg(ctx, env, ['a$ = "ran"', 'PRINT a$']).file;
  const p = parseFile(good);
  const change = (at, v, seal = true) => { const f = Buffer.from(good); f[at] = v === undefined ? f[at] ^ 1 : v; return seal ? reseal(f) : f; };
  const lengthOf = (f) => { f.writeUInt32LE(f.length, 16); return reseal(f); };
  const codeNb = env.S('CODE_NB') - 0xE000 + 20;
  const NOT = 'NOT AN APP', OLD = 'OLD VERSION: EXPORT AGAIN', SIZE = 'OTHER MEMORY SIZE', DMG = 'FILE DAMAGED';
  const ROWS = [
    ['magic', change(0, 0x58), NOT], ['three bytes', good.subarray(0, 3), NOT], ['language', change(5, 2), NOT],
    ['format version', change(4, 2), OLD], ['identity', change(8), OLD], ['other memory size', change(6, 64), SIZE],
    ['no code banks', change(7, 0), DMG], ['one byte short', good.subarray(0, good.length - 1), DMG], ['seven bytes', good.subarray(0, 7), DMG],
    ['one byte long', lengthOf(Buffer.concat([good, Buffer.from([0])])), DMG], ['length field', change(16), DMG],
    ['first bank is a window bank', change(p.banks[0].at, 223), DMG], ['first bank is not the first code bank', change(p.banks[0].at, 3), DMG],
    ['CODE_NB against n', change(codeNb, 3), DMG], ['a byte of a code bank', change(p.banks[0].at + 1 + 100, undefined, false), DMG],
    ['a byte of the cells', change(20 + 0x321, undefined, false), DMG], ['the checksum', change(good.length - 1, undefined, false), DMG],
  ];
  const cells = (m) => Buffer.concat(CELL_SPANS.map(([a, b]) => Buffer.from(m.memory.ram.subarray(a, b))));
  for (const [name, file, reason] of ROWS) {
    const k = loader(ctx, env, { files: { 'PROG.APP': file } });
    const at = (n) => env.S7(n);
    const hit = (pcs) => runApp(k.m, pcs);
    if (hit([at('LOADFILE')]).status !== 'HIT') { bad.push(`${name}: LOADFILE not reached`); continue; }
    const before = cells(k.m);
    const r = hit([at('COMMIT'), env.S('IO_READ_KEY')]);
    if (r.pc === at('COMMIT')) bad.push(`${name}: the cells are copied`);
    else {
      const rows = k.rows();
      if (rows !== `PROG.APP | ${reason}`) bad.push(`${name}: screen "${rows}", want "PROG.APP | ${reason}"`);
      if (!cells(k.m).equals(before)) bad.push(`${name}: cells changed`);
      k.key(ENTER);
      if (!k.rows().includes('CHOOSE A PROGRAM | ') || !k.rows().includes('PROG.APP')) bad.push(`${name}: after the key "${k.rows()}"`);
    }
    ctx.release(k.m);
  }
  notes.push(`${ROWS.length} bad files refused with their reason, nothing copied, then the list`);
  // the good file runs (the rows above are refusals of its variants, not of the file itself)
  const k = loader(ctx, env, { files: { 'PROG.APP': good } });
  k.wait();
  if (k.rows() !== 'ran') bad.push(`the good file shows "${k.rows()}"`);
  return { pass: bad.length === 0, detail: bad.length ? bad.join('; ') : notes.join('; ') };
}
