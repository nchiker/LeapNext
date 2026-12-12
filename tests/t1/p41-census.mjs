// P4.1 t1:p41-census: the census is complete. `node tools/census.mjs --check` passes (every definition of the 16 includes and of every assembled source is in the output with a class,
// every RAM cell with a size, no overlap in fixed RAM; the source scan and the assembler's listings and symbol files agree name by name) and `node tools/census.mjs --selftest` passes (each planted
// failure fails, each control passes; ATTR_ADDR 768 B 1K-aligned and F5_TCH 384 B at $F5C0 are controls). It checks invariants, not today's spare figure (that is in docs/CENSUS.md and changes at P4.2).
// Like t0:build-selftest it runs a tool (LINT_EXEMPT in tests/lib/units.mjs) and declares every file the tool reads with ctx.noMachine, so a change to a source, a listing or the tool reruns it [plan review H1].
// The file list comes from the tool itself (`--inputs`): the sources the listings open, the 16 includes, the listings and symbol files, the tool and its two data files.
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const run = (args) => spawnSync('node', ['tools/census.mjs', ...args], { cwd: ROOT, encoding: 'utf8' });

export default async function run1(ctx) {
  const inputs = run(['--inputs']);
  if (inputs.status !== 0) return { pass: false, detail: `census --inputs failed: ${(inputs.stderr || inputs.stdout).trim().split('\n').slice(-2).join(' | ')}` };
  ctx.noMachine(inputs.stdout.trim().split('\n'));
  const check = run(['--check', '--all']), selftest = run(['--selftest']);
  for (const l of (check.stdout + check.stderr + selftest.stdout + selftest.stderr).trim().split('\n')) ctx.log(l);
  const last = (r) => (r.stdout + r.stderr).trim().split('\n').slice(-1)[0];
  const head = check.stdout.trim().split('\n')[0];
  return { pass: check.status === 0 && selftest.status === 0, detail: `${head}; ${check.status === 0 ? 'check PASS' : 'check FAIL: ' + last(check)}; selftest: ${last(selftest)}` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run1, 't1:p41-census');
