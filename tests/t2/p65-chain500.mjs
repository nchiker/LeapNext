// P6.5 t2:p65-chain500 (docs/parts/P6.5.md section 2, RUNBOOK 12.5): a block IF with 500 ELSEIF arms (each arm is a loop pass of COMPILE_IF_BLOCK; no level, no stack) compiles and runs: a FOR loop visits
// x = 0 to 500 and every arm k adds k to s and 1 to c; the ELSE counts the one x with no arm. The program is over 8 KB of bytecode, so the chain's slots cross a code-bank edge (T3c's codeBanks >= 2).
// Variants: with ELSE (s = 124,750, c = 500, e = 1), without ELSE (c = 500), and the last arm taken alone (x = 499 only). The sum prints as a float today; the number display of P6.5 part c trims it (both forms accepted).
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

const chain = (withElse) => {
  const l = ['s = 0', 'c = 0', 'e = 0', 'FOR x = 0 TO 500', 'IF x = 0 THEN', 's = s + 0 : c = c + 1'];
  for (let k = 1; k < 500; k++) l.push(`ELSEIF x = ${k} THEN`, `s = s + ${k} : c = c + 1`);
  if (withElse) l.push('ELSE', 'e = e + 1');
  l.push('ENDIF', 'NEXT x', 'PRINT s', 'PRINT c', 'PRINT e');
  return l;
};
const last = () => { const l = chain(true); l[3] = 'FOR x = 499 TO 499'; return l; };
const num = (t) => /^-?\d+(\.0+)?$/.test(t) ? Number(t) : NaN;

export default async function run(ctx) {
  const env = ctxEnv(ctx), bad = [], notes = [], one = (lines, mode = 'run') => runCase(env, { set: 'p65', id: 'x', lines, keys: [], maxi: 400_000_000, packages: [], tags: [] }, mode);
  for (const [name, lines, want] of [['500 arms and ELSE', chain(true), [124750, 500, 1]], ['500 arms, no ELSE', chain(false), [124750, 500, 0]], ['last arm alone', last(), [499, 1, 0]]]) {
    const r = one(lines), rows = (r.t3r.rows ?? []).map((x) => String(x).trim()).filter(Boolean).map(num);
    if (r.t3c.ce !== 0 || r.t3r.ce !== 0 || r.t3r.ve !== 0) { bad.push(`${name}: ce ${r.t3c.ce} ve ${r.t3r.ve} line ${r.t3c.line}`); continue; }
    if (r.t3c.codeBanks < 2) bad.push(`${name}: ${r.t3c.codeBanks} code bank (the chain does not cross a bank edge)`);
    if (JSON.stringify(rows) !== JSON.stringify(want)) bad.push(`${name}: shows ${JSON.stringify(rows)}, wanted ${JSON.stringify(want)}`);
    else notes.push(`${name}: ${r.t3c.codeBanks} code banks, prints ${want.join('/')}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p65-chain500');
