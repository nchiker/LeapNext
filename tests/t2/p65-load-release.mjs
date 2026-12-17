// P6.5 b t2:p65-load-release (docs/parts/P6.5.md 3 and 12): FP_RESET (the first good read of LOAD) also gives back the old program's run data banks, code chain and compile banks.
//  1. Fits only after release: an old program is run (data banks, a code chain of 2+ banks, compile banks held); the free banks are cut (set-up, restored after) so that a file of NB source blocks fits
//     only if the old program's banks are given back; LOAD -> LOADED, NB blocks, the lines read back equal, nothing held, the manager's rebuild agrees.
//  2. A failed open keeps program, banks and session (owners() and the cells equal before and after). Control: the same comparison after a release (the code chain and the compile banks given back) must differ.
//  3. A bad file mid-load (a first chunk good, then a line over 255 characters): BAD FILE, the empty program, every bank back, handle 3 closed, rebuild agrees, and an immediate RUN still works.
//  4. A second file of exactly 256 bytes (one line of 255 characters and its CR) loads and the store reads back equal.
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';
import { peek, poke } from '../../tools/machine.mjs';
import { labels } from '../lib/p62.mjs';
import * as ss from '../../tools/srcstore.mjs';

const fill = (n) => Array.from({ length: n }, () => 'f = f + 1');
const rec255 = (i) => ('REM ' + String(i).padStart(4, '0')).padEnd(255, 'x');
const fileOf = (lines) => Uint8Array.from(Buffer.from(lines.map((l) => l + '\r').join(''), 'latin1'));

