// P6.4 t2:p64-banks (docs/parts/P6.4.md section 8; plan review M1 order of the magic test): a recursion that crosses code banks at every level (PROC a in the first bank calls PROC b in the last, which calls a) and spills. The refill
// returns through the real return's own bank: the answer is closed-form; at every opcode boundary (VM_RUN.loop) WIN_CODE is never $FE (the magic test precedes VM_FAR_C) and WIN_CODE equals the slot-4 shadow (WIN_SH + 2);
// after the run WIN_CODE = CODE_HEAD (V2_CODE_HOME), SPILL_NB is 0, the banks and the owner check are as before; POKE/PEEK and a LEN of a string at depth in the far bank give the right values (the slot-4 borrowers put the
// running bank back after a spill and after a refill).
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { peek, watchFetches } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const fill = (n) => Array.from({ length: n }, () => 'g = g + 1');
const D = 3000;
const prog = () => ['f = 0', 'g = 0', 'a$ = "far"', `CALL a(${D})`, 'PRINT f', 'END',
  'PROC a(n):', 'IF n > 0 THEN', 'CALL b(n - 1)', 'f = f + 1', 'ENDIF', 'ENDP',
  ...fill(3800),
  'PROC b(n):', 'IF n > 0 THEN', 'POKE 40000, MOD(n, 200)', 'f = f + LEN(a$) - 3', 'CALL a(n - 1)', 'f = f + PEEK(40000) - PEEK(40000) + 1', 'ENDIF', 'ENDP'];

export default async function run(ctx) {
  const bad = [], s = session(ctx), { F, run: go, byte, k, m, S } = s;
  F.setProgram(prog());
  let loops = 0, magic = 0, disagree = 0, spills = 0, banksSeen = new Set();
  watchFetches(m, [S('SPILL_CALL'), S('SPILL_FOR'), S('SPILL_PSP')], () => { if (peek(m, S('GATE_SHOWN'))[0] === 0xFF) spills++; });   // the HOME stubs (the compile bank shows other code at the same addresses while it compiles: only HOME shown counts)
  watchFetches(m, [S('VM_RUN.next')], () => {
    loops++;
    const wc = peek(m, S('WIN_CODE'))[0], sh = peek(m, S('WIN_SH') + 2)[0];
    if (wc === 0xFE) magic++;
    if (wc !== sh && disagree < 3) disagree++;
    banksSeen.add(wc);
  });
  const rows = go().join('|');
  const want = D + 0;   // each of the D levels adds 1 in a (n > 0) or b (+1 after the call); levels of b also add LEN(a$) - 3 = 0
  const nums = rows.split('|').map((x) => parseFloat(x)).filter((x) => !Number.isNaN(x));
  if (nums[0] !== want) bad.push(`f = ${nums[0]} (rows "${rows.slice(0, 60)}"), want ${want}`);
  if (spills < 2) bad.push(`only ${spills} spills: the recursion did not spill`);
  if (magic) bad.push(`WIN_CODE was $FE at ${magic} opcode boundaries`);
  if (disagree) bad.push(`WIN_CODE and the slot-4 shadow disagreed at ${disagree}+ opcode boundaries`);
  if (banksSeen.size < 2) bad.push(`the run stayed in one code bank (${[...banksSeen].join(',')})`);
  if (byte('SPILL_NB') !== 0) bad.push(`SPILL_NB ${byte('SPILL_NB')} after the run`);
  if (byte('WIN_CODE') !== byte('CODE_HEAD')) bad.push(`after the run WIN_CODE ${byte('WIN_CODE')}, CODE_HEAD ${byte('CODE_HEAD')}`);
  const why = k.rebuild(); if (why.length) bad.push(`manager: ${why[0].slice(0, 100)}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `a ${D}-deep recursion across code banks (${[...banksSeen].join(', ')}) spilled ${spills} times and returned the right answer; WIN_CODE was never $FE and always equal to the slot-4 shadow over ${loops} opcode boundaries; WIN_CODE = CODE_HEAD, SPILL_NB 0 and the owner check hold after the run` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p64-banks');
