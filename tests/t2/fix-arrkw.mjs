// Night fixes E, t2:fix-arrkw: SAVE / LOAD "x" ARRAY with a keyword as a numeric array's name is SYNTAX ERROR and adds no store entry (no program could bind one); name$ is not a keyword and loads.
import { pathToFileURL } from 'node:url';
import { session, int, str, lna } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [];
  const s = session(ctx, { files: { 'G.ARR': lna(2, [3], 5, [int(1), int(2), int(3)]), 'S.ARR': lna(3, [2], 8, [str('a', 8), str('b', 8)]) }, memory: 'plus-512k' });
  const { F, store, check } = s;
  const expect = (line, msg) => { const got = F.cmd(line); if (got !== msg) bad.push(`${line}: "${got}", want "${msg}"`); };
  for (const w of ['print', 'For', 'DIM', 'then', 'clear']) expect(`LOAD "G" ARRAY ${w}`, 'SYNTAX ERROR');
  expect('SAVE "n" ARRAY print', 'SYNTAX ERROR');
  if (store().length) bad.push(`a keyword name made ${store().length} store entr(ies)`);
  expect('LOAD "G" ARRAY printer', 'LOADED');
  expect('LOAD "S" ARRAY print$', 'LOADED');
  const names = store().map((e) => e.name).join();
  if (names !== 'printer,print') bad.push(`store: ${names}`);
  bad.push(...check());
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'keywords refused by LOAD and SAVE with no entry made; printer and print$ load' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:fix-arrkw');
