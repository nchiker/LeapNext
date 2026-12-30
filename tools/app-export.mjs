// The app build's export tool (docs/parts/APP.md section 6):  node tools/app-export.mjs PROG.BAS OUT.APP
// PROG.BAS is a text file, one program line a line. Uses only the app set in out/app/build/ (run node tools/build.mjs first).
// Exit 1 with the screen's text when the program does not compile (or cannot be an app).
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as H from './machine.mjs';
import { exportApp, ExportError } from './app-file.mjs';

const [src, out] = process.argv.slice(2);
if (!src || !out) { console.error('usage: node tools/app-export.mjs PROG.BAS OUT.APP'); process.exit(2); }
const B = join(dirname(fileURLToPath(import.meta.url)), '..', 'out', 'app', 'build');
const rd = (n) => new Uint8Array(readFileSync(join(B, n)));
const lines = readFileSync(src, 'latin1').split('\n').map((l) => l.replace(/\r$/, ''));
while (lines.length && lines.at(-1) === '') lines.pop();
const banks = rd('leapnext-banks.bin');
const m = H.fullMachine({ home: rd('leapnext-0.rom'), ex: rd('leapnext-1.rom'), banks, memory: 'plus-1792k' });
try {
  const r = exportApp({ H, m, SY: H.syms(join(B, 'exrom.sym'), join(B, 'home.sym')), info: JSON.parse(readFileSync(join(B, 'app.json'), 'utf8')), banksImage: banks, lines });
  writeFileSync(out, r.file);
  console.log(`${out}: ${r.file.length} bytes, ${r.banks.length} code bank(s)`);
} catch (e) {
  if (!(e instanceof ExportError)) throw e;
  console.error(`${src}: ${e.message}`);
  process.exit(1);
}
