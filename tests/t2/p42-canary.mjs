// P4.2 t2:p42-canary (docs/parts/P4.2.md 8.1, plan review M2): the controls of the canary hook that every T3r unit carries (tests/lib/t3.mjs canaryRun). The spans of the layout in force (CANARY_SPANS) are filled with $A5 after the boot;
// any changed byte after the run is a failure naming the address. (1) a plain PRINT program changes nothing (no false alarm on the real ROM); (2) a program that POKEs a watched byte ($EBF0: reserved in every state; P5.4: $E500 became a string temporary) is caught, naming $EBF0;
// (3) a program that POKEs and calls $F000-$F003 (the corpus case addr.usr_unsigned) is NOT caught: the hole is never watched. (4) the hook is LeapNext-only: the oracle passes none (checked by reading tools/oracle.mjs and tools/oracle-p4*.mjs).
import { pathToFileURL } from 'node:url';
import { ctxEnv, canaryRun, canaryText, canarySpans } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

const mk = (id, lines) => ({ set: 'p42', id, lines, keys: [], maxi: 60_000_000, packages: [], tags: [] });

export default async function run(ctx) {
  const env = ctxEnv(ctx), bad = [], spans = canarySpans(env.sym);
  for (const [lo, hi] of spans) if (lo <= 0xF00F && hi >= 0xF000) bad.push(`a watched span ${lo.toString(16)}-${hi.toString(16)} covers the hole $F000-$F00F`);
  const plain = canaryRun(env, mk('plain', ['PRINT 5']));
  if (plain.bad.length) bad.push(`(1) a plain program changed watched bytes: ${canaryText(plain.bad)}`);
  const hit = canaryRun(env, mk('poke', ['POKE 60400,1', 'PRINT PEEK(60400)']));
  if (!hit.bad.includes(0xEBF0)) bad.push(`(2) a POKE of $EBF0 was not caught: ${hit.bad.length ? canaryText(hit.bad) : 'nothing changed'}`);
  else if (hit.bad.length !== 1) bad.push(`(2) ${canaryText(hit.bad)} (wanted only $EBF0)`);
  const hole = canaryRun(env, mk('hole', ['POKE 61440,33', 'POKE 61441,64', 'POKE 61442,156', 'POKE 61443,201', 'PRINT USR(61440)']));
  if (hole.bad.length) bad.push(`(3) the hole $F000 was watched: ${canaryText(hole.bad)}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `${spans.length} spans (by the build's own layout, tests/lib/t3.mjs canarySpans) (${spans.reduce((n, [lo, hi]) => n + hi - lo + 1, 0)} B) filled with $A5: a plain program changes nothing, POKE 60400 is caught naming $EBF0, the USR(61440) case at the hole is not caught; the oracle passes no hook` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p42-canary');
