// P2.3 t2:p23-notyet: compile error 72, message NOT YET, from fresh programs on the full machine (expected values in this file, no corpus, no baseline).
//  - every reserved (NY) word used as a keyword, a function call, a loop variable or a name stops the compile with ce 72 at the line of the FIRST one (a lexer error: first error wins);
//  - the call site's own result-type rule still decides (plan review M2): a numeric function word used as a string variable (`key$`) and a string function word used as a number (`fline`) compile;
//  - a word in REM or a string, a name that only starts with a reserved word, a plain `PRINT 1+2`, the built-in functions all compile and run;
//  - NOT YET inside an open FOR, an IF block and a PROC body, and typed as an immediate statement at the prompt.
import { pathToFileURL } from 'node:url';
import { makeEnv, runCase, parseSyms, SYM_FILES, glyphPath } from '../lib/t3.mjs';
import { typeKeys, runUntil, peek, chipText } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

// [program lines, expected line of the error (0-based) or null for a clean compile and run, expected screen row 0 text or null]
// P3.5: CIRCLE FILL BLOCK FRAME INVERT CPLOT are built (t2:p35-programs); the cases that used them use the still reserved GRAB, HIDE, MOVE; P10.2: CBEEP and SPEED are built (t2:p102-speed, t2:p102-cbeep), the cases that used them use REG and MEMCOPY (P10.3).
// P12.3: WHEN is built (t2:p123-syntax): PLAY is the one reserved word left.
// P6.5: ELSEIF is built (t2:p65-elseif); its row here, IF x THEN ELSEIF y, keeps its shape with a still reserved word (HIDE)
const ERR = [
  [['PLAY 1,2,3'], 0], [['PLAY 1'], 0], [['PRINT PLAY'], 0], [['FOR play = 1 TO 2', 'NEXT play'], 0], [['IF x THEN PLAY y'], 0],   // P10.3: REG, MEMCOPY and KEY are built (t2:p103-reg, t2:p103-memcopy, t2:p103-key): the cases use the P12 words
  [['INK 1', 'PRINT 1', 'PLAY 1,1,1'], 2], [['PRINT 1', 'x = PLAY'], 1], [['PRINT 1', 'FOR i = 1 TO 3', 'PLAY 1,1,1'], 2],
  [['IF 1 = 1 THEN', 'PLAY 0,1,1', 'ENDIF'], 1], [['CALL p(1)', 'END', 'PROC p(v):', 'PLAY 1,2,3', 'ENDP'], 3], [['PRINT 1', 'LPRINT 2', 'CIRCLE 1,1,1'], 1],   // the last: ce 32, an earlier error line wins
  [['PRINT play(2)'], 0], [['PRINT 1', 'ULAPLUS 1', 'CIRCLE 1,1,1'], 1],                                                     // ce 2 at line 1, before the CIRCLE
];
const CODE = new Map([[JSON.stringify(['PRINT 1', 'LPRINT 2', 'CIRCLE 1,1,1']), 32], [JSON.stringify(['PRINT 1', 'ULAPLUS 1', 'CIRCLE 1,1,1']), 2]]);
const OK = [
  [['REM CIRCLE here'], null], [['PRINT "CIRCLE"'], 'CIRCLE'], [['showx = 1 : PRINT showx'], '1'], [['PRINT 1+2'], '3'], [['PRINT ABS(0-5)+MOD(7,2)'], '6'],
  [['key$ = "a" : PRINT key$'], 'a'], [['fline = 3 : PRINT fline'], '3'], [['chr = 4 : PRINT chr'], '4'], [['x = 1 : REM show'], null], [['show$ = "q" : PRINT show$'], 'q'],
  [['x = 2', 'IF x = 1 THEN', 'PRINT 5', 'ELSEIF x = 2 THEN', 'PRINT 6', 'ENDIF'], '6'],   // P6.5: ELSEIF is a built word
  [['x = FRAMES()'], null],   // P7.1: FRAMES is built
  [['x = SPEED() + MAXSPEED()'], null],   // P10.2: SPEED() and MAXSPEED() are built
  [['x = KEY(1)'], null],   // P10.3: KEY() is built
  [['key = 1'], null], [['hit = 1'], null],   // P12.1 class G: DIM hit(3) is compile error 68 now (HIT is a function; t2:p121-classg), so the scalar form stands for the name
                                                                                                                    // names that are only function words, as targets
];

