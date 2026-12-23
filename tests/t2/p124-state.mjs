// P12.4 t2:p124-state (docs/parts/P12.4.md 2, 4.5, 8): a new PLAY replaces; PLAY ""; the strings are copied; a voice left unused keeps SOUND 2; 255 characters; three strings with a join; LOAD ... CODE keeps off the tune; a POKEd bad character ends the voice. Expected values come from the note's tables and formulas.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, notes, period, peek, poke } from '../lib/p124.mjs';

export default async function run(ctx) {
  const bad = [], s = kit(ctx), same = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); };
  const play = (lines) => { s.log.length = 0; const r = s.exec(lines); if (r.ve !== 0 || r.ce !== 0) bad.push(`${lines.join(':')}: error ${r.ce}/${r.ve}`); return r; };
  const p = (v) => notes(s.log, v).map((e) => e.p);
  play(['PLAY "cccc", "gggg"', 'PAUSE 40', 'PLAY "e))"', 'PAUSE 80']);
  { const a = p(0), at = a.indexOf(period(64)); same('replace: voice 1', [at > 0, a.slice(at).every((x) => x === period(64))], [true, true]); same('replace: the old second voice is gone', p(1).length, 2); }
  s.prog(['PLAY "c))", "e))", "g))"', 'PAUSE 10', 'PLAY ""', 'PRINT PLAY()', 'INPUT x']); s.go();
  { const a = s.ay(); same('PLAY "": PL_ON, volumes, mixer', [s.on(), a[8], a[9], a[10], a[7]], [0, 0, 0, 0, 0xFF]); }
  s.key(13); s.end();
  play(['a$ = "cde"', 'PLAY a$', 'a$ = "ggg"', 'CLEAR', 'PAUSE 120']);
  same('the strings are copied', p(0), [60, 62, 64].map(period));
  s.prog(['SOUND 2,4,77', 'SOUND 2,5,1', 'SOUND 2,10,12', 'PLAY "c))", "O4", ""', 'PAUSE 30', 'INPUT x', 'PLAY ""']); s.go();
  { const a = s.ay(); same('unused and silent voices keep their registers', [a[4], a[5], a[10]], [77, 1, 12]); }
  s.key(13); s.end();
  s.prog(['a$ = "T240 1"', 'FOR i = 1 TO 249 : a$ = a$ + "c" : NEXT i', 'PRINT LEN(a$)', 'PLAY a$', 'PAUSE 1000', 'PRINT PLAY()']); s.log.length = 0;
  { const r = s.run(); same('255 characters', [r.startsWith('255|0'), notes(s.log, 0).length], [true, 249]); }
  play(['b$ = "a"', 'PLAY "c", "e", "g" + b$', 'PAUSE 100']);
  same('three strings, the third a join', [p(0), p(1), p(2)], [[period(60)], [period(64)], [period(67), period(69)]]);
  play(['PLAY "cccc"', 'PAUSE 5', 'POKE 40962, 0', 'PAUSE 150']);
  same('a POKEd end code ends the voice', [p(0), s.on()], [[period(60)], 0]);
  // random bytes over the three pages while a looped tune plays: no hang, and no interrupt over 6,000 T
  {
    let seed = 1, worst = 0; const rnd = () => (seed = (seed * 75 + 74) % 65537) & 255;
    for (let round = 0; round < 6; round++) {
      s.prog(['PLAY "c))", "e))", "g))"', 'INPUT x', 'PLAY ""']); s.go();
      poke(s.m, 40961, Array.from({ length: 767 }, rnd));
      worst = Math.max(worst, s.isrCost(150)); s.key(13); s.end();
      if (s.on() !== 0) bad.push('after random bytes PLAY "" left PL_ON set');
    }
    if (worst > 6000) bad.push(`random bytes: an interrupt of ${worst} T`);
  }
  // the same over the player's cells ($A301-$A31E): a POKE reaches them too (review L4)
  {
    let seed = 7, worst = 0; const rnd = () => (seed = (seed * 75 + 74) % 65537) & 255;
    for (let round = 0; round < 6; round++) {
      s.prog(['PLAY "c))", "e))", "g))"', 'INPUT x', 'PLAY ""']); s.go();
      poke(s.m, 0xA301, Array.from({ length: 30 }, rnd));
      worst = Math.max(worst, s.isrCost(150)); s.key(13); s.end();
      if (s.on() !== 0) bad.push('after random cells PLAY "" left PL_ON set');
    }
    if (worst > 6000) bad.push(`random cells: an interrupt of ${worst} T`);
  }
  // LOAD ... CODE is refused from $A000 up: the tune's pages
  s.out('SAVE "c:OK1" CODE 40000,4');
  for (const at of [40960, 41727]) { const r = s.out(`LOAD "c:OK1" CODE ${at}`).join('|'); if (!/BAD FILE/.test(r)) bad.push(`LOAD CODE ${at}: "${r}"`); }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : 'replace; PLAY ""; copies; unused voices keep SOUND 2; 255 characters; a join in the third string; a POKEd end code and random bytes (under 6,000 T); LOAD CODE refused at 40960 and 41727' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p124-state');
