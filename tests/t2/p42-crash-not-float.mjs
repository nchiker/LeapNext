// P4.2 t2:p42-crash-not-float (docs/parts/P4.2.md 8.1): the corpus case crash.not_float keeps the program store after the run (Leap's `post` check, read through the symbols so it follows the move of the cells), PROG_END unchanged by the run; control reads EMPTIED.
import { pathToFileURL } from 'node:url';
import { storeKeptUnit } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) { return storeKeptUnit(ctx, 'crash.not_float'); }

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p42-crash-not-float');
