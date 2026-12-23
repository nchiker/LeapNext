// P4.4b T2 t2:p44b-layout (docs/parts/P4.4b.md 1.2, 7; plan review L4): the run region at run time. After a boot over poisoned fixed RAM: RT_LIMIT = RT_FLOOR (P12.4; was RUN_BASE). After a RUN and immediate statements:
// VARS_START stays V2_SOURCE_END, RT_BOT lies in the region with VM_CSP on it; a program that ends just under the pool top cannot be grown past it by typing; session values and CLEAR work;
// a RT_LIMIT planted above the tables gives OUT OF MEMORY (error 64, the carve's check and the session undo) and leaves the session values.
import { pathToFileURL } from 'node:url';
import { fileKit, peek, poke, w16 } from '../../tools/machine.mjs';
import { fullProgram } from '../lib/p61.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => { const v = SY.get(n); if (v === undefined) throw new Error(`no symbol ${n}`); return v; };
  const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY);
  m.memory.ram.fill(0xA5, 0xE000, 0xF180);
  F.boot();
  const hex = (v) => '$' + v.toString(16).toUpperCase();
  const cell = (n) => w16(m, S(n)), eq = (what, got, want) => { if (got !== want) bad.push(`${what}: ${typeof got === 'number' ? hex(got) : got}, want ${typeof want === 'number' ? hex(want) : want}`); };
  const imm = (line, err = 0) => { F.type(line); const rows = F.rows(); F.dismiss(); const e = peek(m, F.ERRC, 1)[0]; if (e !== err) bad.push(`${line}: error ${e}, want ${err}`); return rows; };
  eq('RT_LIMIT after a poisoned boot', cell('RT_LIMIT'), S('RT_FLOOR'));   // P12.4: the music's strings and cells lie below
  eq('VARS_START after the boot', cell('VARS_START'), S('V2_SOURCE_END'));
  const inRegion = (tag) => {
    const bot = cell('RT_BOT');
    eq(`${tag}: VARS_START`, cell('VARS_START'), S('V2_SOURCE_END'));
    if (bot < S('RUN_BASE') || bot >= S('RUN_TOP')) bad.push(`${tag}: RT_BOT ${hex(bot)} is outside the run region`);
    eq(`${tag}: VM_CSP (empty control stack)`, cell('VM_CSP'), bot);
    eq(`${tag}: RT_SYMTAB_PTR (the lowest table)`, cell('RT_SYMTAB_PTR'), bot);
    return bot;
  };
  F.setProgram(['a = 41', 'CLEAR', 'b = a + 1', 'PRINT "got "; b']);
  F.type('RUN');
  if (!F.rows().some((r) => r.trim() === 'got 1')) bad.push(`CLEAR did not zero a: ${F.rows().filter(Boolean).slice(0, 3).join('|')}`);
  F.dismiss();
  const afterRun = inRegion('after RUN');
  // tables: 3 B x 2 symbols, 5 B x (2 + float temps), 32 B x string temps
  imm(':x = 1234'); const s1 = inRegion('after a session statement'); imm(':y = x + 1');
  if (!imm(':PRINT "v "; y').some((r) => r.trim() === 'v 1235')) bad.push('the session values did not survive a carve');
  if (!(s1 <= S('RUN_TOP') && afterRun < S('RUN_TOP'))) bad.push('the tables are not under RUN_TOP');
  // a planted high limit: the carve refuses, the session undo restores RT_BOT
  const bot = cell('RT_BOT');
  poke(m, S('RT_LIMIT'), [0x00, 0xDC]);
  imm(':z = 7', 64);
  eq('RT_BOT after the refused statement (session undo)', cell('RT_BOT'), bot);
  poke(m, S('RT_LIMIT'), [S('RT_FLOOR') & 255, S('RT_FLOOR') >> 8]);
  if (!imm(':PRINT "w "; y').some((r) => r.trim() === 'w 1235')) bad.push('the session values were lost by the refused statement');
  // the program store's ceiling (P6.1): not the pool top any more but the banks the manager gives; with every block full a line that does not fit leaves the store as it was
  F.type('NEW');
  F.setProgram(fullProgram());
  const end = F.end(), blocks = peek(m, S('SRC_NBLK'))[0];
  F.type('REM ' + 'y'.repeat(100));
  F.dismiss();
  eq('the store after a line that does not fit', F.end(), end);
  if (peek(m, S('SRC_NBLK'))[0] !== blocks || blocks !== 56) bad.push(`blocks ${peek(m, S('SRC_NBLK'))[0]} (was ${blocks}, want 56)`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : `RT_LIMIT $A320 (RT_FLOOR) after a poisoned boot; VARS_START $8000 and RT_BOT in $A000-$DBFF after RUN and session statements; CLEAR and session values hold; a planted limit gives error 64 and keeps them; the program stops at the last block the manager gives (56 blocks, ${end} B)` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p44b-layout');
