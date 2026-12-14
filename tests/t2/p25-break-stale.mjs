// P2.5 T2 t2:p25-break-stale (P2.4 findings 1, 2 and 8, handed to this part): VM_HALTED is stale after every RUN and after a BREAK in the editor, so an immediate SAVE or LOAD must zero VM_HALTED and VM_ERROR_CODE before its first driver call (V2_FILE_CMD does).
// Three set-ups, each on a fresh machine: (a) after a RUN that ended with HALT, (b) after a RUN that ended with a run-time error (1/0), (c) after a BREAK held in the editor. Each is followed by a typed SAVE and a typed LOAD that must succeed;
// and THE CONTROL: on a second machine in the same state the bank entry FS_FILE is called straight (a far-call stub, no zeroing): it returns 66.
import { pathToFileURL } from 'node:url';
import { typeKeys, fileKit, diskHost, storageKit, pressKeys, runFrames, peek, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), bad = [], notes = [];
  const setups = {
    'after RUN ended by HALT': (F) => { F.type('NEW'); F.type('PRINT 5'); F.type('RUN'); F.dismiss(); },
    'after RUN ended by a run-time error': (F) => { F.type('NEW'); F.type('PRINT 1/0'); F.type('RUN'); F.dismiss(); typeKeys(F.m, SY, [S('KEY_PAGE_DOWN')]); runFrames(F.m, 6); },   // P4.8: the cursor went to the failing line; back to the new line
    'after BREAK held in the editor': (F) => { pressKeys(F.m, [[0, 0], [7, 0]], true); runFrames(F.m, 6); pressKeys(F.m, [[0, 0], [7, 0]], false); runFrames(F.m, 2); },
  };
  for (const [name, setup] of Object.entries(setups)) {
    // typed: succeeds
    { const d = diskHost(), m = ctx.machine('full', { images: 'build', disk: d.host }), F = fileKit(m, SY); F.boot(); setup(F);
      const halted = peek(m, F.HALT, 1)[0], code = peek(m, F.ERRC, 1)[0];
      if (halted === 0) { bad.push(`${name}: VM_HALTED is 0, the set-up did not leave the stale flag`); continue; }
      F.setProgram(['PRINT 7']);
      let t = F.cmd('SAVE "A"'); if (t !== 'SAVED') bad.push(`${name}: typed SAVE -> "${t}"`);
      t = F.cmd('LOAD "A"'); if (t !== 'LOADED') bad.push(`${name}: typed LOAD -> "${t}"`);
      if (peek(m, F.HALT, 1)[0] !== 0) bad.push(`${name}: VM_HALTED is still set after the commands`);
      notes.push(`${name} (VM_HALTED ${halted}, error ${code}): typed SAVE and LOAD succeed`); }
    // the control: the bank entry called straight
    { const d = diskHost(), m = ctx.machine('full', { images: 'build', disk: d.host }), F = fileKit(m, SY); F.boot(); setup(F); F.setProgram(['PRINT 7']);
      const K = storageKit(m, S); poke(m, K.NAME, [...Buffer.from('"A"'), 0]);
      const r = K.call(0x202E, { a: 0, h: K.NAME >> 8, l: K.NAME & 255 });
      if (!r.carry || r.a !== 66) bad.push(`${name}: the control (no zeroing) gave ${JSON.stringify({ c: r.carry, a: r.a })}, wanted 66`);
      if (d.get('A.BAS')) bad.push(`${name}: the control made a file`); }
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') + '; control: 66 without the zeroing in all three' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p25-break-stale');
