// P12.4 t2:p124-loop (docs/parts/P12.4.md 2, 4.5, 8): "))" per voice and the reset of octave, length, volume and tempo; voices of unequal length; a tune that ends clears PLAY() and silences the chip. Expected values come from the note's tables and formulas.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, notes, onTime, period } from '../lib/p124.mjs';

export default async function run(ctx) {
  const bad = [], s = kit(ctx), same = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); };
  const play = (lines) => { s.log.length = 0; const r = s.exec(lines); if (r.ve !== 0 || r.ce !== 0) bad.push(`${lines[0]}: error ${r.ce}/${r.ve}`); return r; };
  // the settings go back at "))": every pass sounds the same
  play(['PLAY "c O3 V5 1c))"', 'PAUSE 120']);
  { const ev = notes(s.log, 0).slice(0, 6); same('reset: periods', ev.map((e) => e.p), [60, 36, 60, 36, 60, 36].map(period)); same('reset: volumes', ev.map((e) => e.vols[1]?.[1]), [15, 5, 15, 5, 15, 5]); if (!onTime(ev, [0, 24, 30, 54, 60, 84], 120)) bad.push(`reset: lengths ${ev.map((e) => e.f - ev[0].f)}`); }
  // voice 1 sets the tempo back to 120
  play(['PLAY "c T240 c))"', 'PAUSE 120']);
  { const ev = notes(s.log, 0).slice(0, 5), d = ev.slice(1).map((e, k) => e.f - ev[k].f); if (!d.every((x, k) => Math.abs(x - (k % 2 ? 15 : 30)) <= 1) || d.length !== 4) bad.push(`tempo reset: intervals ${d}`); }
  // each voice loops by itself
  play(['PLAY "cd))", "1e))", "g"', 'PAUSE 150']);
  { const [a, b, c] = [0, 1, 2].map((v) => notes(s.log, v)); same('unequal: voice 1', a.slice(0, 4).map((e) => e.p), [60, 62, 60, 62].map(period)); if (!onTime(b, [0, 6, 12, 18, 24, 30, 36, 42], 120)) bad.push(`unequal: voice 2 ${b.slice(0, 8).map((e) => e.f - b[0].f)}`); same('unequal: voice 3 plays once', c.length, 1); }
  // a tune that ends: PLAY() 0, every volume 0, the mixer all off
  s.prog(['PLAY "3c", "c"', 'PRINT PLAY()', 'PAUSE 25', 'PRINT PLAY()', 'PAUSE 25', 'PRINT PLAY()', 'INPUT x']); s.go();
  { const a = s.ay(); same('ended: PL_ON', s.on(), 0); same('ended: volumes and mixer', [a[8], a[9], a[10], a[7]], [0, 0, 0, 0xFF]); same('PLAY() while and after', s.rows().join(' ').match(/\b[01]\b/g)?.slice(0, 3), ['1', '1', '0']); }
  s.key(13); s.end();
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : 'the reset of octave, volume, length and tempo at "))"; three voices of different lengths; a finished tune: PLAY() 0 and the chip silent' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p124-loop');
