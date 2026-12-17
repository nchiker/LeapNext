// P3.1 t1:p31-regs: every ld a,n before an out ($27),a in bank 4 and the slot-0 text code is one of $41 $45 $4A $50-$57; a plant with $32 fails.
import { pathToFileURL } from 'node:url';
import { textKit } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); return { S, m, K }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const OK = new Set([0x41, 0x42, 0x43, 0x45, 0x4A, 0x50, 0x51, 0x52, 0x53, 0x54, 0x55, 0x56, 0x57, 0x47]);   // P7.1: $47 only (the drawn picture; the other motion registers are bank 5's); P3.3: $42/$43, the palette (bank 4 restores it, bank 5 writes it: t1:p33-regs)
  const scan = (img, from, to, what) => {   // every out ($27),a must follow ld a,n with n in OK
    let sites = 0; const wrong = [];
    for (let i = from + 2; i < to - 1; i++) if (img[i] === 0xD3 && img[i + 1] === 0x27) { sites++; if (img[i - 2] !== 0x3E || !OK.has(img[i - 1])) wrong.push(`${what} +$${i.toString(16)}: ${img[i - 2] === 0x3E ? '$' + img[i - 1].toString(16) : 'not ld a,n'}`); }
    return { sites, wrong };
  };
  const bank = ctx.file('out/build/banks/4/bank.bin'), home = ctx.file('out/build/leapnext-0.rom'), S = (n) => ctx.sym('build-home', n);
  const a = scan(bank, 0, bank.length, 'bank 4'), b = scan(home, S('GFX_PRINT_STRING_ATTR'), S('GFX_STATUS_BAR') + 7, 'slot 0 text');
  bad.push(...a.wrong, ...b.wrong);
  if (a.sites < 10 || b.sites < 3) bad.push(`too few register selects found (${a.sites} in bank 4, ${b.sites} in slot 0): the scan is blind`);
  // planted: one select changed to $32 must be flagged
  const plant = Uint8Array.from(bank);
  for (let i = 2; i < plant.length; i++) if (plant[i] === 0xD3 && plant[i + 1] === 0x27 && plant[i - 2] === 0x3E) { plant[i - 1] = 0x32; break; }
  if (scan(plant, 0, plant.length, 'plant').wrong.length !== 1) bad.push('a select of $32 planted in bank 4 was not flagged');
  notes.push(`${a.sites} register selects in bank 4 and ${b.sites} in the slot-0 text code, each ld a,n with n one of $41 $42 $43 $45 $47 $4A $50-$57 (never $32); a planted $32 is flagged`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-regs');
