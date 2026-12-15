import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { accuracyUnit } from '../lib/p55.mjs';
export default (ctx) => accuracyUnit(ctx, 36);
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone((ctx) => accuracyUnit(ctx, 36), 't2:p55-accuracy-asn');
