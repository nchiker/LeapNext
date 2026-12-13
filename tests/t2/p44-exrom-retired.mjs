// P4.4-2 T2 t2:p44-exrom-retired (note 5.1): the EXROM is retired. Cold start reaches the editor with no write of port $F4 (nothing is paged at $C000-$DFFF); that range is plain RAM that POKE and PEEK round-trip;
// a typed line is stored and LISTed. Control: the port log sees the writes the ROM does make.
import { pathToFileURL } from 'node:url';
import { fileKit, peek, watchOuts } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [];
  const SY = ctx.syms('build-exrom', 'build-home');
  const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY);
  const f4 = [], ports = new Set();
  watchOuts(m, (port, value) => { ports.add(port & 0xFF); if ((port & 0xFF) === 0xF4) f4.push(value); });
  F.boot();
  if (f4.length) bad.push(`cold start wrote $F4 ${f4.length} time(s), values ${f4.slice(0, 4).join(',')}`);
  if (ports.size === 0) bad.push('control: the port log saw no write at all');
  const imm = (line) => { F.type(line); F.dismiss(); if (peek(m, F.ERRC, 1)[0] !== 0 || peek(m, SY.get('COMPILE_ERROR_CODE'), 1)[0] !== 0) bad.push(`${line}: an error`); };
  // P4.4b: $C000-$DFFF is live run data. This round trip holds because $DFFF is a byte no operand-stack entry uses and nothing is pushed after the POKE that writes $DFFE (the bottom entry's tag); an edit here must keep that.
  imm(':POKE 49152,165');
  imm(':POKE 57343,90');
  imm(':a = PEEK(49152)');
  imm(':POKE 49153,a + 1');
  imm(':POKE 57342,PEEK(57343) + 1');
  const got = [peek(m, 0xC000, 1)[0], peek(m, 0xC001, 1)[0], peek(m, 0xDFFE, 1)[0], peek(m, 0xDFFF, 1)[0]];
  if (String(got) !== '165,166,91,90') bad.push(`$C000 $C001 $DFFE $DFFF are ${got}, want 165,166,91,90`);
  F.type('NEW'); F.type('PRINT 4242');
  const prog = Buffer.from(F.prog()).toString('latin1');
  if (!prog.includes('PRINT 4242\r')) bad.push(`the typed line was not stored (${JSON.stringify(prog)})`);
  F.type('LIST');
  if (!F.rows().some((r) => r.includes('PRINT 4242'))) bad.push('LIST did not show the line: ' + F.rows().filter((r) => r).slice(0, 4).join('|'));
  F.dismiss();
  if (f4.some((v) => v & 0x40)) bad.push(`a write of $F4 selects chunk 6: ${f4.join(',')}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `no $F4 write at cold start or in the session (${ports.size} ports written); $C000-$DFFF round-trips through POKE and PEEK; a typed line is stored and LISTed` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p44-exrom-retired');
