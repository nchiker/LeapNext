// P10.2 t2:p102-speed (docs/parts/P10.1.md, As built P10.2): SPEED n writes $08 = 0..3 for n = 1, 2, 4, 8; a number above the machine's ceiling ($09) gives the ceiling silently; 0, 3, 5-7, 9 and up and negatives are
// run-time error 14 with $08 untouched; SPEED() = 1 << $08 and MAXSPEED() = 1 << $09; the speed stays after the run (no statement puts it back); typed NEW puts $08 back at the ceiling; a typed SPEED line works; the line LISTs back.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit } from '../lib/p101.mjs';
import { watchOuts } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const k = kit(ctx);
  const nums = () => k.text().join(' ').match(/<\d+:\d+>/g)?.join('') ?? '';
  k.m.setSpeed(8); k.setHw(0x08, 3);
  // 1. the ceiling is 8x here: MAXSPEED() is 8; each speed is written and read back (the program waits at INPUT, the speed stays after the exit)
  for (const [n, reg] of [[1, 0], [2, 1], [4, 2], [8, 3]]) {
    k.program([`SPEED ${n}`, 'PRINT "<";SPEED();":";MAXSPEED();">"', 'INPUT a$']); k.run();
    if (k.err() !== 0 || k.hw(0x08) !== reg || nums() !== `<${n}:8>`) bad.push(`SPEED ${n}: error ${k.err()}, $08 = ${k.hw(0x08)} (want ${reg}), screen ${nums()}`);
    k.enter(); k.enter();
    if (k.hw(0x08) !== reg) bad.push(`SPEED ${n}: after the run $08 = ${k.hw(0x08)}`);
  }
  notes.push('SPEED 1, 2, 4, 8 write $08 = 0..3 and SPEED() / MAXSPEED() read 1 << $08 and 1 << $09 (the speed stays after the run)');
  // 2. out of range: error 14, $08 as it was
  for (const n of ['0', '3', '5', '6', '7', '9', '16', '256', '-1', '-8', '1.5 * 2 - 0.5 + 0.5']) {
    k.program([`SPEED ${n}`, 'SPEED 1']); k.setHw(0x08, 2); k.run();   // (program() types NEW, which puts $08 back at the ceiling)
    if (k.err() !== 14 || k.hw(0x08) !== 2) bad.push(`SPEED ${n}: error ${k.err()} (want 14), $08 = ${k.hw(0x08)} (want 2)`);   // the last n is the float 3.0: not 1, 2, 4 or 8
    k.dismiss();
  }
  notes.push('0, 3, 5, 6, 7, 9, 16, 256, -1, -8 and a float 3 give error 14 with $08 untouched, the next statement does not run');
  // 3. the ceiling clamps: at a machine whose ceiling is 4x, SPEED 8 gives 4x, silently
  k.m.setSpeed(4); k.setHw(0x08, 0);
  const ceil = k.hw(0x09);
  k.program(['SPEED 8', 'PRINT "<";SPEED();":";MAXSPEED();">"', 'INPUT a$']); k.run();
  if (k.err() !== 0 || k.hw(0x08) !== ceil || nums() !== `<${1 << ceil}:${1 << ceil}>`) bad.push(`ceiling ${1 << ceil}: error ${k.err()}, $08 = ${k.hw(0x08)}, screen ${nums()}`);
  k.enter(); k.enter();
  notes.push(`SPEED 8 on a machine with the ceiling ${1 << ceil}x gives ${1 << ceil}x, no error`);
  // 4. a typed SPEED line, a variable, an expression; the line LISTs back
  k.m.setSpeed(8); k.setHw(0x08, 3);
  k.type(':SPEED 2'); if (k.hw(0x08) !== 1) bad.push(`typed :SPEED 2: $08 = ${k.hw(0x08)}`);
  k.key([32]); k.wait();
  k.program(['n = 4', 'SPEED n / 2 * 2', 'IF SPEED() = 4 THEN', 'PRINT "<yes>"', 'ENDIF', 'x = SPEED() + MAXSPEED()', 'PRINT "<";x;">"', 'INPUT a$']); k.run();
  if (k.err() !== 0 || k.hw(0x08) !== 2 || !k.text().join(' ').includes('<yes>') || !k.text().join(' ').includes('<12>')) bad.push(`SPEED n / 2 * 2: error ${k.err()}, $08 = ${k.hw(0x08)}, screen ${k.text().filter((r) => r.trim()).join(' / ')}`);
  k.enter(); k.enter();
  k.program(['SPEED 4', 'x = SPEED()', 'y = MAXSPEED()']); k.type('LIST');
  if (!k.text().some((r) => /SPEED 4/.test(r)) || !k.text().some((r) => /x = SPEED\(\)/i.test(r)) || !k.text().some((r) => /y = MAXSPEED\(\)/i.test(r))) bad.push(`LIST: ${k.text().filter((r) => r.trim()).join(' / ')}`);
  k.key([32]); k.wait();   // the LIST screen goes (the next key is swallowed)
  notes.push('a typed SPEED, a variable and an expression as the argument, SPEED() in IF and in an expression, and LIST show the stored lines');
  // 5. NEW puts $08 back at the ceiling (PLAN 1.9)
  k.setHw(0x08, 0);
  k.type('NEW');
  if (k.hw(0x08) !== k.hw(0x09)) bad.push(`NEW after SPEED 1: $08 = ${k.hw(0x08)}, the ceiling $09 = ${k.hw(0x09)}`);
  notes.push('typed NEW after SPEED 1 puts $08 at the ceiling');
  // 5b. at a lower ceiling (4x): the value NEW writes to $08 is the ceiling itself (not a literal 9 that the machine clamps)
  k.m.setSpeed(4); k.setHw(0x08, 0);
  let sel = 0; const w8 = [];
  watchOuts(k.m, (p, v) => { if ((p & 255) === 0x27) sel = v; else if ((p & 255) === 0x2F && sel === 0x08) w8.push(v); });
  k.type('NEW');
  if (k.hw(0x09) !== 2 || k.hw(0x08) !== 2 || w8.length !== 1 || w8[0] !== 2) bad.push(`NEW at the ceiling 4x: $08 = ${k.hw(0x08)}, $09 = ${k.hw(0x09)}, writes to $08: [${w8}] (want one write of 2)`);
  notes.push('typed NEW at a 4x ceiling writes $08 = 2 (the ceiling itself, one write)');
  // 6. SPEED SPEED(): the argument is the current speed, so nothing changes; SPEED SPEED() * 2 doubles it
  k.m.setSpeed(8); k.setHw(0x08, 3);
  k.program(['SPEED 2', 'SPEED SPEED()', 'PRINT "<";SPEED();">"', 'SPEED SPEED() * 2', 'PRINT "<";SPEED();">"', 'INPUT a$']); k.run();
  const nn = k.text().join(' ').match(/<\d+>/g)?.join('') ?? '';
  if (k.err() !== 0 || nn !== '<2><4>' || k.hw(0x08) !== 2) bad.push(`SPEED SPEED(): error ${k.err()}, screen ${nn}, $08 = ${k.hw(0x08)}`);
  k.enter(); k.enter();
  notes.push('SPEED SPEED() keeps the speed and SPEED SPEED() * 2 doubles it');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p102-speed');
