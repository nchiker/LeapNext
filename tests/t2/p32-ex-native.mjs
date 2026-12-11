// P3.2 t2:p32-ex-native: the `keys` examples (and editing cases) that use arrows or DELETE, rerun with REAL native key presses: for each such key the native key is held for 3 frame interrupts, released,
// and the editor takes the code the interrupt latched (the other keys are injected at IO_READ_KEY as in t2:p32-ex-*). The screen must equal the recorded oracle exactly, so the native path gives the same
// result as the injected code. The unit also checks that real native presses were made (at least one per key kind: LEFT, RIGHT, UP, DOWN and DELETE).
import { pathToFileURL } from 'node:url';
import { recordedExamples, runExample, lnEnv, compareRecords, describeDiffs, caseLines, nativeDeliver } from '../lib/manual-ex.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const file = recordedExamples(ctx), bad = [], used = new Set(), done = [];
  const NATIVE = new Set([1, 2, 3, 4, 8]);
  const ids = [...Object.keys(file.examples).filter((id) => file.inputs[id].kind === 'keys' && file.inputs[id].keycodes.some((k) => NATIVE.has(k))).map((id) => ['examples', id]),
    ...['edit-insert', 'edit-delete', 'edit-delline', 'edit-updown', 'edit-leftright', 'edit-enter-mid', 'edit-long-up'].map((id) => ['cases', id])];
  let presses = 0;
  for (const [set, id] of ids) {
    const ex = file.inputs[id], env = lnEnv(ctx);
    const got = runExample(env, ex, { native: (m, code, e) => { const ok = nativeDeliver(m, code, e); if (ok) { presses++; used.add(code); } return ok; } });
    const { diffs, excused } = compareRecords(file[set][id], got, { lines: caseLines(ex) });
    if (diffs.length) bad.push(`${id}: ${describeDiffs(diffs)}`); else if (excused.length) bad.push(`${id}: ${excused.length} excused field(s), none allowed`); else done.push(id);
  }
  for (const k of NATIVE) if (!used.has(k)) bad.push(`no native press of code ${k} was made`);
  if (presses < 20) bad.push(`only ${presses} native presses`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : `${done.length} cases with ${presses} real native presses (codes ${[...used].sort().join(',')}) equal the recorded oracle` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p32-ex-native');
