// P4.7a t2:p47a-wrap: typed lines at 64 columns: 63, 64, 65 and 127 characters, a word break and a hard break; the cursor after LEFT, RIGHT, UP, DOWN across rows; stored two-row lines measured as they are drawn (the view).
import { pathToFileURL } from 'node:url';
import { editorText, chipWide, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), IOK = S('IO_READ_KEY');
  const session = () => {
    const m = ctx.machine('full', { images: 'build' });
    const go = () => { if (runUntil(m, [IOK], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
    go();
    const keys = (codes) => { typeKeys(m, SY, codes, { maxInstr: 300_000_000 }); go(); };
    const type = (s) => keys([...Buffer.from(s, 'latin1')]);
    const cursor = () => { const w = chipWide(m), at = []; for (let r = 0; r < 23; r++) for (let c = 0; c < 64; c++) if (w.cell(r, c).flags & 8) at.push(`${r},${c}`); return at.join(' '); };
    return { m, keys, type, cursor, rows: () => editorText(m) };
  };
  const want = (what, got, exp) => { if (got !== exp) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(exp)}`); };
  const a = (n) => 'a'.repeat(n);
  let e = session(); e.type(a(63)); want('63: row 0', e.rows()[0], a(63)); want('63: row 1', e.rows()[1], ''); want('63: cursor', e.cursor(), '0,63');
  e.type('a'); want('64: row 0', e.rows()[0], a(64)); want('64: row 1', e.rows()[1], ''); want('64: cursor', e.cursor(), '1,0');
  e.type('a'); want('65: row 1', e.rows()[1], 'a'); want('65: cursor', e.cursor(), '1,1');
  e.keys([S('KEY_CURSOR_UP')]); want('UP', e.cursor(), '0,1');
  e.keys([S('KEY_CURSOR_DOWN')]); want('DOWN', e.cursor(), '1,1');
  e.keys([S('KEY_CURSOR_LEFT'), S('KEY_CURSOR_LEFT')]); want('LEFT twice', e.cursor(), '0,63');
  e.keys([S('KEY_CURSOR_RIGHT')]); want('RIGHT', e.cursor(), '1,0'); want('text after the moves', e.rows().slice(0, 2).join('|'), `${a(64)}|a`);
  e = session(); e.type('b'.repeat(126)); want('126: rows', e.rows().slice(0, 3).join('|'), `${'b'.repeat(64)}|${'b'.repeat(62)}|`); want('126: cursor', e.cursor(), '1,62');
  e.type('b'); want('127: rows', e.rows().slice(0, 3).join('|'), `${'b'.repeat(64)}|${'b'.repeat(63)}|`); want('127: cursor', e.cursor(), '1,63');
  // P6.1 (named change: the line limit is 255, was 127): the 128th key is taken now; 254, 255 and the ignored 256th are new
  e.type('b'); want('128: rows', e.rows().slice(0, 3).join('|'), `${'b'.repeat(64)}|${'b'.repeat(64)}|`); want('128: cursor', e.cursor(), '2,0');
  e.type('b'.repeat(126)); want('254: rows', e.rows().slice(0, 5).join('|'), `${'b'.repeat(64)}|${'b'.repeat(64)}|${'b'.repeat(64)}|${'b'.repeat(62)}|`); want('254: cursor', e.cursor(), '3,62');
  e.type('b'); want('255: rows', e.rows().slice(0, 5).join('|'), `${'b'.repeat(64)}|${'b'.repeat(64)}|${'b'.repeat(64)}|${'b'.repeat(63)}|`); want('255: cursor', e.cursor(), '3,63');
  e.type('c'); want('256th key ignored: rows', e.rows().slice(0, 5).join('|'), `${'b'.repeat(64)}|${'b'.repeat(64)}|${'b'.repeat(64)}|${'b'.repeat(63)}|`); want('256th key: cursor', e.cursor(), '3,63');
  e = session(); e.type(`${'x'.repeat(60)} ${'y'.repeat(10)}`); want('word break: rows', e.rows().slice(0, 2).join('|'), `${'x'.repeat(60)}|${'y'.repeat(10)}`); want('word break: cursor', e.cursor(), '1,10');
  e = session(); e.type(`${'x'.repeat(63)} zz`); want('a space in column 63: rows', e.rows().slice(0, 2).join('|'), `${'x'.repeat(63)}|zz`);
  e = session(); e.type(`${'x'.repeat(64)} zz`); want('a space after column 63 (hard break): rows', e.rows().slice(0, 2).join('|'), `${'x'.repeat(64)}| zz`);
  // stored lines of two rows each: the view must measure them as it draws them (V2_MEASURE = V2_WRAP): the new line stays on rows 0-22 with the line before it directly above
  e = session();
  for (let i = 10; i < 25; i++) e.keys([...Buffer.from(`k${i} = 1 : ${'p'.repeat(62)}`, 'latin1'), 13]);
  const r = e.rows(), at = e.cursor().split(',').map(Number);
  want('view: cursor column', at[1], 0);
  if (!(at[0] >= 2 && at[0] <= 22)) bad.push(`view: cursor at row ${at[0]}`);
  want('view: the line above the cursor', `${r[at[0] - 2].slice(0, 6)}|${r[at[0] - 1]}`, `k24 = |${'p'.repeat(62)}`);
  want('view: rows below the cursor', r.slice(at[0], 23).join(''), '');
  notes.push('63, 64, 65, 126 and 127 characters, a 128th key taken, 254 and 255 characters, an ignored 256th key, word and hard breaks, cursor LEFT/RIGHT/UP/DOWN across the row boundary, and a 15-line program of two-row lines keeping the view');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p47a-wrap');
