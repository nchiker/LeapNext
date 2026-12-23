// P2.3 (plan review M1) t2:p23-reserved-pins: replaces t2:p21-excused-pins. The pins of every case that expected_diffs.json excuses because a word became reserved (NOT YET, ce 72) or was
// already a package word of P2.1 (ce 2, 32, 64). tools/p23-reserved-cases.json is the ONE source of pins (it supersedes tools/p21-package-cases.json for pins); tools/gen-expected-diffs.mjs
// writes it and refuses unless each pin equals this file's rule on the program text AND the case, run on LeapNext without packages, stops at the pin.
// THE RULE (`pinRule`, exported for the generator): the pin is the EARLIEST error of the program: the first line that has one, and in it the first of
//   - at a statement start (line start, after `:`, after THEN or ELSE): ULAPLUS = ce 2, LPRINT = ce 32, LLIST = ce 64 (P2.1's words, unchanged);
//   - a reserved keyword row (NY), as a whole word not followed by `$`, anywhere: ce 72;
//   - a reserved numeric function row (NY) as a factor (not at a statement start, not right after FOR NEXT INPUT DIM PROC CALL DEF), or a reserved string function (FLINE) written with `$`
//     and not at a statement start: ce 72 (the call site's own result-type test decides, plan review M2);
//   outside strings and after REM (REM at a statement start ends the line). The line number is 0-based, the index of the program line.
// Shapes not modelled give { refuse } (the unit and the generator stop): see pinRule's header and SHAPES.
// stays_equal: cases that mention a reserved word, or an old word that already gave the same error in the baseline, and are unchanged: the rule must not give ce 72 for them.
// A case the rule cannot decide is listed in the pins file under `explicit` with a one-line reason (empty at P2.3); the unit then takes that pin and the reason instead.
// Lifetime: each part that builds a word clears its NY row in tools/names.json, re-runs tools/make-names.mjs and tools/gen-expected-diffs.mjs; the cases of that word leave this file by the generator.
import { pathToFileURL } from 'node:url';
import { makeEnv, runCase, parseSyms, SYM_FILES, glyphPath } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

const MSG = { 2: 'SYNTAX ERROR 2', 32: 'SYNTAX ERROR 32', 64: 'UNEXPECTED', 72: 'NOTYET' };
const OLD = { ULAPLUS: 2, LPRINT: 32, LLIST: 64 };
const TARGET_AFTER = new Set(['FOR', 'NEXT', 'INPUT', 'DIM', 'PROC', 'CALL', 'DEF', 'FN']);   // FN: `DEF FN exp(x)` and `FN exp(3)` (P2.3 code review L3)

// words: the rows of tools/names.json. Returns { ce, line, word } or null, or { refuse } for a shape the rule does not model (P2.3 code review L3): the generator and the unit then stop.
// The shapes: a name ends at `_` (`frame_x` is `frame`, ce 72; any later pin on a line with a `_` is refused, `my_frame` is a lexer error 2); in an INPUT statement a function word after `;` is a
// target (compiles), any other one is refused; in a DIM statement a function word inside the size list is refused (`DIM a(KEY(1))` is ce 34).
export function pinRule(lines, words) {
  const kw = new Set(words.filter((r) => r.cls === 'KW' && r.ny).map((r) => r.name)), fnNum = new Set(words.filter((r) => r.cls === 'FN' && r.ny && !(r.argtype & 0x80)).map((r) => r.name));
  const fnStr = new Set(words.filter((r) => r.cls === 'FN' && r.ny && (r.argtype & 0x80)).map((r) => r.name));
  for (let n = 0; n < lines.length; n++) {
    const s = lines[n]; let i = 0, start = true, prev = '', head = '', blocked = null;
    const hit = (ce, w, fn) => {
      if (fn && (head === 'INPUT' || head === 'DIM')) return { refuse: `line ${n}: ${w} inside ${head} (not modelled)` };
      return blocked ? { refuse: `line ${n}: ${w} after ${blocked}` } : { ce, line: n, word: w };
    };
    while (i < s.length) {
      const ch = s[i];
      if (ch === '"') { i++; while (i < s.length && s[i] !== '"') i++; i++; start = false; prev = ''; continue; }
      if (ch === ':') { start = true; prev = ''; head = ''; i++; continue; }
      if (ch === ';' && head === 'INPUT') { prev = 'INPUT'; i++; continue; }
      if (ch === '_') { blocked ??= 'a `_` (lexer error 2)'; start = false; prev = ''; i++; continue; }
      if (/[A-Za-z]/.test(ch)) {
        let j = i + 1; while (j < s.length && /[A-Za-z0-9]/.test(s[j])) j++;
        const w = s.slice(i, j).toUpperCase(), dollar = s[j] === '$';
        if (start && w === 'REM') break;
        if (start) head = w;
        if (!dollar) {
          if (start && OLD[w]) return hit(OLD[w], w, false);
          if (kw.has(w)) return hit(72, w, false);
          if (fnNum.has(w) && !start && !TARGET_AFTER.has(prev)) return hit(72, w, true);
        } else if (fnStr.has(w) && !start && !TARGET_AFTER.has(prev)) return hit(72, w, true);
        start = w === 'THEN' || w === 'ELSE'; if (start) head = ''; prev = w; i = j + (dollar ? 1 : 0); continue;
      }
      if (ch !== ' ') { start = false; prev = ''; }
      i++;
    }
  }
  return null;
}

