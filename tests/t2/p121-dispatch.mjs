// Renewed by P12.7: token 102 (WINDOW) adds a word: 103 entries, 206 bytes. FONT (token 103): 104 entries, 208 bytes; its row is the packed form with OPC_FONT.
// P12.1 t2:p121-dispatch (docs/parts/P12.1.md design point 11): the statement table is direct for tokens 0-101 (102 entries, 204 bytes; ASSERT 204 in the source). The unit reads STMT_TABLE
// from the built compile bank and compares each of the 102 words with the source row (a label from bank 3's symbols, or the packed fixed-argument form ($80 + count) << 8 | opcode, the opcode
// from tools/names.json), then pins the rows of the words around the old range test: 96 REPEAT, 97 SELECT (P12.2), 98 WHEN (P12.3), 99 PLAY (P12.4; the NOT YET stub until then), 100 SAVE,
// 101 LOAD. A token over 101 stays NOT YET (error 72) when typed.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const txt = (p) => Buffer.from(ctx.file(p)).toString('utf8'), bad = [];
  const src = txt('src/rom/exrom_v2_compiler.asm'), sym = txt('out/build/banks/3/bank.sym'), bin = Buffer.from(ctx.file('out/build/banks/3/bank.bin'));
  const S = new Map([...sym.matchAll(/^(\S+): EQU 0x([0-9A-Fa-f]+)/gm)].map((m) => [m[1], parseInt(m[2], 16)]));
  const names = JSON.parse(txt('tools/names.json')), OPC = new Map([...names.opcodes.map((o) => [`OPC_${o.name}`, o.op]), ['OPC_FONT', 129]]);   // opcodes 109-129 are outside the registry table
  const a = src.indexOf('\nSTMT_TABLE:'), z = src.indexOf('ASSERT $ - STMT_TABLE', a);
  if (a < 0 || z < 0) return { pass: false, detail: 'STMT_TABLE or its ASSERT not found in the source' };
  const m204 = /ASSERT \$ - STMT_TABLE == (\d+)/.exec(src.slice(z, z + 60));
  if (!m204 || +m204[1] !== 208) bad.push(`the ASSERT is ${m204 ? m204[1] : 'missing'}, wanted 208`);
  const items = src.slice(a, z).split('\n').filter((l) => /^\s+DW /.test(l)).flatMap((l) => l.replace(/;.*$/, '').replace(/^\s+DW /, '').split(/,(?![^()]*\))/).map((s) => s.trim()).filter(Boolean));
  if (items.length !== 104) bad.push(`the source table has ${items.length} words, wanted 104`);
  const base = S.get('STMT_TABLE') - 0x2000, word = (i) => bin[base + 2 * i] | (bin[base + 2 * i + 1] << 8);
  const val = (e) => { const x = e.replace(/[A-Za-z_][\w.]*/g, (n) => { const v = S.get(n) ?? OPC.get(n); if (v === undefined) throw new Error(`no value for ${n}`); return String(v); }).replace(/\$([0-9A-Fa-f]+)/g, '0x$1'); return Function(`return (${x})`)() & 0xFFFF; };
  items.forEach((e, i) => { try { if (word(i) !== val(e)) bad.push(`entry ${i} (${e}): the bank holds $${word(i).toString(16)}, the source gives $${val(e).toString(16)}`); } catch (x) { bad.push(`entry ${i}: ${x.message}`); } });
  const pin = (i, label) => { if (word(i) !== S.get(label)) bad.push(`token ${i}: not ${label}`); };
  pin(96, 'COMPILE_REPEAT'); pin(98, 'COMPILE_WHEN'); pin(99, 'COMPILE_PLAY'); pin(100, 'COMPILE_SAVE'); pin(101, 'COMPILE_LOAD');
  pin(97, 'COMPILE_SELECT'); pin(102, 'COMPILE_WINDOW');
  const env = ctxEnv(ctx), one = (lines) => runCase(env, { set: 'p121', id: 'x', lines, keys: [], maxi: 100_000_000, packages: [], tags: [] }, 'compile').t3c;
  for (const [lines, ce] of [[['WHEN 1'], 58], [['PLAY 1'], 3], [['PRINT 1', 'PLAY 1'], 3], [['SAVE'], 3], [['LOAD'], 3], [['INK 1', 'SPEED 1', 'PRINT 2'], 0]]) {
    const r = one(lines); if (r.ce !== ce) bad.push(`${JSON.stringify(lines)}: ce ${r.ce}, wanted ${ce}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') + (bad.length > 4 ? ` (+${bad.length - 4} more)` : '') : `STMT_TABLE: 104 words (208 bytes) equal the source rows, 96 REPEAT, 97 SELECT, 98 WHEN, 99 PLAY, 100-101 SAVE and LOAD; PLAY of a number is 3, WHEN without ERROR is 58` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p121-dispatch');
