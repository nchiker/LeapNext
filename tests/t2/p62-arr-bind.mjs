// P6.2 t2:p62-arr-bind (plan review H1): the bank-0 walkers (ARR_B_BIND, its check, ARR_B_FIND) read the symbol records from the compile space. The array's record sits in the SECOND compile bank
// (700 labels first fill bank 255, claim 254); every step is compared with the control whose records are all in bank 255 (same program, no padding): RUN binds a stored array, a session DIM of another
// shape gives the bind message and the undo, CLEAR in a program rebinds, SAVE ... ARRAY after a RUN saves the live array.
import { pathToFileURL } from 'node:url';
import { session, int, lna } from '../lib/p53.mjs';
import { labels, cs } from '../lib/p62.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const body = ['DIM k(3)', 'k(0) = k(0) + 10', 'PRINT "v "; k(0); " "; k(2)', 'CLEAR', 'PRINT "c "; k(0)', 'END'];
  const steps = (pad) => {
    const s = session(ctx, { files: { 'K.ARR': lna(2, [3], 5, [int(1), int(2), int(3)]), 'M.ARR': lna(2, [2, 2], 5, [int(1), int(2), int(3), int(4)]) } }), { F, out, run: go, byte, m, S } = s, got = [];
    if (F.cmd('LOAD "K" ARRAY k') !== 'LOADED' || F.cmd('LOAD "M" ARRAY m') !== 'LOADED') bad.push('LOAD K or M failed');
    F.setProgram([...labels(pad), ...body]);
    got.push(go().join('|'));
    const c = cs(m, S);
    got.push(go().join('|'));
    got.push(F.cmd(':DIM m(5)'));        // another shape: the bind message and the undo
    got.push(out(':PRINT k(0)').at(-1));
    got.push(F.cmd('SAVE "c:out" ARRAY k'));
    got.push(Buffer.from(s.d.get('OUT.ARR') ?? s.d.get('out.arr') ?? s.d.get(s.d.names().find((n) => /^out/i.test(n)) ?? '') ?? []).toString('hex'));
    const why = s.check(); if (why.length) bad.push(`pad ${pad}: ${why[0]}`);
    return { got, c };
  };
  const ctl = steps(0), pad = steps(700);
  if (ctl.c.csp !== 0) bad.push(`control holds ${ctl.c.csp} claimed compile banks`);
  if (pad.c.csp < 1 || pad.c.endL >= 255) bad.push(`padded program: ${pad.c.csp} claimed banks, the log ends in bank ${pad.c.endL} (want the second bank)`);
  ctl.got.forEach((g, i) => { if (g !== pad.got[i]) bad.push(`step ${i}: control "${g.slice(0, 80)}" vs padded "${pad.got[i].slice(0, 80)}"`); });
  if (!/v 11 3/.test(ctl.got[0]) || !/v 21 3/.test(ctl.got[1])) bad.push(`control RUN printed "${ctl.got[0]}" (want v 11 3 then v 21 3: the stored array bound)`);
  if (/SYNTAX ERROR 38/.test(ctl.got[2]) || !ctl.got[2]) bad.push(`the session DIM of another shape gave "${ctl.got[2]}", not the bind message`);
  if (ctl.got[5].length < 20) bad.push('control SAVE ARRAY wrote no file');
  // H1 (code review): an undone DIM leaves its records beyond SYM_END_V (the undo no longer writes the terminator): the bank-0 walker is bounded by SYM_END_V, so SAVE ... ARRAY of the undone name finds nothing.
  const undone = (pad) => {
    const s = session(ctx, {}), { F } = s, r = [];
    F.setProgram([...labels(pad), 'DIM a(3)', 'a(1) = 7', 'DIM b$(2, 4)', 'b$(1) = "WXYZ"', 'PRINT a(1); b$(1)', 'END']);
    s.run();
    const files = () => s.d.names().map((n) => String(n).toLowerCase()).sort().join(',');
    const f0 = files();
    r.push(F.cmd(':DIM z(4): PRINT )'));
    r.push(F.cmd('SAVE "c:zz" ARRAY z'));
    r.push(files() === f0 ? 'nofile' : 'FILE:' + files());
    r.push(F.cmd(':DIM y$(2, 3): PRINT )'));
    r.push(F.cmd('SAVE "c:zy" ARRAY y$'));
    r.push(files() === f0 ? 'nofile' : 'FILE:' + files());
    r.push(F.cmd('SAVE "c:aa" ARRAY a'));
    r.push(String(s.d.names().some((n) => /^aa/i.test(String(n)))));
    const why = s.check(); if (why.length) bad.push(`undone pad ${pad}: ${why[0]}`);
    return r;
  };
  const u0 = undone(0), u1 = undone(700);
  [u0, u1].forEach((r, i) => {
    const t = i ? 'padded' : 'control';
    if (!/NOT DIMD/i.test(r[1]) || r[2] !== 'nofile') bad.push(`H1 ${t}: SAVE ARRAY z after an undone numeric DIM gave "${r[1]}" ${r[2]} (want ARRAY NOT DIMD, no file)`);
    if (!/NOT DIMD/i.test(r[4]) || r[5] !== 'nofile') bad.push(`H1 ${t}: SAVE ARRAY y$ after an undone string DIM gave "${r[4]}" ${r[5]} (want ARRAY NOT DIMD, no file)`);
    if (!/SAVED/i.test(r[6]) || r[7] !== 'true') bad.push(`H1 ${t}: a live array no longer saves: "${r[6]}" ${r[7]}`);
  });
  if (u0.join('|') !== u1.join('|')) bad.push(`H1: control ${u0.join('|').slice(0, 90)} vs padded ${u1.join('|').slice(0, 90)}`);
  notes.push(`H1: after an undone DIM (numeric, string) SAVE ... ARRAY gives "${u0[1]}" and writes no file; a live array still saves; control equals padded`);
  notes.push(`records of the array in bank ${pad.c.endL} (${pad.c.csp} claimed): RUN, the session shape message and undo, CLEAR and SAVE ... ARRAY equal the control's (session message "${ctl.got[2]}")`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p62-arr-bind');
