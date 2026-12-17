import { readFileSync, readdirSync } from 'node:fs';
const L = 'out/tests/log', OLD = readFileSync('docs/parts/P6.2b_split_before.txt', 'utf8').trim().split('\n');   // run from the repo root; the old detail lines are p32, p33, p34 in that order
const S = null;
const parse = (line) => (line.replace(/^PASS detail: /, '').replace(/; G1:.*$/, '').match(/.+?breaks \d+ of \d+(?=; |$)/g) ?? []).map((s) => {
  const m = /^(.*?): (\d+) boundaries; (\d+) select\/access\/gate ones all injected plus every (\d+)th other \((\d+) injected in all\).*breaks (\d+) of (\d+)$/.exec(s);
  if (!m) throw new Error(s);
  const [, name0, N, must, step, hit, differs, tried] = m; const name = name0.replace(/^; /, ''); return { name, N: +N, must: +must, step: +step, hit: +hit, differs: +differs, tried: +tried, cases: +hit + +tried + 1, text: s.replace(/^; /, '') };
});
let ok = true;
for (const [k, u] of ['p32', 'p33', 'p34'].entries()) {
  const old = parse(OLD[k]);
  const nw = [];
  for (const f of readdirSync(L).filter((f) => f.startsWith(`t4%3A${u}-sel-isr-`))) {
    const line = readFileSync(`${L}/${f}`, 'utf8').split('\n').find((l) => l.startsWith('PASS detail:'));
    const ops = parse(line); nw.push(...ops.map((o) => ({ ...o, unit: f }))); console.log(f, ops.map((o) => o.cases).reduce((a, b) => a + b, 0), 'cases', ops.length, 'ops');
  }
  const names = old.map((o) => o.name).sort(), nn = nw.map((o) => o.name).sort();
  const sameSet = JSON.stringify(names) === JSON.stringify(nn) && new Set(nn).size === nn.length;
  const sameText = old.every((o) => nw.find((x) => x.name === o.name)?.text === o.text);
  const to = old.reduce((a, o) => a + o.cases, 0), tn = nw.reduce((a, o) => a + o.cases, 0);
  console.log(u, 'ops old', old.length, 'new', nw.length, 'disjoint+complete', sameSet, 'per-op text identical', sameText, 'cases old', to, 'new', tn, 'controls old', old.reduce((a,o)=>a+o.tried,0), 'new', nw.reduce((a,o)=>a+o.tried,0));
  for (const o of old) console.log('  ', o.name, 'N', o.N, 'must', o.must, 'step', o.step, 'injected', o.hit, 'control', o.tried, 'cases', o.cases);
  if (!(sameSet && sameText && to === tn)) ok = false;
}
console.log(ok ? 'EQUAL' : 'MISMATCH');