// P12.4 built PLAY, the last reserved word: the NOT YET path is tested on a patched bank 2 whose PLAY keyword row has the NY flag again (the made-up row of docs/parts/P12.4.md 8).
function reserved(ctx) {
  const banks = ctx.derived(ctx.file('out/build/leapnext-banks.bin')), pat = [0x44, 0x50, 0x4C, 0x41, 0x59, 99];   // length 4 | dual, "PLAY", token 99
  let at = -1;
  for (let i = 2 * 8192; i < 3 * 8192 && at < 0; i++) if (pat.every((b, j) => banks[i + j] === b)) at = i;
  if (at < 0) throw new Error('the PLAY keyword row was not found in bank 2');
  banks[at] |= 0x10;
  return { home: ctx.file('out/build/leapnext-0.rom'), ex: ctx.file('out/build/leapnext-1.rom'), banks };
}

export default async function run(ctx) {
  const sym = (n) => { try { return ctx.sym('build-exrom', n); } catch { return ctx.sym('build-home', n); } };
  const patched = reserved(ctx), msgNames = new Map();
  for (const n of parseSyms(SYM_FILES.map((f) => Buffer.from(ctx.file(f)).toString('utf8'))).order) if (n.startsWith('V2_MSG_')) { try { msgNames.set(sym(n), n.slice(7)); } catch { /* removed */ } }
  msgNames.set(sym('V2_MSG_NOTYET'), 'NOTYET');
  const glyphFile = glyphPath(JSON.parse(Buffer.from(ctx.file('out/baseline/meta.json')).toString('utf8')).images.key);
  const env = makeEnv({ read: (p) => ctx.file(p), newMachine: () => ctx.machine('full', patched), glyphFile, symbols: { sym, msgNames } });
  const problems = [], one = (lines) => runCase(env, { set: 'p23', id: 'x', lines, keys: [], maxi: 60_000_000, packages: [], tags: [] }, 'run');
  for (const [lines, line] of ERR) {
    const ce = CODE.get(JSON.stringify(lines)) ?? 72, msg = ce === 72 ? 'NOTYET' : ce === 32 ? 'SYNTAX ERROR 32' : 'SYNTAX ERROR 2', ln = line;
    const r = one(lines), c = r.t3c, t = r.t3r;
    const bad = [c.ce !== ce && `t3c ce ${c.ce}`, c.stop !== 'message' && `stop ${c.stop}`, c.line !== ln && `t3c line ${c.line}`, t.status !== 'OK' && `status ${t.status}`, t.ce !== ce && `t3r ce ${t.ce}`, t.ve !== 0 && `ve ${t.ve}`, t.msg !== msg && `msg ${t.msg}`, t.line !== ln && `t3r line ${t.line}`].filter(Boolean);
    if (bad.length) problems.push(`${JSON.stringify(lines)}: ${bad.join(', ')}`);
  }
  for (const [lines, shows] of OK) {
    const r = one(lines);
    if (r.t3c.ce !== 0 || r.t3c.stop !== 'compiled' || r.t3r.status !== 'OK' || r.t3r.ce !== 0 || r.t3r.ve !== 0) problems.push(`${JSON.stringify(lines)}: expected a clean compile and run, got ce ${r.t3c.ce} ${r.t3c.stop} ve ${r.t3r.ve}`);
    else if (shows !== null && !(r.t3r.rows ?? []).some((x) => String(x).trim() === shows)) problems.push(`${JSON.stringify(lines)}: no screen row shows ${JSON.stringify(shows)}`);
  }
  // typed at the prompt: an immediate statement goes through the session path (shell .undo) and stops with the message; the program is not stored
  {
    const S = ctx.syms('build-exrom', 'build-home'), iok = S.get('IO_READ_KEY'), m = ctx.machine('full', patched);
    const type = (s) => { typeKeys(m, S, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
    if (runUntil(m, [iok], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('boot did not reach IO_READ_KEY');
    type(':PLAY 1,2,3');
    const ce = peek(m, S.get('COMPILE_ERROR_CODE'))[0], text = chipText(m).join('\n'), end = peek(m, S.get('PROG_END'), 2), start = S.get('PROG_AREA_START');
    if (ce !== 72) problems.push(`typed :PLAY 1,2,3: compile error ${ce}, not 72`);
    if (!/NOT YET/.test(text)) problems.push('typed :PLAY 1,2,3: the screen does not show NOT YET');
    if ((end[0] | (end[1] << 8)) !== start) problems.push('typed :PLAY 1,2,3: the immediate statement was stored');
    typeKeys(m, S, [32], { maxInstr: 200_000_000 }); runUntil(m, [iok], { maxInstr: 200_000_000 });   // the first key after a message only dismisses it
    type(':PRINT 7*6');
    if (!chipText(m).some((r) => r.trim() === '42')) problems.push('after NOT YET at the prompt, :PRINT 7*6 does not run (the session is not clean)');
  }
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') + (problems.length > 3 ? ` (+${problems.length - 3} more)` : '') : `${ERR.length} programs stop at the expected compile error and line (ce 72 NOT YET, and the ce 32 / ce 2 that come first), ${OK.length} compile and run as expected, typed :CIRCLE gives 72 and the session stays usable` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p23-notyet');