export default async function run(ctx) {
  const bad = [], notes = [];
  const NB = 6, BIGLINES = Array.from({ length: 31 * NB }, (_, i) => rec255(i));
  const one = rec255(7777), badLines = [rec255(1), rec255(2), rec255(3), 'REM ' + 'y'.repeat(300), 'PRINT 1'];
  const files = { 'BIG.BAS': fileOf(BIGLINES), 'ONE.BAS': fileOf([one]), 'BADF.BAS': fileOf(badLines) };
  // a session whose old program is run (data, a code chain over a bank edge, a session) and whose free banks are cut (rogue claims, given back by giveRogue):
  // what the OLD behaviour sees (free + source blocks) is NB + 3, one block short of NB
  const make = () => {
    const s = session(ctx, { files }), { F, k, m, S, byte } = s, bm = S('MGR_BITMAP'), rogue = [];
    const held = () => ({ csp: byte('MGR_CSP_N'), data: byte('MGR_DATA_N'), code: byte('CODE_NB') });
    const state = () => JSON.stringify({ h: held(), blk: byte('SRC_NBLK'), lines: ss.readLines(m, S), sess: byte('SESS_VALID'), own: k.owners().list, free: byte('MGR_FREE_CNT') });
    const T0 = () => byte('MGR_FREE_CNT') + byte('SRC_NBLK');
    F.setProgram(['f = 0', 'DIM a(3000)', ...labels(1400), 'FOR i = 1 TO 2999', 'a(i) = i', 'NEXT i', ...fill(1800), 'PRINT "old "; f; " "; a(2999)']);
    const rows = s.run().join('|');
    if (!rows.includes('old 1800 2999')) bad.push(`set-up: the old program printed "${rows.slice(-60)}"`);
    const h0 = held();
    if (h0.csp < 1 || h0.code < 1) bad.push(`set-up: not enough banks held: ${JSON.stringify(h0)}`);
    const why0 = k.rebuild(); if (why0.length) bad.push(`set-up: ${why0[0]}`);
    for (let b = 0; b < S('MGR_MAX_BANKS') && T0() > NB + 3; b++) {
      const at = bm + (b >> 3), mask = 1 << (b & 7);
      if (!(peek(m, at)[0] & mask)) continue;
      poke(m, at, [peek(m, at)[0] & ~mask]); poke(m, S('MGR_FREE_CNT'), [byte('MGR_FREE_CNT') - 1]); rogue.push(b);
    }
    if (T0() !== NB + 3) bad.push(`set-up: free + source blocks ${T0()}, want ${NB + 3}`);
    const giveRogue = () => { for (const b of rogue) { const at = bm + (b >> 3); poke(m, at, [peek(m, at)[0] | (1 << (b & 7))]); poke(m, S('MGR_FREE_CNT'), [byte('MGR_FREE_CNT') + 1]); } rogue.length = 0; };
    return { s, F, k, m, S, byte, held, state, h0, giveRogue };
  };
  // 2. a failed open keeps everything
  { const { F, k, held, state, h0, giveRogue } = make(), old = state();
    const t = F.cmd('LOAD "c:NOSUCH"');
    if (/^LOADED/.test(t)) bad.push(`LOAD of a missing file: "${t}"`);
    if (state() !== old) bad.push(`a failed open changed the program, banks or session: ${old.slice(0, 120)} -> ${state().slice(0, 120)}`);
    const hh = held(); if (hh.csp !== h0.csp || hh.code !== h0.code || hh.data !== h0.data) bad.push(`a failed open: held ${JSON.stringify(hh)}, was ${JSON.stringify(h0)}`);
    // control: the comparison sees a release made before the open
    k.relcode(); k.release(2);
    if (state() === old) bad.push('control: the state comparison did not see a release before the open');
    giveRogue();
    notes.push('a failed open keeps program, banks and session (control: a release before the open is seen)'); }
  // 1. fits only after release
  { const { s, F, k, m, S, byte, held, h0, giveRogue } = make(), heldN = h0.csp + h0.data + h0.code;
    let t = F.cmd('LOAD "c:BIG"');
    if (t !== 'LOADED') bad.push(`LOAD of ${NB} blocks with the old banks held: "${t}"`);
    if (byte('SRC_NBLK') !== NB) bad.push(`${byte('SRC_NBLK')} source blocks, want ${NB}`);
    const got = ss.readLines(m, S);
    if (got.length !== BIGLINES.length || got.some((l, i) => l !== BIGLINES[i])) bad.push(`the loaded lines differ (${got.length} read, ${BIGLINES.length} written)`);
    const hh = held(); if (hh.csp || hh.data || hh.code) bad.push(`after LOAD the old banks are still held: ${JSON.stringify(hh)}`);
    giveRogue();
    let why = k.rebuild(); if (why.length) bad.push(`after LOAD: ${why[0]}`);
    if (s.F.own() !== 0) bad.push('handle 3 left open after LOAD');
    notes.push(`${NB} blocks load with ${heldN} banks held before (free + blocks was ${NB + 3}; csp ${h0.csp}, data ${h0.data}, code ${h0.code})`);
    // 4. a second file of exactly 256 bytes
    t = F.cmd('LOAD "c:ONE"');
    if (t !== 'LOADED') bad.push(`second LOAD (256 bytes): "${t}"`);
    const g2 = ss.readLines(m, S);
    if (g2.length !== 1 || g2[0] !== one || byte('SRC_NBLK') !== 1) bad.push(`the 256-byte file reads back as ${g2.length} line(s), ${byte('SRC_NBLK')} block(s)`);
    why = k.rebuild(); if (why.length) bad.push(`after the second LOAD: ${why[0]}`);
    notes.push('a second file of 256 bytes reads back equal'); }
  // 3. a bad file in the middle
  { const { s, F, k, m, S, byte, held, h0, giveRogue } = make();
    const t = F.cmd('LOAD "c:BADF"');
    if (t !== 'BAD FILE') bad.push(`LOAD of the bad file: "${t}"`);
    const h3 = held(); if (h3.csp || h3.data || h3.code) bad.push(`after the bad file the banks are still held: ${JSON.stringify(h3)}`);
    if (byte('SRC_NBLK') !== 0 || ss.readLines(m, S).length !== 0) bad.push(`after the bad file: ${byte('SRC_NBLK')} blocks, ${ss.readLines(m, S).length} lines (want the empty program)`);
    if (s.F.own() !== 0) bad.push('handle 3 left open after the bad file');
    giveRogue();
    const why = k.rebuild(); if (why.length) bad.push(`after the bad file: ${why[0]}`);
    F.setProgram(['PRINT 5']);
    if (s.run().join('|') !== '5') bad.push('after the bad file a new program does not run');
    notes.push(`a bad file mid-load leaves the empty program with every bank back (held before: csp ${h0.csp}, data ${h0.data}, code ${h0.code})`); }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') + (bad.length > 4 ? ` (+${bad.length - 4})` : '') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p65-load-release');
