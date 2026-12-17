// P6.2b t1:p62b-frames (docs/parts/P6.2b.md 3.4, 6.2; review M1, S2, S9): a wide loop is a PAIR of ordinary 12-B T_FOR frames (U = [T_FOR][$FF][limit][step], L = [T_FOR][$FE][lo][h][spare]), so every narrow walker
// (VM_FIND_FOR, VM_CS_UNWIND, OP_FOR_POP, VM_PARAM_SAVE_POP, the P6.4 cut walk) is byte-for-byte the stage-A code. Each program below runs with its loop variable at a wide id and again with the same name
// at a narrow id; the screens must be equal: (1) the M1 case: narrow `FOR i = 1 TO n`, a wide `FOR w`, `n = n + 1 : GOTO` back to the FOR i line (a narrow re-entry over a leaked pair, changed limit); (2) the lo alias:
// narrow i id 5 and wide w id 261 (lo 5 both): NEXT i never matches the pair and NEXT w never matches i; (3) EXIT FOR inside a wide loop; (4) CLEAR inside a wide loop (the NEXT then fails as the narrow one does);
// (5) steps, down steps and a limit changed in the loop; (6) a PROC with a wide loop round a recursive call (40 and 1,500 deep: the 1,500 spills and refills the pairs); (7) after the run the control stack is empty.
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  // five names, then i (id 5), then `gap` fillers, then w (id 261 when gap = 251; id 6 when gap = 0)
  const prog = (body, gap) => [...Array.from({ length: 5 }, (_, i) => `a${i} = ${i}`), 'i = 0', ...Array.from({ length: gap }, (_, i) => `f${i} = 0`), 'w = 0', 'n = 1: c = 0', ...body];
  const rows = (lines, imm = []) => {
    const s = session(ctx); s.F.setProgram(lines); const r = s.run();
    return `${s.byte('COMPILE_ERROR_CODE')}/${s.byte('VM_ERROR_CODE')}/${r.join('|').replace(/LINE \d+/g, 'LINE n')}${imm.map((l) => '#' + s.out(l).join(',')).join('')}`;
  };
  const twin = (what, body, imm = []) => {
    const a = rows(prog(body, 251), imm), b = rows(prog(body, 0), imm);
    if (a !== b) bad.push(`${what}: wide "${a.slice(0, 80)}" narrow "${b.slice(0, 80)}"`);
    if (b.length < 6) bad.push(`${what}: the narrow twin printed nothing: "${b}"`);
    return b;
  };
  twin('M1: re-entry over a leaked pair', ['again:', 'FOR i = 1 TO n', 'FOR w = 1 TO 2', 'c = c + 1', 'IF c < 5 THEN', 'n = n + 1', 'GOTO again', 'ENDIF', 'NEXT w', 'NEXT i', 'PRINT n; " "; c; " "; i; " "; w', 'END']);
  twin('lo alias (narrow 5, wide 261)', ['FOR i = 1 TO 3', 'FOR w = 1 TO 2', 'PRINT i * 10 + w;', 'NEXT w', 'NEXT i', 'PRINT', 'END']);
  twin('lo alias, wide outside', ['FOR w = 1 TO 3', 'FOR i = 1 TO 2', 'PRINT w * 10 + i;', 'NEXT i', 'NEXT w', 'PRINT', 'END']);
  twin('EXIT FOR in a wide loop', ['FOR w = 1 TO 9', 'IF w = 4 THEN', 'EXIT FOR', 'ENDIF', 'NEXT w', 'PRINT w', 'FOR i = 1 TO 2', 'NEXT i', 'PRINT i', 'END']);
  twin('CLEAR in a wide loop', ['FOR w = 1 TO 3', 'PRINT w;', 'CLEAR', 'NEXT w', 'END'], [':PRINT 6 * 7']);
  twin('step and down step', ['FOR w = 10 TO 1 STEP -3', 'PRINT w;', 'NEXT w', 'FOR w = 1 TO 2 STEP 0.5', 'PRINT w;', 'NEXT w', 'END']);
  twin('limit changed in the loop', ['FOR w = 1 TO 3', 'PRINT w;', 'n = 9', 'NEXT w', 'FOR i = 1 TO n', 'c = c + i', 'NEXT i', 'PRINT c', 'END']);
  for (const d of [40, 1500]) twin(`PROC with a wide loop round a recursive call, ${d} deep`, [`CALL r(${d})`, 'PRINT c', 'END', 'PROC r(m):', 'IF m > 0 THEN', 'FOR w = 1 TO 1', 'CALL r(m - 1)', 'NEXT w', 'c = c + 1', 'ENDIF', 'ENDP']);
  // the stack is empty after a run that ended with leaked pairs (EXIT FOR / GOTO out of a wide loop, then END)
  { const s = session(ctx); s.F.setProgram(prog(['again:', 'FOR w = 1 TO 2', 'c = c + 1', 'IF c < 3 THEN', 'GOTO again', 'ENDIF', 'NEXT w', 'END'], 251)); s.run();
    const out = s.out(':FOR w = 1 TO 2: PRINT w;: NEXT w').join('');
    if (!/12/.test(out)) bad.push(`an immediate wide loop after leaked pairs printed "${out}"`); }
  notes.push('M1 re-entry, lo alias both ways, EXIT FOR, CLEAR, steps, a changed limit and recursive wide loops at 40 and 1,500 levels equal their narrow twins');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p62b-frames');
