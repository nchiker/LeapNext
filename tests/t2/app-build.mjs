// t2:app-build (docs/parts/APP.md 1): the app set builds where there is no out/build/ (tools/build.mjs --app-alone: a copy of the sources under
// out/app-alone/), and the images equal out/app/build/. (The listings cannot show which include file was read: sjasmplus writes base names.)
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const IMAGES = ['leapnext-0.rom', 'leapnext-1.rom', 'leapnext-banks.bin'];
export default async function run(ctx) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const r = spawnSync(process.execPath, ['tools/build.mjs', '--app-alone'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) return { pass: false, detail: `build --app-alone exit ${r.status}: ${(r.stdout + r.stderr).trim().split('\n').slice(-4).join(' | ')}` };
  const bad = [];
  for (const n of IMAGES) {
    const a = ctx.file('out/app/build/' + n), b = ctx.file('out/app-alone/out/app/build/' + n);
    ctx.noMachine(['out/app/build/' + n, 'out/app-alone/out/app/build/' + n]);
    if (!Buffer.from(a).equals(Buffer.from(b))) bad.push(`${n} differs`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.join('; ') : 'the app set alone (no out/build): T0 green, images equal out/app/build' };
}
