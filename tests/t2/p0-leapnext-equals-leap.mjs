// P0.5: LeapNext's build equals Leap's release images: out/build/leapnext-0.rom and -1.rom against the pinned leap-0.rom and
// leap-1.rom. Retired at P1.1 (the first ROM change) by a recorded note. Builds no machine: the files are declared with ctx.noMachine.
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const built = ctx.images('build'), leap = ctx.images('leap');
  ctx.noMachine([built, leap]);
  const sha = (b) => createHash('sha256').update(b).digest('hex');
  const home = Buffer.compare(built.home, leap.home) === 0, ex = Buffer.compare(built.ex, leap.ex) === 0;
  return { pass: home && ex, detail: `HOME ${home ? 'equal' : 'DIFFERS'} (${sha(built.home).slice(0, 12)}), EXROM ${ex ? 'equal' : 'DIFFERS'} (${sha(built.ex).slice(0, 12)})` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p0-leapnext-equals-leap');
