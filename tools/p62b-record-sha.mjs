// P6.2b stage A: records tests/lib/p62b-narrow-sha.json (the narrow-identity list) from the CURRENT build. Run once, from the stage-0 build, before any stage-A edit (review L1):
//   node tools/p62b-record-sha.mjs
import { writeFileSync, readdirSync } from 'node:fs';
import { makeCtx } from '../tests/lib/ctx.mjs';
import { narrowShas, programShas, SHA_FILE } from '../tests/lib/p62b.mjs';

const { ctx } = makeCtx('t2:p62b-wide-narrow');
const { shas, skipped } = narrowShas(ctx);
const names = readdirSync('tests/t5/programs').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
Object.assign(shas, programShas(ctx, names));
const build = JSON.parse((await import('node:fs')).readFileSync('out/build/build.json', 'utf8'));
writeFileSync(SHA_FILE, JSON.stringify({ build: build.build_id, skipped, count: Object.keys(shas).length, shas }, null, 0) + '\n');
console.log(`recorded ${Object.keys(shas).length} entries (${skipped} cases without a one-bank bytecode) from build ${build.build_id}`);
