// P12.4 t2:p124-notes (docs/parts/P12.4.md 2, 4.5, 8): periods, mixer and volume for notes, capitals, sharps, flats, octaves, volumes and rests; the lowest and highest note. Expected values come from the note's tables and formulas.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, notes, period } from '../lib/p124.mjs';

export default async function run(ctx) {
  const bad = [], s = kit(ctx), same = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); };
  const play = (args, wait) => { s.log.length = 0; const r = s.exec([`PLAY ${args}`, `PAUSE ${wait}`]); if (r.ve !== 0) bad.push(`${args}: error ${r.ve}`); };
  // note letters and capitals in the start octave 5 (c = 60), # and $ and their repeats, octaves 0, 4 and 8, the ends of the range
  play('"1 cdefgabCB#c$c##c$$cO4c#bO0cO0aO0#aO8cO8B"', 250);
  const want = [60, 62, 64, 65, 67, 69, 71, 72, 83, 61, 59, 62, 58, 48, 60, 21, 21, 21, 96, 119].map(period);
  same('periods', notes(s.log, 0).map((e) => e.p), want);
  same('a note: volume 0 with its period, the volume one frame later', notes(s.log, 0).slice(0, 3).map((e) => e.vols.slice(0, 2)), [[[0, 0], [1, 15]], [[0, 0], [1, 15]], [[0, 0], [1, 15]]]);
  play('"V0cV7cV15c&cN&&c"', 250);
  const ev = notes(s.log, 0);
  same('volumes', ev.map((e) => e.vols[1]?.[1]), [0, 7, 15, 15, 15]);
  same('a rest silences after the note\'s 30 frames', [ev[2].vols[2]?.[1], ev[3].vols[2]?.[1], Math.abs(ev[2].vols[2]?.[0] - 30) <= 1], [0, 0, true]);
  same('two rests are 60 frames', Math.abs(ev[4].f - ev[3].f - 90) <= 1, true);
  // three voices: the registers, the mixer (tones on, noise off), the volumes
  s.prog(['PLAY "c))", "V9e))", "V3O3g))"', 'PAUSE 20', 'INPUT x']); s.log.length = 0; s.go();
  const a = s.ay();
  same('periods of three voices', [0, 1, 2].map((v) => a[2 * v] + 256 * a[2 * v + 1]), [60, 64, 43].map(period));
  same('mixer', a[7], 0xF8);
  same('volumes of three voices', [a[8], a[9], a[10]], [15, 9, 3]);
  s.key(13); s.end();
  // one voice only: the other tone bits stay off
  s.prog(['PLAY "", "c))"', 'PAUSE 20', 'INPUT x']); s.go();
  same('mixer with voice 2 alone', s.ay()[7], 0xFD);
  s.key(13); s.end();
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `${want.length} periods (letters, capitals, # $, O0-O8, the ends), volumes and rests, the volume one frame after the period, registers and mixer of three voices and of one` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p124-notes');
