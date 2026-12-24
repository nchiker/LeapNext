// P5.1 t2:p51-fill-claim (docs/parts/P5.1.md 1.5; plan review M4): a planted stale statement claim is cleared by an error (before the command loop is reached) and by the next command.
// P13.D: FILL takes no scratch banks any more, so the cases that ran it are gone (owner, 2026-12-24). The unit is retired at stage 6, with the statement claim.
import { pathToFileURL } from 'node:url';
import { textKit, peek, poke, typeKeys, runUntil, watchFetches, atHome } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [];
  const kit = () => {
    const m = ctx.machine('full', { images: 'build' }), SY = ctx.syms('build-exrom', 'build-home'), S = (x) => SY.get(x), K = textKit(m, S); K.boot();
    const iok = S('IO_READ_KEY');
    const type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 900_000_000 }); if (runUntil(m, [iok], { maxInstr: 900_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
    const program = (lines) => { type('NEW'); lines.forEach(type); type('INPUT a$'); };   // stored, then RUN by the caller
    const byte = (name, i = 0) => m.memory.ram[S(name) + i];
    // P6.1: the source reader's cursor cells (SRC_CUR_*, a cache of the iterator, not manager state) are masked: any command that reads the program moves them
    const state = () => { const mg = Array.from(peek(m, S('RAM_MGR'), S('RAM_MGR_SIZE'))), lo = S('SRC_CUR_BLK') - S('RAM_MGR'), hi = S('SRC_CUR_IDX') + 2 - S('RAM_MGR'); for (let i = lo; i < hi; i++) mg[i] = 0; return mg.concat(Array.from(peek(m, S('RAM_MAP'), S('RAM_MAP_SIZE')))).join(); };
    return { m, S, K, type, program, byte, state };
  };
  const plant = (k, b) => { poke(k.m, k.S('MGR_STMT'), [b]); poke(k.m, k.S('MGR_STMT_N'), [1]); const at = k.S('MGR_BITMAP') + (b >> 3); poke(k.m, at, [k.m.memory.ram[at] & ~(1 << (b & 7))]); poke(k.m, k.S('MGR_FREE_CNT'), [k.byte('MGR_FREE_CNT') - 1]); };
  {
    // a planted stale claim, cleared by the error path before the command loop is reached
    const k = kit(); k.program(['b = 0', 'c = 1 / b']);
    const before = k.state(), loop = k.S('V2_COMMAND_LOOP.loop'); let planted = false, atLoop = null;
    watchFetches(k.m, [k.S('VM_ERR_COMMON')], () => { if (!planted && atHome(k.m, k.S('VM_ERR_COMMON'))) { planted = true; plant(k, 30); } });
    watchFetches(k.m, [loop], () => { if (planted && atLoop === null && atHome(k.m, loop)) atLoop = k.byte('MGR_STMT_N'); });
    k.type('RUN'); k.type('');
    if (!planted) bad.push('stale claim: no error was raised');
    if (atLoop !== 0) bad.push(`stale claim: ${atLoop} banks held when the command loop was reached after the error`);
    if (k.state() !== before) bad.push('stale claim after an error: the manager\'s state differs');
  }
  {
    // a planted stale claim, cleared by the next command (no error path)
    const k = kit(), before = k.state(); let errors = 0;
    watchFetches(k.m, [k.S('VM_ERR_COMMON')], () => { if (atHome(k.m, k.S('VM_ERR_COMMON'))) errors++; });
    plant(k, 30);
    if (k.state() === before) bad.push('plant: nothing planted');
    k.type('NEW');
    if (errors) bad.push('NEW raised an error: the case does not show the command loop');
    if (k.state() !== before) bad.push('stale claim after a command: still held');
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'a planted stale claim is cleared by the error path and by the next command' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p51-fill-claim');
