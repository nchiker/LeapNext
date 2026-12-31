// P3.3 t1:p33-regs: every `ld a,n` before an `out ($27),a` in bank 5 (and the new code of bank 4) is one of the video registers $41-$57 listed in OK4 (banks 4 and 5: bank 5 holds the shared pixel include of P3.5), never $32 (the gate's register);
// no `ld a,$32` is anywhere in bank 5; the register-pair select by constant only (no `out (c)` select); a plant of $32 is flagged. (T0's R3 row list, tools/t0.mjs, is the other half: one allowance per label.)
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const OK4 =  new Set([0x41, 0x42, 0x43, 0x45, 0x4A, 0x50, 0x51, 0x52, 0x53, 0x54, 0x55, 0x56, 0x57, 0x47]), OK5 = new Set([...OK4, 0x46, 0x60, 0x61, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6A, 0x6B, 0xF1, 0xF2, 0xF3, 0x87, 0x88, 0x89, 0x8A, 0x8D, 0x08, 0x09, 0x0A]);   // MENU: bank 5 also asks for the board's menu ($0A, banks/ln_menu.inc)   // P10.1: bank 5 also holds the hardware words (banks/ln_hw.inc: DMA STOP $F1, AY 2 $87-$8A, the speed $08; t1:p101-regs holds those to the exact list)   // P7: bank 4 only switches the drawn picture ($47); the other motion registers are bank 5's ($62 is never written)   // P3.5: bank 5 holds the shared pixel include (src/banks/ln_px.inc, as bank 4: the selects $41-$57), so it takes bank 4's set; never $32
  const scan = (img, ok, what) => {
    let sites = 0; const wrong = [];
    for (let i = 2; i < img.length - 1; i++) if (img[i] === 0xD3 && img[i + 1] === 0x27) { sites++; if (img[i - 2] !== 0x3E || !ok.has(img[i - 1])) wrong.push(`${what} +$${i.toString(16)}: ${img[i - 2] === 0x3E ? '$' + img[i - 1].toString(16) : 'not ld a,n'}`); }
    return { sites, wrong };
  };
  const b5 = ctx.file('out/build/banks/5/bank.bin'), b4 = ctx.file('out/build/banks/4/bank.bin');
  const a = scan(b5, OK5, 'bank 5'), b = scan(b4, OK4, 'bank 4');
  bad.push(...a.wrong, ...b.wrong);
  if (a.sites < 8) bad.push(`too few register selects in bank 5 (${a.sites}): the scan is blind`);
  for (let i = 0; i < b5.length - 1; i++) if (b5[i] === 0x3E && b5[i + 1] === 0x32) bad.push(`bank 5 +$${i.toString(16)}: ld a,$32`);
  // no out (c),a / block-out that could carry a select (the pattern bytes go out one `out ($2F),a` at a time)
  const sym = Buffer.from(ctx.file('out/build/banks/5/bank.sym')).toString('latin1'), at = (n) => parseInt(new RegExp(`^${n}: EQU 0x([0-9A-Fa-f]+)`, 'm').exec(sym)?.[1] ?? 'x', 16) - 0x2000, hw0 = at('B5_HW'), hw1 = at('B5_HW_END');   // P10.1: SOUND chip 2's two out (c) sites are inside B5_HW..B5_HW_END (t1:p101-regs)
  for (let i = 0; i < b5.length - 1; i++) if (!(i >= hw0 && i < hw1) && b5[i] === 0xED && [0x41, 0x49, 0x51, 0x59, 0x61, 0x69, 0x71, 0x79, 0xA3, 0xB3, 0xAB, 0xBB].includes(b5[i + 1])) { bad.push(`bank 5 +$${i.toString(16)}: out (c)/block out`); break; }
  const plant = Uint8Array.from(b5);
  for (let i = 2; i < plant.length; i++) if (plant[i] === 0xD3 && plant[i + 1] === 0x27 && plant[i - 2] === 0x3E) { plant[i - 1] = 0x32; break; }
  if (scan(plant, OK5, 'plant').wrong.length !== 1) bad.push('a select of $32 planted in bank 5 was not flagged');
  notes.push(`${a.sites} register selects in bank 5 and ${b.sites} in bank 4 (bank 4: $41 $42 $43 $45 $47 $4A $50-$57; bank 5, which holds the shared pixel include, also $46 $60 $61 $63-$6B), no $32, no out (c); a planted $32 is flagged`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p33-regs');
