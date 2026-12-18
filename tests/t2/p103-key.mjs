// P10.3 t2:p103-key (docs/parts/P10.1.md, As built P10.3): KEY(n) is 1 while new key n (0-30) is held, else 0: it reads bit (n AND 7) of register $20 + (n >> 3) directly (not the masked NK_NOW). A key held in the
// harness reads 1 and the others 0; keys the editor does not map (11-17, 28-30) read too; n = -1, 31, 32, 255 and 256 give error 14; the part absent (NK_PRESENT = 0) gives 0 with a key held; a float is
// truncated; KEY() works in an expression and in IF; the line LISTs back.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit } from '../lib/p101.mjs';
import { nativeKey, poke, runFrames } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const k = kit(ctx);
  const m = k.m;
  const nums = () => k.text().join(' ').replace(/\s+/g, ' ').match(/<[0-9 ]*>/g)?.join('') ?? '';
  // starts the program (RUN typed), holds the keys while it prints (PAUSE 30, PRINT, PAUSE 20), releases them, drops the key the editor latched, and waits for the INPUT
  const probe = (hold) => {
    k.go(); hold.forEach((n) => nativeKey(m, n, true)); runFrames(m, 40); hold.forEach((n) => nativeKey(m, n, false)); runFrames(m, 4);
    poke(m, k.S('KBD_LASTK'), [0]); poke(m, k.S('KBD_KEYHIT'), [0]);
    k.wait(); runFrames(m, 2);
  };
  const show = (ns) => ['PAUSE 30', 'PRINT "<";' + ns.map((n) => `KEY(${n});" "`).join(';') + ';">"', 'PAUSE 20', 'INPUT a$'];
  // 1. each key alone: it reads 1 and the others in the list read 0 (keys the editor maps and keys it does not: KEY reads the register itself)
  const list = [0, 3, 7, 8, 10, 11, 15, 16, 17, 18, 23, 24, 27, 28, 29, 30];
  k.program(show(list));
  for (const held of [-1, ...list]) {
    probe(held >= 0 ? [held] : []);
    const want = '<' + list.map((n) => (n === held ? '1' : '0')).join(' ') + ' >';
    if (k.err() !== 0 || nums() !== want) bad.push(`key ${held} held: error ${k.err()}, ${nums()} (want ${want})`);
    k.enter(); k.enter();
  }
  notes.push(`${list.length} keys of the four registers held one at a time read 1 and no other key does (KEY reads the register itself, not the masked NK_NOW)`);
  // 2. several keys at once, then released
  k.program(show([6, 7, 8, 9, 16, 30, 29])); probe([7, 8, 16, 30]);
  if (nums() !== '<0 1 1 0 1 1 0 >') bad.push(`four keys held: ${nums()}`);
  k.enter(); k.enter();
  probe([]);
  if (nums() !== '<0 0 0 0 0 0 0 >') bad.push(`released: ${nums()}`);
  k.enter(); k.enter();
  notes.push('four keys held together read 1, released read 0');
  // 3. out of range: error 14
  for (const n of ['-1', '31', '32', '255', '256']) {
    k.program([`x = KEY(${n})`, 'PRINT "<next>"']); k.run();
    if (k.err() !== 14 || k.text().join(' ').includes('<next>')) bad.push(`KEY(${n}): error ${k.err()} (want 14)`);
    k.dismiss();
  }
  notes.push('KEY(-1), 31, 32, 255 and 256 give error 14');
  // 4. the part absent: NK_PRESENT = 0 reads 0 with a key held (design choice, note section 2)
  poke(m, k.S('NK_PRESENT'), [0]);
  k.program(show([3, 7])); probe([3]);
  if (k.err() !== 0 || nums() !== '<0 0 >') bad.push(`NK_PRESENT = 0: error ${k.err()}, ${nums()}`);
  k.enter(); k.enter();
  poke(m, k.S('NK_PRESENT'), [255]);
  notes.push('NK_PRESENT = 0 (no keyboard part) reads 0 with the key held');
  // 5. a float is truncated; an expression works; IF works; the line LISTs back
  k.program(['PAUSE 30', 'n = 7', 'x = KEY(n + 0.9) * 10 + KEY(n - 1)', 'IF KEY(7) = 1 THEN', 'PRINT "<yes>"', 'ENDIF', 'PRINT "<";x;">"', 'PAUSE 20', 'INPUT a$']); probe([7]);
  if (k.err() !== 0 || !k.text().join(' ').includes('<yes>') || !k.text().join(' ').includes('<10>')) bad.push(`KEY(n + 0.9): error ${k.err()}, ${k.text().filter((r) => r.trim()).join(' / ')}`);
  k.enter(); k.enter();
  k.program(['x = KEY(8)']); k.type('LIST');
  if (!k.text().some((r) => /x = KEY\(8\)/i.test(r))) bad.push(`LIST: ${k.text().filter((r) => r.trim()).join(' / ')}`);
  k.key([32]); k.wait();
  notes.push('a float argument is truncated, KEY() in an expression and in IF, and LIST shows the stored line');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p103-key');
