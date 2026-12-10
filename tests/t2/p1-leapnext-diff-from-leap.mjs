// P1.1: LeapNext's HOME differs from Leap's release HOME only where the shim is (replaces p0-leapnext-equals-leap, which would now fail by design).
// Pass: every differing HOME byte lies in $0002-$0003 or SHIM_START..SHIM_END; those ranges equal the listing's bytes; Leap had $FF in SHIM_START..SHIM_END;
// $0000 = F3, $0001 = C3, $0002-$0003 = SHIM_START; EXROM equal; every Leap symbol has the same value in the build (the build adds only SHIM_* names).
// No count of differing bytes is tested. Builds no machine: the files are declared with ctx.noMachine.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const built = ctx.images('build'), leap = ctx.images('leap');
  ctx.noMachine([built, leap]);
  const start = ctx.sym('build-home', 'SHIM_START'), end = ctx.sym('build-home', 'SHIM_END');
  const problems = [], diff = [];
  if (built.home.length !== leap.home.length) problems.push(`HOME lengths ${built.home.length} and ${leap.home.length}`);
  for (let i = 0; i < Math.min(built.home.length, leap.home.length); i++) if (built.home[i] !== leap.home[i]) diff.push(i);
  const outside = diff.filter((i) => !(i === 2 || i === 3 || (i >= start && i <= end)));
  if (outside.length) problems.push(`${outside.length} HOME byte(s) differ outside $0002-$0003 and the shim, first at $${outside[0].toString(16)}`);
  if (built.home[0] !== 0xF3 || built.home[1] !== 0xC3 || (built.home[2] | (built.home[3] << 8)) !== start) problems.push('HOME does not start DI; JP SHIM_START');
  for (let i = start; i <= end; i++) if (leap.home[i] !== 0xFF) { problems.push(`Leap's byte at $${i.toString(16)} is not $FF (the shim overlays something)`); break; }
  // the shim's bytes against the listing: every listed address in the range, bytes as the assembler wrote them
  const lst = new TextDecoder().decode(ctx.file('out/build/home.lst'));
  let listed = 0;
  for (const line of lst.split('\n')) {
    const m = /^ *\d+\+* *([0-9A-F]{4}) ((?:[0-9A-F]{2}(?: |$)){1,4})/.exec(line);
    if (!m) continue;
    const addr = parseInt(m[1], 16);
    if (addr < start || addr > end) continue;
    const bytes = m[2].trim().split(/\s+/).map((x) => parseInt(x, 16));
    bytes.forEach((b, k) => { listed++; if (built.home[addr + k] !== b) problems.push(`$${(addr + k).toString(16)}: image ${built.home[addr + k].toString(16)}, listing ${b.toString(16)}`); });
  }
  if (listed !== end - start + 1) problems.push(`the listing gives ${listed} bytes for the ${end - start + 1}-byte shim`);
  const ex = Buffer.compare(built.ex, leap.ex) === 0;
  if (!ex) problems.push('EXROM differs from Leap\'s');
  // symbols: Leap's names (exrom.sym first, then test_basic.sym, as the baseline reads them) against the build's
  const L = ctx.syms('exrom', 'home'), B = ctx.syms('build-exrom', 'build-home');
  const wrong = [...L].filter(([n, v]) => B.get(n) !== v), extra = [...B.keys()].filter((n) => !L.has(n) && !n.startsWith('SHIM_'));
  if (wrong.length) problems.push(`${wrong.length} Leap symbol(s) differ or are missing in the build, e.g. ${wrong[0][0]}`);
  if (extra.length) problems.push(`${extra.length} symbol(s) added besides SHIM_*, e.g. ${extra[0]}`);
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') : `${diff.length} HOME bytes differ, all in $0002-$0003 or the shim $${start.toString(16)}-$${end.toString(16)} (${end - start + 1} B, equal to the listing); EXROM equal; ${L.size} Leap symbols equal` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p1-leapnext-diff-from-leap');
