// SC17 t2:p72-shapes-cold (docs/IMPROVEMENTS.md "FPGA board checks"): the machine never clears sprite shapes 0-255 (video banks 48-55). The cold start does: on video memory planted non-zero every shape byte reads 0 at
// the first key wait. NEW is not a cold start and keeps them. Negative control: with the cold start's call patched out the planted bytes stay.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { textKit, typeKeys, runUntil } from '../../tools/machine.mjs';

const FROM = 48 * 8192, TO = 56 * 8192, PLANT = 0x5A;
export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  const booted = (opts) => {
    const m = ctx.machine('full', opts);
    m.added.video.ram.fill(PLANT, FROM, TO);
    textKit(m, S).boot();
    return m;
  };
  const left = (m, v) => { let n = 0; for (let i = FROM; i < TO; i++) if (m.added.video.ram[i] === v) n++; return n; };
  const m = booted({ images: 'build' });
  if (left(m, 0) !== TO - FROM) bad.push(`after the cold start ${TO - FROM - left(m, 0)} of ${TO - FROM} shape bytes are not 0`);
  m.added.video.ram.fill(PLANT, FROM, TO);
  typeKeys(m, SY, [...Buffer.from('NEW', 'latin1'), 13], { maxInstr: 300_000_000 });
  if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 300_000_000 }).status !== 'HIT') bad.push('no key wait after NEW');
  if (left(m, PLANT) !== TO - FROM) bad.push(`NEW changed ${TO - FROM - left(m, PLANT)} shape bytes`);
  // control: ld a,5 / rst $30 / DB 5 / DW B5_E_HW in HOME becomes nops
  const img = ctx.images('build'), home = Uint8Array.from(img.home), at = [], pat = [0x3E, 0x05, 0xF7, 0x05, 0x2E, 0x20];
  for (let i = 0; i < home.length - pat.length; i++) if (pat.every((b, j) => home[i + j] === b)) at.push(i);
  if (at.length !== 1) return { pass: false, detail: `the cold start's call was found ${at.length} times in HOME` };
  home.fill(0, at[0], at[0] + pat.length);
  const c = booted({ home, ex: img.ex, banks: img.banks });
  if (left(c, PLANT) !== TO - FROM) bad.push(`control: without the call ${TO - FROM - left(c, PLANT)} shape bytes still changed, the test cannot see the call`);
  return { pass: bad.length === 0, detail: bad.length ? bad.join('; ') : 'shapes 0-255 (65,536 bytes) read 0 after the cold start on planted video memory; NEW keeps them; without the call the plant stays' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p72-shapes-cold');