// P2.3 code review L3: the shapes above, checked against the rule itself (no machine). Each row: program lines, then the expected rule result.
const SHAPES = [
  [['DEF FN exp(x) = x*2', 'PRINT FN exp(3)'], null], [['play_x = 1'], { ce: 72, line: 0, word: 'PLAY' }], [['my_play = 1'], { refuse: 1 }], [['INPUT "a"; key'], null],
  [['INPUT a, key'], { refuse: 1 }], [['DIM a(KEY(1))'], { refuse: 1 }], [['PRINT 1', 'x = KEY(1)'], { ce: 72, line: 1, word: 'KEY' }], [['PLAY 1,1,1'], { ce: 72, line: 0, word: 'PLAY' }],
  [['a_b = 1', 'PRINT 2'], null], [['PRINT 1', 'LPRINT 2', 'PLAY 1,1,1'], { ce: 32, line: 1, word: 'LPRINT' }],
];
export function shapeProblems(words0) {
  const out = [];
  // P10.3: KEY is built (no function word is reserved any more); the shapes below that model a reserved function word use a synthetic row for it
  const fn = words0.some((r) => r.cls === 'FN' && r.ny && r.name === 'KEY') ? words0 : [...words0, { name: 'KEY', cls: 'FN', ny: true, argtype: 0 }];
  // P12.4: PLAY is built, no keyword is reserved either; the shapes use a synthetic NY row for it too
  const words = fn.some((r) => r.cls === 'KW' && r.ny && r.name === 'PLAY') ? fn : [...fn, { name: 'PLAY', cls: 'KW', ny: true }];
  for (const [lines, want] of SHAPES) {
    const got = pinRule(lines, words), ok = want === null ? got === null : want.refuse ? !!got?.refuse : JSON.stringify(got) === JSON.stringify(want);
    if (!ok) out.push(`pinRule ${JSON.stringify(lines)}: ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
  }
  return out;
}

export default async function run(ctx) {
  const txt = (p) => Buffer.from(ctx.file(p)).toString('utf8');
  const listed = JSON.parse(txt('tools/p23-reserved-cases.json')), words = JSON.parse(txt('tools/names.json')).rows;
  const sym = (n) => { try { return ctx.sym('build-exrom', n); } catch { return ctx.sym('build-home', n); } };
  const msgNames = new Map();
  for (const n of parseSyms(SYM_FILES.map((f) => txt(f))).order) if (n.startsWith('V2_MSG_')) { try { msgNames.set(sym(n), n.slice(7)); } catch { /* left in P2.1 */ } }
  msgNames.set(sym('V2_MSG_NOTYET'), 'NOTYET');
  const glyphFile = glyphPath(JSON.parse(txt('out/baseline/meta.json')).images.key);
  const env = makeEnv({ read: (p) => ctx.file(p), newMachine: () => ctx.machine('full', { images: 'build' }), glyphFile, symbols: { sym, msgNames } });
  const problems = [...shapeProblems(words)];
  for (const id of listed.ids) {
    const [set, ...r] = id.split(':'), kase = ctx.case(set, r.join(':')), pin = listed.pins[id], ru = pinRule(kase.lines, words), ex = listed.explicit?.[id];
    if (!pin) { problems.push(`${id}: no pin`); continue; }
    if (ex) { if (!ex.why) problems.push(`${id}: an explicit pin has no reason`); }
    else if (!ru || ru.refuse || pin.ce !== ru.ce || pin.line !== ru.line) { problems.push(`${id}: the pin ${JSON.stringify({ ce: pin.ce, line: pin.line })} does not agree with the program text (rule: ${JSON.stringify(ru)})`); continue; }
    const res = runCase(env, { ...kase, packages: [] }, 'run'), c = res.t3c, t = res.t3r;
    const bad = [c.stop !== 'message' && `stop ${c.stop}`, c.ce !== pin.ce && `t3c ce ${c.ce}`, c.line !== pin.line && `t3c line ${c.line}`, t.status !== 'OK' && `status ${t.status}`, t.ce !== pin.ce && `t3r ce ${t.ce}`,
      t.ve !== 0 && `ve ${t.ve}`, t.msg !== (MSG[pin.ce] ?? '?') && `msg ${t.msg}`, t.line !== pin.line && `t3r line ${t.line}`].filter(Boolean);
    if (bad.length) problems.push(`${id}: ${bad.join(', ')}`);
  }
  for (const id of listed.stays_equal) {   // programs that mention a reserved word but are untouched: the rule must agree (they compile as before)
    const [set, ...r] = id.split(':'), ru = pinRule(ctx.case(set, r.join(':')).lines, words);
    if (ru?.refuse) problems.push(`${id}: the rule refuses (${ru.refuse})`);
    else if (ru && ru.ce === 72) problems.push(`${id}: listed as unchanged, but the rule gives ${JSON.stringify(ru)}`);   // an old word (LPRINT...) with the same error as the baseline's is fine
  }
  const n = (ce) => Object.values(listed.pins).filter((p) => p.ce === ce).length;
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') + (problems.length > 3 ? ` (+${problems.length - 3} more)` : '') : `${listed.ids.length} excused cases: each stops at the pinned compile error and line, equal to the rule on the program text (ce 72 x${n(72)}, 2 x${n(2)}, 32 x${n(32)}, 64 x${n(64)}); ${listed.stays_equal.length} cases mention a reserved word and stay equal` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p23-reserved-pins');
