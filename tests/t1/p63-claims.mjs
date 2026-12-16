// P6.3 t1:p63-claims (docs/parts/P6.3.md section 7; plan review M3, M7, D13): MGR_E_CLAIM_CODE and MGR_E_RELEASE_CODE. (1) The floor is kept: claims are granted until MGR_FREE_CNT equals MGR_FLOOR, then refused
// (carry set) with nothing changed (the manager's state snapshot is equal). (2) A compiled chain of three banks holds CODE_NB = 2 and the trailers link head -> b1 -> b2 -> $FF; the release walk frees exactly the chain
// (the free count rises by 2, the bitmap agrees with the owners' lists: rebuild), CODE_NB is 0 and the head's trailer next is $FF again. (3) A recompile releases and claims again in the same bank order (the lowest free
// bank first). (4) An edit, NEW and a failed claim leave nothing held. (5) The release with no chain does nothing (CODE_NB 0: no call is made, the free count and the snapshot are unchanged).
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { bankBytes, mgrKit } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const fill = (n) => Array.from({ length: n }, () => 'f = f + 1');

export default async function run(ctx) {
  const bad = [], notes = [];
  const s = session(ctx), { F, run: go, byte, k, m } = s;
  const chain = () => { const out = [byte('CODE_HEAD')]; for (let i = 0; i < 12; i++) { const nx = bankBytes(m, out.at(-1))[0x1FFC]; if (nx === 0xFF) break; out.push(nx); } return out; };
  // (2) a three-bank chain
  F.setProgram(['f = 0', ...fill(3600), 'PRINT "n "; f']);
  const rows = go().join('|');
  const nb = byte('CODE_NB'), ch = chain();
  if (!rows.includes('n 3600')) bad.push(`the program printed "${rows.slice(-50)}"`);
  if (nb !== 2 || ch.length !== 3) bad.push(`CODE_NB ${nb}, chain ${ch.join(',')}: want 2 and three banks`);
  const freeRun = byte('MGR_FREE_CNT');
  const why = k.rebuild(); if (why.length) bad.push(`with the chain held: ${why[0]}`);
  // (3) a recompile: the same bank order
  go();
  const ch2 = chain();
  if (ch2.join() !== ch.join()) bad.push(`a recompile gave the chain ${ch2.join(',')}, was ${ch.join(',')}`);
  if (byte('MGR_FREE_CNT') !== freeRun) bad.push(`a recompile left ${byte('MGR_FREE_CNT')} banks free, was ${freeRun}`);
  // (2) the release walk, as the editor calls it (an edit ends the session: V2_CLEAR_ARRAYS -> SYM_RESET_RELEASE -> CODE_RELEASE): frees exactly the chain
  F.type('x = 1'); F.dismiss();
  if (byte('CODE_NB') !== 0) bad.push(`CODE_NB ${byte('CODE_NB')} after an edit`);
  if (byte('MGR_FREE_CNT') !== freeRun + 2) bad.push(`the edit freed ${byte('MGR_FREE_CNT') - freeRun} banks, want 2 (the chain)`);
  if (bankBytes(m, ch[0])[0x1FFC] !== 0xFF) bad.push(`the head's trailer next is ${bankBytes(m, ch[0])[0x1FFC]}, want $FF`);
  const why2 = k.rebuild(); if (why2.length) bad.push(`after the edit: ${why2[0]}`);
  // (4) NEW after another run
  go();
  if (byte('CODE_NB') !== 2) bad.push(`a RUN after the edit holds ${byte('CODE_NB')} banks, want 2`);
  F.type('NEW'); F.dismiss();
  if (byte('CODE_NB') !== 0) bad.push(`after NEW ${byte('CODE_NB')} banks held`);
  const why3 = k.rebuild(); if (why3.length) bad.push(`after NEW: ${why3[0]}`);
  // (1) and (5) on their own machine: the entries are called directly (a stub in stock RAM), which a typed session does not survive
  let claimed = [], floor = 0;
  {
    const m2 = ctx.machine('full', { images: 'build' }), k2 = mgrKit(m2, ctx.syms('build-exrom', 'build-home'));
    const b2 = k2.byte;
    floor = b2('MGR_FLOOR');
  const free0 = b2('MGR_FREE_CNT');
  claimed = [];
  for (let i = 0; i < 200; i++) { const r = k2.code(); if (r.carry) break; claimed.push(r.a); }
  if (claimed.length !== free0 - floor) bad.push(`${claimed.length} code claims granted, want ${free0 - floor} (free ${free0}, floor ${floor})`);
  if (b2('MGR_FREE_CNT') !== floor) bad.push(`free ${b2('MGR_FREE_CNT')} after the claims, want the floor ${floor}`);
  const snap1 = k2.snap(), r1 = k2.code();
  if (!r1.carry) bad.push('a claim at the floor was granted');
  if (k2.snap() !== snap1) bad.push('the refused claim changed the manager');
  if (new Set(claimed).size !== claimed.length || claimed.some((b) => b >= b2('WIN_FIT'))) bad.push('a claimed bank is listed twice or is not fitted');
  // (5) release with no chain
  const snapA = k2.snap(); k2.relcode();
  if (k2.snap() !== snapA) bad.push('a release with no chain changed the manager');
  }
  notes.push(`${claimed.length} claims to the floor ${floor}, the next refused with nothing changed; a 3-bank chain (${ch.join(',')}) held, the same order after a recompile, freed exactly by the walk (+2), trailer next $FF; edit and NEW hold none`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p63-claims');
