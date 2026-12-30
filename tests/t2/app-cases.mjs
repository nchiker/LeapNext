// t2:app-<name> (docs/parts/APP.md section 7): the trial's 13 programs, exported and loaded by a cold start of the app set, show what an ordinary RUN of
// the ordinary ROM shows (text, picture, colours). Negative controls: the file with a fresh machine's own cells, and with empty code banks, must fail.
// The last case: an app image whose APP_RUN skips VM_CARVE_TABLES fails `unset`.
import { appEnv, exportProg, ordinary, loadOne, loader, same, parseFile, reseal, buildFile, runUntil } from '../lib/app.mjs';

const fill = (n) => Array.from({ length: n }, () => 'f = f + 1');
const CASES = [
  { name: 'arrays-strings', expect: '2870 hello abcd 42', lines: ['DIM a(21)', 'DIM s$(5,10)', 's$(2) = "hello"', 't = 0', 'FOR i = 1 TO 20', 'a(i) = i * i', 't = t + a(i)', 'NEXT i', 'CALL p(7)', 'x$ = "ab" + "cd"', 'PRINT t; " "; s$(2); " "; x$; " "; r', 'END', 'PROC p(n):', 'r = n * 6', 'ENDP'] },
  { name: 'many-banks', expect: 'j 3600', lines: ['f = 0', 'GOTO a1', ...fill(1800), 'a1:', ...fill(1800), 'PRINT "j "; f + 1800'] },
  { name: 'recursion', expect: 'd 2000', lines: ['d = 0', 'CALL r(2000)', 'PRINT "d "; d', 'END', 'PROC r(n):', 'IF n > 0 THEN', 'CALL r(n - 1)', 'd = d + 1', 'ENDIF', 'ENDP'] },
  { name: 'float-fn', expect: 'v', lines: ['DEF FN d(x) = x * 2.5', 'y = FN d(3) + SQR(2) + SIN(1)', 'PRINT "v "; y', 'RANDOMISE 5', 'PRINT RND(6) + 1; " "; RND(6) + 1'] },
  { name: 'graphics', lines: ['PALETTE 2, 255, 128, 0', 'INK 2 : CIRCLE 128, 96, 50', 'INK 5 : FILL 128, 96', 'INK 2 : BLOCK 0, 0, 7, 15 : GRAB 0, 0, 0', 'SPRITE 0, 60, 80, 0', 'SPRITE 1, 100, 80, 0, 1', 'PRINT "g"'] },
  { name: 'play', expect: 'played', lines: ['PLAY "T150 O5 cdefgabC", "O4 9c9g"', 'PAUSE 30', 'PLAY ""', 'PRINT "played"'] },
  { name: 'file', expect: 'hello', lines: ['h = OPEN("log.txt", "w")', 'FPRINT h, "hello"', 'CLOSE h', 'h = OPEN("log.txt", "r")', 'PRINT FLINE$(h)', 'CLOSE h'] },
  { name: 'when-error', expect: 'error 5', lines: ['WHEN ERROR c, n', 'x = 1 / 0', 'ELSE', 'PRINT "error "; c; " line "; n', 'END WHEN'] },
  { name: 'font', cellsFree: true, lines: ['FOR i = 0 TO 767', 'POKE 30000 + i, 170', 'NEXT i', 'FONT 30000', 'PRINT "abc"'] },
  { name: 'big-arrays', expect: 'big 2999 ok', lines: ['DIM a(3000)', 'DIM w$(600, 32)', 'FOR i = 0 TO 2999', 'a(i) = i', 'NEXT i', 'w$(599) = "ok"', 'PRINT "big "; a(2999); " "; w$(599)'] },
  { name: 'picture-file', expect: 'back', lines: ['CIRCLE 100, 100, 40', 'SAVE "shot" PICTURE', 'CLS', 'LOAD "shot" PICTURE', 'PRINT "back"'] },
  { name: 'unset', lines: ['DIM a(5)', 'DIM s$(3, 8)', 'PRINT "["; q; "]["; z$; "]["; a(3); "]["; s$(1); "]"', 'q = 1', 'z$ = "x"'] },
  { name: 'error-line', expect: 'ERROR 5 LINE 3', lines: ['a = 1', 'b = 0', 'PRINT a / b'] },
];

