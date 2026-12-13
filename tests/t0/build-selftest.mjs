// P0.5: node tools/build.mjs --selftest: every planted fault fails its own T0 check only. Builds no machine, so it declares the
// files it depends on with ctx.noMachine (a change to any of them reruns it).
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';

// Every file the build-selftest reads: the build outputs, tools, and EVERY bank listing build.json names (the real-build control loads them all) [N9]. P2.1 (code review finding 1): also tools/removed-symbols.json and the EXROM listing and symbols (loadBuild reads them for the `removed` gate and its plants); Leap's two .sym files are under vendor/, which PINS.json covers.
export const declaredFiles = (buildJson) => ['tools/build.mjs', 'tools/t0.mjs', 'tools/watched-addresses.json', 'tools/removed-symbols.json', 'tools/p44-closure.mjs', 'out/build/v2_bank3.inc', 'out/build/build.json', 'out/build/home.lst', 'out/build/home.sym', 'out/build/exrom.lst', 'out/build/exrom.sym',
  'out/build/leapnext-0.rom', 'out/build/leapnext-1.rom', 'out/build/leapnext-banks.bin', ...buildJson.banks.flatMap((b) => [`out/build/banks/${b.index}/bank.lst`, `out/build/banks/${b.index}/bank.sym`])];

export default async function run(ctx) {
  ctx.noMachine(declaredFiles(JSON.parse(new TextDecoder().decode(ctx.file('out/build/build.json')))));
  const r = spawnSync('node', ['tools/build.mjs', '--selftest'], { cwd: fileURLToPath(new URL('../../', import.meta.url)), encoding: 'utf8' });
  const lines = (r.stdout + r.stderr).trim().split('\n');
  for (const l of lines) ctx.log(l);
  const fails = lines.filter((l) => l.startsWith('FAIL')).length, passes = lines.filter((l) => l.startsWith('PASS')).length;
  return { pass: r.status === 0 && fails === 0, detail: `${passes} checks passed, ${fails} failed; ${lines[lines.length - 1]}` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't0:build-selftest');
