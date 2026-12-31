// Checks docs/MANUAL.md against the ROM's own word tables, so that no word can be left out of the reference.
//   node tools/manual-check.mjs              every word has a heading entry and an index row; the index is current (exit 1 if not)
//   node tools/manual-check.mjs --index      rewrite the index (the text after the "Index of all words" heading)
//   node tools/manual-check.mjs --run [dir]  also run every ```basic example on the built ROM (default out/build) and report errors and what was drawn
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(root + p, 'utf8');
const MANUAL = 'docs/MANUAL.md', INDEX_HEAD = 'Index of all words';

// 1. The words. The name table holds every keyword and built-in function (generated from tools/names.json).
const words = new Map();   // word -> Set of kinds
const add = (w, kind) => { if (!words.has(w)) words.set(w, new Set()); words.get(w).add(kind); };
for (const [, flags, name, rest] of read('src/banks/ln_names_rows.inc').matchAll(/DB \d+\|\$([0-9A-F]+), "([A-Z]+)"([^;\n]*)/g)) {
  const fn = (parseInt(flags, 16) & 0x20) !== 0, str = fn && (parseInt(rest.split(',').pop().replace(/[ $]/g, ''), 16) & 0x80) !== 0;
  add(name + (str ? '$' : ''), fn ? 'function' : 'keyword');
  if ((parseInt(flags, 16) & 0x40) !== 0) add(name, 'keyword');
}
if (words.size < 100) throw new Error('the name table was not read');
// Words matched outside the name table: commands and sub-words. Each must still be a string in the named source file.
const OTHER = [['RUN', 'command', 'src/include'], ['LIST', 'command', 'src/include'], ['NEW', 'command', 'src/include'], ['MENU', 'command', 'src/rom/exrom_files.asm'], ['VERIFY', 'command', 'src/rom/exrom_files.asm'],
  ['ERROR', 'sub-word', 'src/rom/ln_whencomp.asm'], ['SCROLL', 'sub-word', 'src/rom/ln_wincomp.asm'], ['PAN', 'sub-word', 'src/rom/ln_wincomp.asm'],
  ['ON', 'sub-word', null], ['ALL', 'sub-word', 'src/banks/ln_sfile.inc'], ['ARRAY', 'sub-word', null], ['CODE', 'sub-word', null], ['PICTURE', 'sub-word', null]];
for (const [w, kind, src] of OTHER) {
  if (src && src !== 'src/include' && !read(src).includes(w)) throw new Error(`${w} is no longer in ${src}: update tools/manual-check.mjs`);
  add(w, kind);
}
// The checker's keyword strings, less the ones left over from Leap that this ROM does not know.
const GONE = new Set(['ULAPLUS', 'GOSUB', 'RETURN', 'EXT']);
for (const [, w] of read('src/include/checker_keywords.inc').matchAll(/^KW_\w+:\s+DB "([A-Z]+)"/gm)) if (!GONE.has(w) && !words.has(w) && !words.has(w + '$')) add(w, 'keyword');
const OPERATORS = ['^', '-', '*', '/', '+', '=', '<>', '<', '>', '<=', '>='];

