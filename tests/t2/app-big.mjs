// t2:app-big (docs/parts/APP.md 7): over 252 numeric names (the symbol records live in compile banks, which the file does not hold); several code banks;
// the export's refusals (stored arrays, a compile error); no line of the source in the file.
import { appEnv, exportProg, ordinary, loadOne, same, ExportError, pokeBank } from '../lib/app.mjs';

const fill = (n) => Array.from({ length: n }, () => 'f = f + 1');
export default async function run(ctx) {
  const env = appEnv(ctx), bad = [], notes = [];
  const names = Array.from({ length: 700 }, (_, i) => 'v' + i);
  const many = [...names.map((n, i) => `${n} = ${i}`), 't = 0', ...names.map((n) => `t = t + ${n}`), 'PRINT "sum "; t; " "; v0; " "; v699'];
  const big = ['REM zqxjkvw', 'f = 0', 'GOTO a1', ...fill(1800), 'a1:', ...fill(1800), 'q$ = "kept"', 'PRINT q$; " "; f'];
  for (const [label, lines, expect, minBanks] of [['700 numeric names', many, 'sum 244650 0 699', 1], ['several code banks', big, 'kept 1800', 3]]) {
    const want = ordinary(ctx, lines);
    if (!want.rows.includes(expect)) { bad.push(`${label}: ordinary "${want.rows}"`); continue; }
    const r = exportProg(ctx, env, lines, { atBase: (m) => { if (label.startsWith('700') && m.memory.ram[env.S('MGR_CSP_N')] === 0) bad.push('no compile bank was claimed: the case does not test what it says'); } });
    if (r.banks.length < minBanks) bad.push(`${label}: ${r.banks.length} bank(s)`);
    const k = loadOne(ctx, env, r.file);
    if (!same(k.seen(), want)) bad.push(`${label}: app ${JSON.stringify(k.seen())} ordinary ${JSON.stringify(want)}`);
    if (r.file.includes('zqxjkvw') || r.file.includes('t + v69')) bad.push(`${label}: the file holds source text`);
    notes.push(`${label}: ${r.file.length} B, ${r.banks.length} bank(s), "${want.rows}"`);
    ctx.release(k.m);
  }
  // a machine whose code bank is full of old source text exports the same file as a clean one; a machine that held a long program before (run, then NEW)
  // exports the same code banks and no old text (its cells differ in scratch values of the old run, so the whole file is not compared)
  {
    const lines = ['a$ = "new"', 'PRINT a$'];
    const clean = exportProg(ctx, env, lines);
    const poison = (m) => { for (const b of clean.banks) pokeBank(m, b.bank, 0, Buffer.from('OLDSOURCE '.repeat(820).slice(0, 8192), 'latin1')); };
    const poisoned = exportProg(ctx, env, lines, { atBoot: poison });
    if (!poisoned.file.equals(clean.file)) bad.push('old source in the code bank: the file differs from the clean one');
    const used = exportProg(ctx, env, lines, { atBoot: (m, kit) => {
      kit.setProgram(['f = 0', ...fill(900), 'PRINT "OLDSOURCE "; f']); kit.type('RUN'); kit.type('NEW');
    } });
    if (!used.banks.every((b, i) => Buffer.from(b.bytes).equals(Buffer.from(clean.banks[i].bytes)))) bad.push('after a long program: the code banks differ from the clean ones');
    if (used.file.includes('OLDSOUR') || used.file.includes('f = f + 1')) bad.push('after a long program: the file holds old source');
    notes.push('old source in the code bank: the same file as a clean export; after a long program: the same code banks, no old text');
  }
  for (const [label, lines, opts, text] of [
    ['stored arrays', ['PRINT 1'], { atBase: (m) => { m.memory.ram[env.S('MGR_ST_N')] = 1; } }, 'stored arrays'],
    ['a compile error', ['PRINT ('], {}, 'ERROR']]) {
    try { exportProg(ctx, env, lines, opts); bad.push(`${label}: exported`); } catch (e) {
      if (!(e instanceof ExportError) || !e.message.includes(text)) bad.push(`${label}: ${e.message.slice(0, 200)}`);
      else notes.push(`${label} refused: "${e.message.slice(0, 60)}"`);
    }
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.join('; ') : notes.join('; ') };
}
