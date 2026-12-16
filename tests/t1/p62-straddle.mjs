// P6.2 t1:p62-straddle (plan review M6): one case per call-site kind of the table (a number, a string, a numeric array and a string array reference, a label forward reference, its definition and a second reference) on
// programs padded so that the record of that kind is the last record that fits in bank 255 and the next record opens bank 254 (found by sweeping one extra label whose name is 1..31 characters: the padding moves in
// single bytes; P6.3: the pads are derived from the control's own records). Each case RUNs and prints the values; the output must equal the unpadded control's, which holds the table in one bank. Every kind must be seen as the last record of bank 255 (with the next one in
// bank 254) in at least one case, from the banks' bytes. The ids differ with the padding only in the padding names (the tail's own ids are the same: one-byte ids count per kind).
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { labels, walkLog } from '../lib/p62.mjs';
import { standalone } from '../lib/standalone.mjs';

const TAIL = ['GOTO fwd', 'fwd:', 'nv = 7', 'sv$ = "ab"', 'DIM av(3)', 'DIM tv$(3)', 'av(2) = nv + 1', 'tv$(2) = sv$ + "c"', 'GOTO fwd2', 'fwd2:', 'PRINT nv; " "; sv$; " "; av(2); " "; tv$(2); " "; len(sv$)', 'END'];
const KINDS = { nv: 0, sv: 1, av: 2, tv: 3, fwd: 4 };

export default async function run(ctx) {
  const bad = [], seen = new Set(), notes = [];
  const exec = (pad, k) => {
    const s = session(ctx), { F, run: go, m, S } = s;
    F.setProgram([...labels(pad), ...(k ? ['x'.repeat(k) + ':'] : []), ...TAIL]);
    const rows = go().filter((r) => /^7 /.test(r) || /ERROR|MEMORY|MISMATCH/.test(r));
    const w = walkLog(m, S), why = s.check();
    return { rows, w, why };
  };
  const CP = 40, control = exec(CP, 0);
  if (control.rows.join() !== '7 ab 8 abc 2') bad.push(`control printed ${JSON.stringify(control.rows)}`);
  // P6.3: the pads are derived from the control's records (a label record grew 1 B and moved the bank-255 edge; a later record-size change cannot leave a kind unhit).
  // R = the room left in bank 255 at the tail's start; one of the tail's first five records is last in bank 255 when lo <= R <= hi.
  const recs = control.w.recs, lp = recs[0].len, tail = recs.slice(CP), room = 0x6000 - 0x4180;
  const kl = (k) => lp - recs[0].name.length + k;                       // the extra label 'x'.repeat(k): a label record like the pads'
  const lo = tail[0].len + 1, hi = tail.reduce((a, r) => a + r.len, 0);
  const pads = [];
  for (let p = 1; p * lp < room; p++) if (room - p * lp - kl(1) >= lo && room - p * lp - kl(31) <= hi) pads.push(p);
  if (tail.length !== 6 || !pads.length || lp > 31) bad.push(`pads not derived: ${tail.length} tail records, a pad label of ${lp} B, pads [${pads}]`);
  let cases = 0;
  for (const pad of pads) for (let k = 1; k <= 31 && bad.length < 3; k++) {
    const { rows, w, why } = exec(pad, k);
    cases++;
    if (rows.join() !== control.rows.join()) bad.push(`pad ${pad}+${k}: printed ${JSON.stringify(rows)}`);
    if (w.why.length) bad.push(`pad ${pad}+${k}: ${w.why[0]}`);
    if (why.length) bad.push(`pad ${pad}+${k}: ${why[0]}`);
    const last255 = w.recs.filter((r) => r.L === 255).at(-1), next = w.recs.find((r) => r.L === 254);
    if (last255 && next && last255.kind !== 4 || (last255 && next && /^(fwd|fwd2)$/.test(last255.name))) { const n = last255.name; seen.add(n === 'nv' ? 'nv' : n === 'sv' ? 'sv' : n === 'av' ? 'av' : n === 'tv' ? 'tv' : n.startsWith('fwd') ? 'fwd' : null); }
    if (last255 && next && last255.kind === 4 && /^fwd/.test(last255.name)) seen.add('fwd');
  }
  seen.delete(null);
  for (const n of Object.keys(KINDS)) if (!seen.has(n)) notes.push(`${n} not seen as the last record of bank 255`);
  if (notes.length) bad.push(notes.join('; '));
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `${cases} padded cases (pads ${pads[0]}-${pads.at(-1)} + a label of 1..31 characters) print the control's "7 ab 8 abc 2"; the last record of bank 255 was ${[...seen].join(', ')}; no record crosses an edge` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p62-straddle');
