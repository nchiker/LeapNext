// P5.4 t2:p54-strarr-oob (docs/parts/P5.4.md 8): corpus mem.strarr_oob_end and _neg: a store past the end or below zero is error 10; the other elements and the data after the array are unchanged (the corpus `post` check, lost with Leap's memory model).
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [];
  for (const [id, prog, show] of [['end', ['DIM n$(2,4)', 'DIM t$(1,6)', 't$(0) = "tail"', 'n$(0) = "ab"', 'n$(2) = "XYZ"'], ['ab', 'tail']], ['neg', ['DIM t$(1,6)', 'DIM n$(2,4)', 't$(0) = "tail"', 'n$(1) = "cd"', 'n$(-1) = "XYZ"'], ['cd', 'tail']]]) {
    const s = session(ctx), { F, out, run: runP, byte } = s;
    F.setProgram(prog);
    const rows = runP();
    if (byte('VM_ERROR_CODE') !== 10) bad.push(`${id}: error ${byte('VM_ERROR_CODE')}`);
    const r = out(`:PRINT ${id === 'end' ? 'n$(0)' : 'n$(1)'}; " "; t$(0); " "; LEN(n$(1 - ${id === 'end' ? 1 : 0}))`);
    if (!r.some((x) => x.startsWith(`${show[0]} ${show[1]}`))) bad.push(`${id}: after the error ${JSON.stringify(r.slice(-2))} ${JSON.stringify(rows.slice(-1))}`);
    
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'a store past either end is error 10 and the other elements and the next array are unchanged' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p54-strarr-oob');
