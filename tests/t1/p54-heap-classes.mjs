// P5.4 t1:p54-heap-classes (docs/parts/P5.4.md 1.1, 1.2, 8; review M1): the class and the block address of a string variable by its length (0, 1, 15, 16, 31, 32, 63, 64, 127, 128, 255) read from its locator;
// no block crosses a 1 KB page; a variable growing through all five classes frees each old block and the next variable of that class takes it; a 16 B variable then a 256 B one (review M1): the padding goes to the
// lists, and 15 more 16 B variables take no new page.
import { pathToFileURL } from 'node:url';
import { peek, w16 } from '../../tools/machine.mjs';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

const fill = (v, n) => [`${v}$ = ""`, `FOR i = 1 TO ${n}`, `${v}$ = ${v}$ + "x"`, 'NEXT i'];
const classOf = (len) => (len === 0 ? 0 : len <= 15 ? 1 : len <= 31 ? 2 : len <= 63 ? 3 : len <= 127 ? 4 : 5);

export default async function run(ctx) {
  const bad = [], env = ctxEnv(ctx), SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  // the locators of the first n string variables (index order = first appearance), after the program
  const go = (id, lines, n) => {
    let m = null;
    const r = runCase(env, { set: 'p54', id, lines, keys: [], maxi: 900_000_000, packages: [], tags: [] }, 'run', { onRunMachine: (x) => { m = x; } }).t3r;
    if (r.ce !== 0 || r.ve !== 0) bad.push(`${id}: ce ${r.ce} ve ${r.ve}`);
    const base = w16(m, S('RT_STRTAB_PTR')), locs = [];
    for (let i = 0; i < n; i++) { const b = peek(m, base + 3 * i, 3), cls = b[1] >> 5, off = b[0] | ((b[1] & 0x1F) << 8); locs.push({ cls, off, L: b[2], addr: b[2] * 8192 + off }); }
    return { m, locs, ds: w16(m, S('DS_NEXT')) + 65536 * peek(m, S('DS_NEXT') + 2)[0] };
  };
  const lens = [0, 1, 15, 16, 31, 32, 63, 64, 127, 128, 255];
  {
    const lines = []; lens.forEach((n, i) => lines.push(...(n === 0 ? [`v${i}$ = ""`] : [`v${i}$ = ""`, `FOR i = 1 TO ${n === 255 ? 250 : n}`, `v${i}$ = v${i}$ + "x"`, 'NEXT i'])), 'v10$ = v10$ + "yyyyy"');
    const { locs } = go('classes', lines.map((l) => l.replace(/^v(\d+)\$/, (a) => a)), lens.length);
    lens.forEach((n, i) => {
      const l = locs[i], size = [0, 16, 32, 64, 128, 256][classOf(n)];
      if (l.cls !== classOf(n)) bad.push(`length ${n}: class ${l.cls}, want ${classOf(n)}`);
      if (size && (l.off % size !== 0 || (l.off & ~1023) !== ((l.off + size - 1) & ~1023))) bad.push(`length ${n}: block at ${l.off} (${size} B) is misaligned or crosses a page`);
    });
  }
  // growth through all five classes: g$ 1, 16, 32, 64, 128, 255 (classes 1-5); then one variable of each class takes the freed blocks
  {
    const prog = [...fill('g', 1), ...fill('g', 1).slice(0, 0)];
    void prog;
    const steps = [1, 16, 32, 64, 128, 255], seen = [];
    for (let k = 1; k <= steps.length; k++) {
      const lines = ['g$ = ""']; for (let j = 0; j < k; j++) lines.push(`g$ = g$ + "${'x'.repeat(j === 0 ? 1 : steps[j] - steps[j - 1])}"`);
      seen.push(go(`grow ${k}`, lines, 1).locs[0]);
    }
    const cls = seen.map((l) => l.cls).join();
    if (cls !== '1,2,3,4,5,5') bad.push(`growth classes ${cls}, want 1,2,3,4,5,5`);
    // after the last: the four freed blocks are the heads of their lists; h1..h4 take them
    const lines = ['g$ = ""']; steps.forEach((n, j) => lines.push(`g$ = g$ + "${'x'.repeat(j === 0 ? 1 : n - steps[j - 1])}"`));
    lines.push('a$ = "1"', 'b$ = "' + 'x'.repeat(16) + '"', 'c$ = "' + 'x'.repeat(32) + '"', 'd$ = "' + 'x'.repeat(64) + '"');
    const r = go('reuse', lines, 5).locs;
    const old = seen.slice(0, 4).map((l) => l.addr);
    if (JSON.stringify(r.slice(1).map((l) => l.addr)) !== JSON.stringify(old)) bad.push(`freed blocks ${old} were not the ones taken: ${r.slice(1).map((l) => l.addr)}`);
  }
  // review M1: 16 B then 256 B: the padding (16, 32, 64, 128) is on the lists; 15 more 16 B variables take no new page
  {
    const lines = ['a$ = "x"', ...fill('b', 200)]; for (let i = 1; i <= 15; i++) lines.push(`c${i}$ = "y"`);
    const { locs, ds } = go('padding', lines, 17);
    const page = locs[0].addr & ~1023;
    if (locs.some((l) => (l.addr & ~1023) !== page)) bad.push(`the padding case took a second page: ${locs.map((l) => l.addr)}`);
    if (ds !== page + 1024) bad.push(`DS_NEXT ${ds}, want ${page + 1024} (one page)`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'class and aligned in-page block for 11 lengths; growth through 5 classes frees each block and it is reused; 16 B + 256 B + 15 x 16 B fit one page' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p54-heap-classes');
