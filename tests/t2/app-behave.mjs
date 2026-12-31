// t2:app-behave (docs/parts/APP.md 5): none, one, several; the reruns; BREAK everywhere; a load broken off; Reset; app A leaves nothing to app B.
import { appEnv, exportProg, loader, diskHost, runApp, runFrames, pressKeys, chipReg, resetMachine, peek, seen,same, ENTER, UP, DOWN, BREAK, SPACE } from '../lib/app.mjs';

// the pinned core has no menu register: the list and the two message screens end with the S1 line (t2:app-menu has the rest)
const FOOT = ' | Hold S1 2 seconds for menu';
const lines = (k) => k.rows().split(' | ').filter((s) => !s.includes('Hold S1'));
const flat = (k) => k.rows().split(' | ').map((s) => s.trim()).join(' | ');   // the rows without their left margins
const fill = (n) => Array.from({ length: n }, () => 'f = f + 1');
export default async function run(ctx) {
  const env = appEnv(ctx), bad = [], notes = [];
  const file = (lines) => exportProg(ctx, env, lines).file;
  const expect = (label, k, text) => { if (!k.rows().includes(text)) bad.push(`${label}: "${k.rows()}", want "${text}"`); };
  const exact = (label, k, text) => { if (k.rows().trim() !== text) bad.push(`${label}: "${k.rows()}", want "${text}"`); };
  const A = file(['x = x + 1', 'PRINT "one "; x']);

  // no file, then one put there; no card, then the card
  {
    const k = loader(ctx, env); k.wait();
    if (flat(k) !== 'PUT .APP FILES ON C:' + FOOT) bad.push(`no file: "${k.rows()}"`);
    k.disk.put('PROG.APP', A); k.key(SPACE);
    exact('a file put on c:, then a key', k, 'one 1');
    k.key(SPACE); exact('rerun 1', k, 'one 1');
    k.key(SPACE); exact('rerun 2', k, 'one 1');
    // one file: BREAK after the end shows the one-line list; BREAK in it does nothing; ENTER runs
    k.key(BREAK); expect('BREAK after a normal end', k, 'CHOOSE A PROGRAM | ');
    expect('the list', k, 'PROG.APP');
    const list = k.rows().trim(); k.brk(); k.wait(); exact('BREAK in the list', k, list);
    k.key(ENTER); exact('ENTER in the list', k, 'one 1');
    resetMachine(k.m); k.wait(); exact('Reset', k, 'one 1');
    ctx.release(k.m);
  }
  {
    const d = diskHost({ mediaOn: false });
    const k = loader(ctx, env, { disk: d, files: { 'PROG.APP': A } }); k.wait();
    expect('no card', k, 'CARD ERROR ');
    d.setMedia(true); k.key(SPACE); exact('the card back', k, 'one 1');
    ctx.release(k.m);
  }
  notes.push('none, a file added, no card, rerun twice, BREAK to a one-line list, Reset');

  // an error then BREAK; BREAK during the run; BREAK at INPUT
  {
    const k = loader(ctx, env, { files: { 'PROG.APP': file(['PRINT "e"', 'y = 0', 'PRINT 1 / y']) } }); k.wait();
    expect('error', k, 'ERROR 5 LINE 3');
    k.key(SPACE); expect('rerun after an error', k, 'ERROR 5 LINE 3');
    k.key(BREAK); expect('error then BREAK', k, 'CHOOSE A PROGRAM | ');
    ctx.release(k.m);
  }
  {
    const k = loader(ctx, env, { files: { 'PROG.APP': file(['PRINT "looping"', 'a1:', 'x = x + 1', 'GOTO a1']) } });
    for (let i = 0; i < 400 && !k.rows().includes('looping'); i++) runFrames(k.m, 1);
    expect('the loop runs', k, 'looping');
    k.brk(); k.wait(); expect('BREAK during the run', k, 'CHOOSE A PROGRAM | ');
    if (k.rows().includes('ERROR') || k.rows().includes('BREAK')) bad.push(`BREAK during the run left a message: "${k.rows()}"`);
    ctx.release(k.m);
  }
  {
    const k = loader(ctx, env, { files: { 'PROG.APP': file(['PRINT "ask"', 'INPUT a', 'PRINT a']) } }); k.wait();
    expect('INPUT', k, 'ask');
    k.brk(); k.wait(); expect('BREAK at INPUT', k, 'CHOOSE A PROGRAM | ');
    ctx.release(k.m);
  }
  notes.push('error then BREAK, BREAK in a loop and at INPUT go to the list with no message');

  // BREAK wherever the program is: the list, and nothing after the BREAK runs
  const names = Array.from({ length: 300 }, (_, i) => `v${i} = 0`);
  for (const [label, lines, mark] of [
    ['INPUT n$', ['PRINT "ask"', 'INPUT n$', 'PRINT "after"'], null],
    ['wide INPUT', [...names, 'PRINT "ask"', 'INPUT v299', 'PRINT "after"'], null],
    ['PAUSE n', ['PRINT "p"', 'PAUSE 30000', 'PRINT "after"'], 'p'],
    ['PAUSE 0', ['PRINT "p"', 'PAUSE 0', 'PRINT "after"'], null],
    ['INPUT in a PROC', ['CALL p(1)', 'PRINT "after"', 'END', 'PROC p(n):', 'PRINT "in"', 'INPUT a', 'PRINT "after"', 'ENDP'], null],
    ['a file loop', ['PRINT "f"', 'a1:', 'h = OPEN("l.txt", "w")', 'FPRINT h, "x"', 'CLOSE h', 'GOTO a1'], 'f']]) {
    const k = loader(ctx, env, { files: { 'PROG.APP': file(lines) } });
    if (mark === null) k.wait();
    else { for (let i = 0; i < 400 && !k.rows().includes(mark); i++) runFrames(k.m, 1); runFrames(k.m, 20); expect(`${label}: running`, k, mark); }
    if (label === 'wide INPUT' && peek(k.m, env.S('WIDE_H'))[0] === 0) bad.push('wide INPUT: the target is not wide: the case proves nothing');
    k.brk(); k.wait();
    expect(`BREAK at ${label}`, k, 'CHOOSE A PROGRAM | ');
    if (k.rows().includes('after')) bad.push(`BREAK at ${label}: the program went on: "${k.rows()}"`);
    ctx.release(k.m);
  }
  notes.push('BREAK at INPUT n$, a wide INPUT, PAUSE n, PAUSE 0, INPUT in a PROC and in a file loop goes to the list');

  // the card removed: during a load, and before a rerun's open
  {
    const big = file(['f = 0', 'GOTO a1', ...fill(1800), 'a1:', ...fill(1800), 'PRINT "big"']);
    const d = diskHost({ slow: 8_000_000 });
    const k = loader(ctx, env, { disk: d, files: { 'PROG.APP': big } });
    if (runApp(k.m, [env.S7('LOADFILE')]).status !== 'HIT') bad.push('LOADFILE not reached');
    runFrames(k.m, 10); d.setMedia(false);
    const r = runApp(k.m, [env.S7('COMMIT'), env.S('IO_READ_KEY')], 1_000_000_000);
    if (r.pc !== env.S('IO_READ_KEY') || !/^CARD ERROR \d\d \| Hold S1 2 seconds for menu$/.test(flat(k))) bad.push(`card removed during a load: "${k.rows()}"`);
    ctx.release(k.m);
    const d2 = diskHost();
    const k2 = loader(ctx, env, { disk: d2, files: { 'PROG.APP': A } }); k2.wait();
    d2.setMedia(false); k2.key(SPACE);
    if (!/^CARD ERROR \d\d \| Hold S1 2 seconds for menu$/.test(flat(k2))) bad.push(`card removed before a rerun: "${k2.rows()}"`);
    d2.setMedia(true); k2.key(SPACE);
    expect('the card back', k2, 'CHOOSE A PROGRAM | ');
    ctx.release(k2.m);
  }
  notes.push('a card removed during a load or before a rerun shows CARD ERROR nn');

  // BREAK during a load: the list, not FILE DAMAGED, and nothing copied
  {
    const big = file(['f = 0', 'GOTO a1', ...fill(1800), 'a1:', ...fill(1800), 'PRINT "big"']);
    const slow = diskHost({ slow: 8_000_000 });
    const k = loader(ctx, env, { disk: slow, files: { 'PROG.APP': big } });
    if (runApp(k.m, [env.S7('LOADFILE')]).status !== 'HIT') bad.push('LOADFILE not reached');
    pressKeys(k.m, [[0, 0], [7, 0]], true);
    const r = runApp(k.m, [env.S7('COMMIT'), env.S('IO_READ_KEY')], 1_000_000_000);
    pressKeys(k.m, [[0, 0], [7, 0]], false);
    if (r.pc !== env.S('IO_READ_KEY')) bad.push('BREAK during a load: the load finished');
    else { expect('BREAK during a load', k, 'CHOOSE A PROGRAM | '); if (k.rows().includes('DAMAGED')) bad.push('BREAK during a load says damaged'); runFrames(k.m, 3); k.key(ENTER, 3_000_000_000); exact('ENTER after it', k, 'big'); }
    ctx.release(k.m);
  }
  notes.push('BREAK during a load goes to the list');

  // several: the names in the directory's order, the cursor, the position kept, two pages
  {
    const files = { 'B.APP': file(['PRINT "bee"']), 'A.APP': file(['PRINT "ay"']), 'C.APP': file(['PRINT "see"']), 'NOTE.TXT': Buffer.from('x') };
    const k = loader(ctx, env, { files }); k.wait();
    const order = k.disk.names().filter((n) => n.endsWith('.APP'));
    const shown = lines(k).slice(1).map((s) => s.trim());
    if (shown.length !== 3 || [...shown].sort().join() !== 'A.APP,B.APP,C.APP') bad.push(`several: list "${k.rows()}" (host order ${order})`);
    const what = { 'A.APP': 'ay', 'B.APP': 'bee', 'C.APP': 'see' };
    k.key(DOWN); k.key(ENTER); exact('the second', k, what[shown[1]]);
    k.key(SPACE); exact('the second again', k, what[shown[1]]);
    k.key(BREAK); k.key(ENTER); exact('BREAK, the position kept', k, what[shown[1]]);
    k.key(BREAK); k.key(UP); k.key(UP); k.key(ENTER); exact('UP stops at the top', k, what[shown[0]]);
    k.key(BREAK); k.key(DOWN); k.key(DOWN); k.key(DOWN); k.key(DOWN); k.key(ENTER); exact('DOWN stops at the end', k, what[shown[2]]);
    ctx.release(k.m);
  }
  {
    const files = {};
    for (let i = 1; i <= 20; i++) files[`P${String(i).padStart(2, '0')}.APP`] = i === 18 ? file(['PRINT "eighteen"']) : A;
    const k = loader(ctx, env, { files }); k.wait();
    const first = lines(k).slice(1);
    for (let i = 0; i < 17; i++) k.key(DOWN);
    const second = lines(k).slice(1);
    if (first.length !== 16 || second.length !== 4 || first.some((n) => second.includes(n))) bad.push(`pages: ${first.length} and ${second.length} names`);
    const pick = second[1].trim();
    k.key(UP); k.key(UP);
    if (lines(k).length !== 17) bad.push(`back to page 1: "${k.rows()}"`);
    k.key(DOWN); k.key(DOWN); k.key(ENTER);
    exact(`the 18th (${pick})`, k, pick === 'P18.APP' ? 'eighteen' : 'one 1');
    ctx.release(k.m);
  }
  notes.push('3 files (a .TXT left out): order, cursor, position kept; 20 files on two pages');

  // app A, then app B: B looks and sounds as it does loaded first
  {
    const dirty = ['SPEED 1', 'PALETTE 7, 0, 255, 0', 'INK 3 : PAPER 5 : BORDER 2', 'DIM a(3000)', 'DIM s$(5, 8)', 's$(1) = "left"', 'h = OPEN("left.txt", "w")', 'FPRINT h, "x"', 'SPRITE 0, 60, 80, 0',
      'SOUND 1, 8, 15', 'PLAY "T60 O5 1c1c1c1c"', 'WINDOW 1, 2, 2, 10, 10', 'PRINT "dirty"'];
    const clean = ['DIM a(5)', 'DIM s$(3, 8)', 'PRINT "["; a(3); "]["; s$(1); "]"', 'PRINT SPEED(); " "; 1', 'h = OPEN("b.txt", "w")', 'CLOSE h', 'CIRCLE 100, 100, 30'];
    const fa = file(dirty), fb = file(clean);
    const state = (k) => ({ ...seen(k.m), speed: chipReg(k.m, 0x08), ay1: Array.from(k.m.sound.regs).slice(8, 11), ay2: [8, 9, 10].map((r) => chipReg(k.m, 0x80 + r)), pl: k.m.memory.ram[env.S('PL_ON')] });
    const alone = loader(ctx, env, { files: { 'B.APP': fb }, speed: 8 }); alone.wait();
    const want = state(alone); ctx.release(alone.m);
    const k = loader(ctx, env, { files: { 'A.APP': fa, 'B.APP': fb }, speed: 8 }); k.wait();
    const names = lines(k).slice(1).map((s) => s.trim());
    if (names[0] !== 'A.APP') k.key(DOWN);
    k.key(ENTER); expect('app A', k, 'dirty');
    if (chipReg(k.m, 0x08) === want.speed) bad.push('app A did not change the speed: the case proves nothing');
    k.key(BREAK);
    if (names[0] === 'A.APP') k.key(DOWN); else k.key(UP);
    k.key(ENTER);
    const got = state(k);
    if (JSON.stringify(got) !== JSON.stringify(want) || !same(got, want)) bad.push(`B after A ${JSON.stringify(got)}, B first ${JSON.stringify(want)}`);
    else notes.push(`B after A equals B alone (screen, colours, speed register ${got.speed}, sound volumes)`);
    ctx.release(k.m);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.join('; ') : notes.join('; ') };
}