// 2. The manual's entries: a ## or ### heading that names the word in a code span.
let manual = read(MANUAL);
const at = manual.search(new RegExp(`^## .*${INDEX_HEAD}.*$`, 'm'));
if (at < 0) throw new Error('the manual has no index heading');
const body = manual.slice(0, at), indexHead = manual.slice(at).split('\n')[0];
const entries = new Map();
let section = '', fence = false;
for (const line of body.split('\n')) {
  if (line.startsWith('```')) fence = !fence;
  if (fence) continue;
  const h = /^(##+) (.*)$/.exec(line);
  if (!h) continue;
  if (h[1] === '##') section = h[2];
  for (const [, span] of h[2].matchAll(/`([^`]+)`/g)) {
    for (const t of span.toUpperCase().match(/[A-Z]+\$?/g) ?? []) {
      if (!words.has(t)) continue;
      if (!entries.has(t)) entries.set(t, []);
      const where = `${h[2].replace(/`/g, '')} (section ${section.split('.')[0]})`;
      if (!entries.get(t).includes(where)) entries.get(t).push(where);
    }
  }
}
const problems = [];
for (const w of words.keys()) if (!entries.has(w)) problems.push(`no entry for ${w}`);
for (const op of OPERATORS) if (!body.includes(`§${op}§`.replace(/§/g, '`'))) problems.push(`operator ${op} is not in the manual`);

// 3. The index.
const rows = [...words.keys()].sort().map((w) => `| \`${w}\` | ${[...words.get(w)].sort().join(', ')} | ${(entries.get(w) ?? ['-']).join('; ')} |`);
const index = `${indexHead}\n\n| Word | Kind | Entry |\n|---|---|---|\n${rows.join('\n')}\n`;
if (process.argv.includes('--index')) { writeFileSync(root + MANUAL, body + index); manual = body + index; }
if (manual !== body + index) problems.push('the index is out of date: node tools/manual-check.mjs --index');
console.log(`${words.size} words, ${OPERATORS.length} operators, ${problems.length} problem(s)`);
for (const p of problems) console.log(p);

// 4. The examples.
let failed = 0;
if (process.argv.includes('--run')) {
  const { fullMachine, syms, fileKit, diskHost, typeKeys, runFrames, runUntil, screenRows, peek } = await import('./machine.mjs');
  const dir = process.argv[process.argv.indexOf('--run') + 1] ?? root + 'out/build';
  const bin = (n) => new Uint8Array(readFileSync(`${dir}/${n}`));
  const images = { home: bin('leapnext-0.rom'), ex: bin('leapnext-1.rom'), banks: bin('leapnext-banks.bin') };
  const SY = syms(dir + '/exrom.sym', dir + '/home.sym');
  const examples = [...body.matchAll(/^```basic\n([\s\S]*?)^```$/gm)].map((m) => ({ line: body.slice(0, m.index).split('\n').length, src: m[1].trimEnd().split('\n') }));
  let drawn = 0;
  for (const ex of examples) {
    const m = fullMachine({ ...images, disk: diskHost().host }), F = fileKit(m, SY), max = { maxInstr: 100_000_000 };
    const wait = () => runUntil(m, [SY.get('IO_READ_KEY')], max).status === 'HIT';
    const code = (n) => peek(m, SY.get(n))[0];
    F.boot(); F.setProgram(ex.src);
    const text = ex.src.join('\n'), notes = [];
    typeKeys(m, SY, [...Buffer.from('RUN'), 13], max);
    let ended = wait();
    for (const line of ex.src) if (/^\s*INPUT/.test(line) && ended) { typeKeys(m, SY, [...Buffer.from('7'), 13], max); ended = wait(); }
    if (ended && text.includes('INKEY$')) { typeKeys(m, SY, [120], max); ended = wait(); }
    if (!ended) { runFrames(m, 30); notes.push('still running (loops until BREAK)'); }
    const ce = code('COMPILE_ERROR_CODE'), ve = code('VM_ERROR_CODE');
    if (ce || ve) { failed++; notes.push(`ERROR compile ${ce} run ${ve}`); }
    if (/\b(PLOT|LINE|CIRCLE|FILL|BLOCK|FRAME|INVERT|CPLOT|COPY [0-9]|SPRITE|MOVE)\b/.test(text)) {
      const v = m.added.video; v.freeAt(m.bus.ticks);
      const size = v.mode >= 5 ? 196608 : v.mode >= 3 ? 98304 : 49152, pic = v.ram.subarray(v.drawn * 196608, v.drawn * 196608 + size);
      const count = new Map(); for (const c of pic) count.set(c, (count.get(c) ?? 0) + 1);
      const marks = size - Math.max(...count.values());
      notes.push(`${marks} drawn bytes`); drawn++;
      if (/SPRITE|MOVE/.test(text)) {
        const shape = v.ram.subarray(48 * 8192, 48 * 8192 + 256), solid = shape.filter((c) => c !== 0).length;
        notes.push(`shape 0 has ${solid} visible pixels`);
        if (!solid) { failed++; notes.push('ERROR: the sprite is invisible'); }
      } else if (!marks && !/CLS|SAVE/.test(text)) { failed++; notes.push('ERROR: nothing visible'); }
    }
    let screen = '';
    try { screen = screenRows(m).map((r) => r.trim()).filter(Boolean).join(' / ').slice(0, 100); } catch { screen = '(wide screen, not read as text)'; }
    console.log(`line ${ex.line}: ${ex.src[0].slice(0, 30)} | ${notes.join(', ')} | ${screen}`);
  }
  console.log(`${examples.length} examples run, ${failed} failed, ${drawn} drawing examples checked`);
}
process.exit(problems.length || failed ? 1 : 0);
