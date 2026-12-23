// P2.1: what the removed words do now, from fresh programs (no corpus, no baseline, no expected_diffs): the 14 package words, LPRINT, LLIST, a function name, a
// typed tape word. Expected values are in this file. [M] equal to Leap on the plain machine with no package loaded (the oracle's own env, 18 programs, scratch probe).
// P2.3: the 13 package words that are now reserved (NY rows of bank 2) give compile error 72, message NOT YET; ULAPLUS (not reserved), LPRINT and LLIST are as P2.1 left them
// (kept: P2.3 question 1). P12.3 built WHEN, P12.4 PLAY: no reserved word is left. Lifetime: P3.3 took MODE and PALETTE out (they compile now: t2:p33-modes, t2:p33-palette-bas; `PALETTE 0,1` is compile error 22, tested there), P3.5 took CIRCLE...CPLOT out (they compile now: t2:p35-programs), P7.2 took GRAB, SHOW, HIDE, MOVE out (built: t2:p72-errors pins the old cell forms), P10.2 took CBEEP out (built: t2:p102-cbeep; the row uses REG, P10.3); P10.3 takes REG out in its own note.
import { pathToFileURL } from 'node:url';
import { makeEnv, runCase, parseSyms, SYM_FILES, glyphPath } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

const E2 = [2, 'SYNTAX ERROR 2'], E32 = [32, 'SYNTAX ERROR 32'], E64 = [64, 'UNEXPECTED'], E24 = [24, 'SYNTAX ERROR 24'], E3 = [3, 'SYNTAX ERROR 3'];   // P8.2: SAVE and LOAD are reserved words (owner 2026-12-18): without PICTURE they are compile error 24, with no string 3
const WORDS = [['PLAY 1', E3],   // P12.4: PLAY is built (a number is compile error 3); no reserved word is left, t2:p23-notyet patches one
   ['ULAPLUS 1', E2], ['LPRINT 1', E32], ['LLIST', E64],
  ['a = FOO(1)', E64], ['SAVE "A"', E24], ['LOAD "A"', E24], ['VERIFY "A"', E2], ['SAVE', E3], ['SAVE = 1', E3]];   // each as line 1 after `INK 1`: compile error at line 1
const OK = ['a = POINT(1,2)', 'PRINT DIV(7,2)', 'PRINT MOD(7,2)'];                    // compile cleanly (core words)

export default async function run(ctx) {
  const sym = (n) => { try { return ctx.sym('build-exrom', n); } catch { return ctx.sym('build-home', n); } };
  const msgNames = new Map();
  for (const n of parseSyms(SYM_FILES.map((f) => Buffer.from(ctx.file(f)).toString('utf8'))).order) if (n.startsWith('V2_MSG_')) { try { msgNames.set(sym(n), n.slice(7)); } catch { /* left in P2.1 */ } }
  const glyphFile = glyphPath(JSON.parse(Buffer.from(ctx.file('out/baseline/meta.json')).toString('utf8')).images.key);
  const env = makeEnv({ read: (p) => ctx.file(p), newMachine: () => ctx.machine('full', { images: 'build' }), glyphFile, symbols: { sym, msgNames } });
  try { msgNames.set(sym('V2_MSG_NOTYET'), 'NOTYET'); } catch { /* absent */ }
  const problems = [], one = (lines) => runCase(env, { set: 'p21', id: 'x', lines, keys: [], maxi: 60_000_000, packages: [], tags: [] }, 'run');
  for (const [text, [ce, msg]] of WORDS) {
    const r = one(['INK 1', text]), c = r.t3c, t = r.t3r;
    const bad = [c.ce !== ce && `t3c ce ${c.ce}`, c.stop !== 'message' && `stop ${c.stop}`, c.line !== 1 && `t3c line ${c.line}`, t.status !== 'OK' && `status ${t.status}`, t.ce !== ce && `t3r ce ${t.ce}`, t.ve !== 0 && `ve ${t.ve}`, t.msg !== msg && `msg ${t.msg}`, t.line !== 1 && `t3r line ${t.line}`].filter(Boolean);
    if (bad.length) problems.push(`${text}: ${bad.join(', ')}`);
  }
  for (const text of OK) {
    const r = one([text]);
    if (r.t3c.ce !== 0 || r.t3c.stop !== 'compiled' || r.t3r.status !== 'OK' || r.t3r.ce !== 0 || r.t3r.ve !== 0) problems.push(`${text}: expected a clean compile and run, got ce ${r.t3c.ce} stop ${r.t3c.stop} ve ${r.t3r.ve}`);
  }
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') : `${WORDS.length} words stop at the expected compile error on line 1, ${OK.length} programs compile and run` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p21-removed-words');
