// P3.2 t2:p32-decoder (plan review finding 4): the ONE decoder of the `keys` examples (tests/lib/t3.mjs leapScreenBold, Leap's screen_rows_bold) pinned on a constructed screen: a plain letter, a bold
// keyword cell (each byte b read as b | b >> 1), an inverted cell (bytes 255 - b: a lower-case letter) and an unknown cell (`~`); the glyph table is Leap's. Builds no machine.
import { pathToFileURL } from 'node:url';
import { lnEnv } from '../lib/manual-ex.mjs';
import { leapScreenBold, leapScreen } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const env = lnEnv(ctx, { newMachine: () => { throw new Error('no machine'); } });
  ctx.noMachine(['out/baseline/meta.json']);
  const cell = (ch) => { const k = [...env.glyphs].find(([, c]) => c === ch); return Uint8Array.from(Buffer.from(k[0], 'hex')); };
  const scr = new Uint8Array(6912), put = (row, col, bytes) => { const y0 = row * 8, base = ((y0 & 0xC0) << 5) | ((y0 & 0x38) << 2) | col; bytes.forEach((b, k) => { scr[base + 0x100 * k] = b; }); };
  const P = cell('P');
  put(0, 0, P); put(0, 1, P.map((b) => b | (b >> 1))); put(0, 2, P.map((b) => 255 - b)); put(0, 3, Uint8Array.from([0x55, 0xAA, 0x55, 0xAA, 0x55, 0xAA, 0x55, 0xAA])); put(0, 4, cell('5').map((b) => 255 - b));
  const bad = [], got = leapScreenBold(env.glyphs, scr)[0], plain = leapScreen(env.glyphs, scr)[0];
  if (got !== 'PPp~5') bad.push(`bold decoder gave ${JSON.stringify(got)}, wanted "PPp~5" (plain, bold, inverse letter in lower case, unknown ~, inverse digit)`);
  if (plain.slice(0, 5) === 'PPp~5' || plain[1] !== '~') bad.push(`the plain decoder must leave a bold cell as ~ (it has no bold step): ${JSON.stringify(plain)}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.join('; ') : 'bold decoder: plain P, bold P, inverse p, unknown ~, inverse digit 5; the plain decoder reads the bold cell as ~' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p32-decoder');