export const cases = () => [...CASES.map((c) => 'app-' + c.name), 'app-no-carve'];

// What a loading machine shows for a file (or why it showed nothing).
function shown(ctx, env, file, opts) {
  let k = null;
  try { k = loadOne(ctx, env, file, opts); return k.seen(); } catch (e) { return { mode: -1, picture: '', rows: 'FAILED: ' + e.message.slice(0, 120) }; }
}

export async function run(ctx, id) {
  const env = appEnv(ctx);
  if (id === 'app-no-carve') {
    const c = CASES.find((x) => x.name === 'unset');
    const want = ordinary(ctx, c.lines), r = exportProg(ctx, env, c.lines);
    const home = ctx.derived(ctx.file('out/app/build/leapnext-0.rom'));
    const at = env.S('APP_RUN') + 4, carve = env.S('VM_CARVE_TABLES');   // ld (VM_RUN_SP),sp is 4 bytes; then the call
    if (home[at] !== 0xCD || home[at + 1] !== (carve & 255) || home[at + 2] !== carve >> 8) return { pass: false, detail: 'the call of VM_CARVE_TABLES is not at APP_RUN + 4' };
    home.fill(0, at, at + 3);
    const got = shown(ctx, env, r.file, { home });
    return same(got, want) ? { pass: false, detail: 'control: without the carve the unset case still passes' } : { pass: true, detail: `control: without the carve: "${got.rows.slice(0, 80)}" (ordinary "${want.rows.slice(0, 80)}")` };
  }
  const c = CASES.find((x) => 'app-' + x.name === id);
  const want = ordinary(ctx, c.lines);
  if (c.expect && !want.rows.includes(c.expect)) return { pass: false, detail: `the ordinary RUN shows "${want.rows}", expected "${c.expect}"` };
  const r = exportProg(ctx, env, c.lines);
  const k = loadOne(ctx, env, r.file);
  const got = k.seen();
  if (!same(got, want)) return { pass: false, detail: `app ${JSON.stringify(got)} ordinary ${JSON.stringify(want)}` };
  if (k.bank() !== 7) return { pass: false, detail: `the key wait is not in bank 7 (bank ${k.bank()})` };
  ctx.release(k.m);
  // controls: the cells of a fresh machine (its own, never exported); then code banks that are not the program's
  const fresh = ctx.machine('full', { images: 'build-app', memory: 'plus-1792k' });
  if (runUntil(fresh, [env.info.APP_GO], { maxInstr: 80_000_000, home: true }).status !== 'HIT') return { pass: false, detail: 'no APP_GO' };
  const own = Uint8Array.from(fresh.memory.ram.subarray(0xE000, 0xF800));
  ctx.release(fresh);
  const p = parseFile(r.file);
  const cellsFile = Buffer.from(r.file); cellsFile.set(own, 20); reseal(cellsFile);
  const codeFile = Buffer.from(r.file); for (const b of p.banks) codeFile.fill(0, b.at + 1, b.at + 1 + 8192); reseal(codeFile);
  const notes = [];
  for (const [label, f] of [['fresh cells', cellsFile], ['empty code banks', codeFile]]) {
    const g = shown(ctx, env, f);
    // `font` builds everything it needs while it runs (the loop counter, the font's copy, a literal): a fresh machine's cells are as good. Recorded, not required.
    if (label === 'fresh cells' && c.cellsFree) { notes.push(`fresh cells ${same(g, want) ? 'passes (the program needs none of the saved cells)' : 'fails'}`); continue; }
    if (same(g, want)) return { pass: false, detail: `control: with ${label} the program still passes` };
    notes.push(`${label} fails`);
  }
  return { pass: true, detail: `${r.file.length} B, ${r.banks.length} bank(s) [${r.banks.map((b) => b.bank)}], "${want.rows.slice(0, 50)}"; ${notes.join(', ')}` };
}
