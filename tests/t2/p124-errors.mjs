// P12.4 t2:p124-errors (docs/parts/P12.4.md 2.1, 2.2, 3, 8): every character kept for later and every bad number is run error 15; nothing starts and the old tune is stopped, also when WHEN ERROR traps it; the edge strings start.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit } from '../lib/p124.mjs';

const BAD = ['_', '(', ')', '(c)', '2c', '4c', '6c', '8c', '10c', '11c', '12c', '0c', '99c', '13c', 'W', 'X1', 'U', 'M1', 'H', '!', 'Y', 'Z', 'z', 'h', 'n', 'o4c', '?', '.', ',', 'O9c', 'O', 'Oc', 'V16c', 'V c', 'T59c', 'T241c', 'T c', 'V0001c', 'T0120c',
  '#', 'c#', '#O4c', '#&', '# 1c', '$', 'O8#B', 'O8#############b', '))c', 'c))c', 'c)) ', 'c)', '))', 'O4V3))'];
const GOOD = ['c', 'O8B', 'O8#b', 'O0c', 'O0$$$c', 'T60c', 'T240c', 'V0c', 'V15c', '1 3 5 7 9c', 'Nc', 'O4N1c', 'V1 5c', '$$$c', '# c', '##$$c', 'c&CD', 'c))', '&))', ' c ', '05c', 'O005c'];
export default async function run(ctx) {
  const bad = [], s = kit(ctx), q = (t) => `"${t}"`;
  for (const t of BAD) {
    const r = s.exec([`PLAY ${q(t)}`]);
    if (r.ve !== 15 || s.on() !== 0) bad.push(`${q(t)}: error ${r.ve}, PL_ON ${s.on()} (wanted 15, 0)`);
  }
  for (const t of GOOD) {
    const r = s.exec([`PLAY ${q(t)}`, 'PRINT PLAY()']);
    if (r.ve !== 0 || r.text !== '1') bad.push(`${q(t)}: error ${r.ve}, "${r.text}" (wanted a tune)`);
  }
  // T in the second and third string; a bad second or third string
  for (const [name, args] of [['T in string 2', '"c", "T100c"'], ['T in string 3', '"c", "c", "T100c"'], ['bad string 2', '"c", "x"'], ['bad string 3', '"c", "c", "c#"'], ['a loop without a note in string 2', '"c", "V3))"']]) {
    const r = s.exec([`PLAY ${args}`]);
    if (r.ve !== 15 || s.on() !== 0) bad.push(`${name}: error ${r.ve}, PL_ON ${s.on()}`);
  }
  // the old tune is stopped
  { const r = s.exec(['PLAY "c))"', 'PRINT PLAY()', 'PLAY "x"']); if (r.ve !== 15 || s.on() !== 0 || !r.text.startsWith('1')) bad.push(`old tune: "${r.text}", ve ${r.ve}, PL_ON ${s.on()}`); }
  { const r = s.exec(['PLAY "c))"', 'WHEN ERROR e', 'PLAY "x"', 'ELSE', 'PRINT e; " "; PLAY()', 'END WHEN']); if (r.text !== '15 0' || s.on() !== 0) bad.push(`trapped: "${r.text}", PL_ON ${s.on()}`); }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 5).join(' | ') : `${BAD.length} bad strings give error 15 and no tune; ${GOOD.length} edge strings start; T and faults in strings 2 and 3; the old tune stops, also trapped` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p124-errors');
