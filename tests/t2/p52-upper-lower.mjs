// P5.2 t2:p52-upper-lower: UPPER$ and LOWER$ share one loop. Only a-z (UPPER$) and A-Z (LOWER$) change: the characters next to each range ($40, $5B, $60, $7B), digits and
// space stay; the empty string stays empty.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const str = (lo, up) => `CHR$(96) + "${lo}" + CHR$(123) + CHR$(64) + "${up}" + CHR$(91) + "09 ${lo}${up}"`;
  const lines = [`a$ = ${str('az', 'AZ')}`, `u$ = CHR$(96) + "AZ" + CHR$(123) + CHR$(64) + "AZ" + CHR$(91) + "09 AZAZ"`, `l$ = CHR$(96) + "az" + CHR$(123) + CHR$(64) + "az" + CHR$(91) + "09 azaz"`,
    'PRINT UPPER$(a$) = u$; " "; LOWER$(a$) = l$', 'PRINT LEN(UPPER$(a$)); " "; LEN(LOWER$(a$))', 'PRINT LEN(UPPER$("")); " "; LEN(LOWER$(""))'];
  const r = runCase(ctxEnv(ctx), { set: 'p52', id: 'upper-lower', lines, keys: [], maxi: 400_000_000, packages: [], tags: [] }, 'run').t3r;
  const got = r.rows.slice(0, 3).map((x) => x.trim()).join('|'), want = '1 1|15 15|0 0';
  const pass = r.ce === 0 && r.ve === 0 && got === want;
  return { pass, detail: pass ? 'UPPER$ and LOWER$ change their own 26 letters only: range neighbours, digits and space stay; empty stays empty' : `ce ${r.ce} ve ${r.ve} rows "${got}", want "${want}"` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p52-upper-lower');
