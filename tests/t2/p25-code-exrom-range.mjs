// P2.5 T2 t2:p25-code-exrom-range (the duty P2.4 code review L1 handed to this part): $C000-$DFFF was the EXROM in P2-P3 (FS_READ into it "succeeded" and lost the data), so CODE refuses any range that touches it.
// P4.4-2: the EXROM is retired. P4.4b (owner ruling Q2): $A000-$DFFF is the run tables, control stack and operand stack, so LOAD, SAVE and VERIFY ... CODE refuse all of it. The unit keeps its name; the accepted edges moved from $BFFF to $9FFF.
// Typed SAVE CODE over $C000, $DFFF, $BFFF+2, $DFFF+2, $B000+$2000, $C000+$2000 -> SYNTAX ERROR and no file; LOAD and VERIFY of host-made files whose header start or whose typed start touches the range -> BAD FILE (no data read into it);
// the edges are accepted: $9FFF (1 byte), $9FF0+16, $F180 (1 byte), $F218+16 (P6.1 code review H1: $F228-$F4FF is refused again), $FFFF (1 byte); [P4.2 H1: $E000 is moved fixed RAM, refused] save and (where RAM is free) load. Handle 3 closed after every command.
import { pathToFileURL } from 'node:url';
import { fileKit, diskHost, partHandle, stockPoke as poke, stockPeek as peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

function tap(name, start, data) {
  const hdr = [0, 3, ...Buffer.from(name.padEnd(10, ' '), 'latin1'), data.length & 255, data.length >> 8, start & 255, start >> 8, 0, 0x80];
  const n2 = data.length + 2;
  return Uint8Array.from([19, 0, ...hdr, hdr.reduce((a, v) => a ^ v, 0), n2 & 255, n2 >> 8, 0xFF, ...data, data.reduce((a, v) => a ^ v, 0xFF)]);
}

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), bad = [], notes = [], data = Uint8Array.from({ length: 16 }, (_, i) => 0x40 + i);
  const files = { 'EXR1.TAP': tap('E', 0xC000, data), 'EXR2.TAP': tap('E', 0xDFF8, data), 'EXR3.TAP': tap('E', 0xBF68, Uint8Array.from({ length: 400 }, (_, i) => i & 255)), 'EXR4.TAP': tap('E', 0xDFFF, data),
    'OK1.TAP': tap('E', 0x9FF0, data), 'RUN1.TAP': tap('E', 0xA000, data), 'RUN2.TAP': tap('E', 0x9FF8, data), 'RUN3.TAP': tap('E', 0xBFFF, data.slice(0, 1)), 'OK2.TAP': tap('E', 0xF4F0, data), 'OK4.TAP': tap('E', 0xF228, data.slice(0, 1)),
    // P4.2 H1: OK2 is the user-character span's last edge ($F4F0-$F4FF); BUF1 is SYSVARS_BASE $E000; BUF2 $F170-$F17F the last refused bytes below the user characters
    // P2.5 code review M1: files over the live stack, the gate cells and the line buffers ($F228-$FEFF), and the edges that stay allowed
    'STK1.TAP': tap('S', 0xFE00, Uint8Array.from({ length: 256 }, (_, i) => i)), 'GAT1.TAP': tap('G', 0xF500, data.slice(0, 8)), 'BUF1.TAP': tap('B', 0xE000, data.slice(0, 1)), 'BUF2.TAP': tap('B', 0xF170, data), 'BUF3.TAP': tap('B', 0xFEFF, data.slice(0, 1)),
    'UDG.TAP': tap('U', 0xF180, Uint8Array.from({ length: 168 }, (_, i) => i ^ 0x55)), 'LOW.TAP': tap('L', 0xF218, data), 'TOP.TAP': tap('T', 0xFF00, data) };
  const d = diskHost({ files }), m = ctx.machine('full', { images: 'build', disk: d.host }), F = fileKit(m, SY);
  F.boot();
  const shut = (tag) => { if (F.own() !== 0 || partHandle(m, 3).state !== 'closed') bad.push(`${tag}: handle 3 or FS_OWN left open`); };
  const cmd = (line, want) => { const t = F.cmd(line); if (t !== want) bad.push(`${line}: "${t}", wanted "${want}"`); shut(line); };
  let n = 0;
  for (const r of ['49152,1', '57343,1', '49151,2', '57343,2', '45056,8192', '49152,8192', '49152,16384', '40000,30000', '40960,1', '40959,2', '49151,1', '49136,16']) { n++; cmd(`SAVE "c:S${n}" CODE ${r}`, 'SYNTAX ERROR'); }
  if (d.names().some((x) => /^S\d/.test(x))) bad.push(`a refused SAVE made a file: ${d.names()}`);
  notes.push(`${n} SAVE CODE ranges touching $A000-$DFFF -> SYNTAX ERROR, no file`);
  for (const f of ['EXR1', 'EXR2', 'EXR3', 'EXR4', 'RUN1', 'RUN2', 'RUN3']) { cmd(`LOAD "c:${f}" CODE`, 'BAD FILE'); cmd(`VERIFY "c:${f}" CODE`, 'BAD FILE'); }
  cmd('LOAD "c:OK1" CODE 49152', 'BAD FILE'); cmd('VERIFY "c:OK2" CODE 49152', 'BAD FILE'); cmd('LOAD "c:OK1" CODE 49145', 'BAD FILE'); cmd('LOAD "c:OK1" CODE 40960', 'BAD FILE'); cmd('VERIFY "c:OK1" CODE 40945', 'BAD FILE');
  notes.push('LOAD and VERIFY of 7 files with a header start in the range, and 5 typed starts into it -> BAD FILE');
  // the edges are accepted
  cmd('SAVE "c:G1" CODE 40959,1', 'SAVED'); cmd('SAVE "c:G2" CODE 40944,16', 'SAVED'); cmd('SAVE "c:G3" CODE 61824,1', 'SAVED'); cmd('SAVE "c:G7" CODE 61823,2', 'SYNTAX ERROR');   // review L5: $F17F is refused, $F180 accepted (the exact edge)
   cmd('SAVE "c:G4" CODE 61976,16', 'SAVED'); cmd('SAVE "c:G5" CODE 65535,1', 'SAVED'); cmd('SAVE "c:G6" CODE 65534,2', 'SAVED');
  cmd('VERIFY "c:G2" CODE', 'VERIFIED');
  poke(m, 0x9FF0, new Uint8Array(16)); cmd('LOAD "c:OK1" CODE', 'LOADED'); if (!peek(m, 0x9FF0, 16).every((v, i) => v === data[i])) bad.push('OK1 ($9FF0): bytes differ');
  // P6.1 code review H1: $F228-$F4FF holds the line buffers again, so OK2 ($F4F0+16) is refused (BAD FILE); OK4 ($F228, 1 byte) too; $F227 as the last byte stays allowed (LOW, below)
  cmd('LOAD "c:OK2" CODE', 'BAD FILE'); cmd('VERIFY "c:OK2" CODE', 'BAD FILE'); cmd('LOAD "c:OK4" CODE', 'BAD FILE'); cmd('VERIFY "c:OK4" CODE', 'BAD FILE'); cmd('LOAD "c:OK2" CODE 62000', 'BAD FILE');
  cmd('SAVE "c:S90" CODE 61992,1', 'SYNTAX ERROR'); cmd('SAVE "c:S91" CODE 61991,2', 'SYNTAX ERROR'); cmd('SAVE "c:G8" CODE 61991,1', 'SAVED'); cmd('SAVE "c:S92" CODE 62704,16', 'SYNTAX ERROR'); cmd('SAVE "c:S93" CODE 62500,100', 'SYNTAX ERROR');
  if (d.names().some((x) => /^S9\d/.test(x))) bad.push(`a refused SAVE made a file: ${d.names()}`);
  poke(m, 0xF218, new Uint8Array(16)); cmd('LOAD "c:LOW" CODE', 'LOADED'); if (!peek(m, 0xF218, 16).every((v, i) => v === data[i])) bad.push('LOW ($F218, last byte $F227): bytes differ');
  const g4 = d.get('G4.TAP'); if (!g4 || g4.length !== 24 + 16 + 1) bad.push(`G4.TAP is ${g4 ? g4.length : 'missing'} B`);
  // M1 (P4.2 H1: the refused spans are now $E000-$F17F, the moved fixed RAM, and $F500-$FEFF, the gate cells and the machine stack; P6.1 H1: $F228-$F4FF refused again; $F180-$F227, the user characters, is allowed): typed SAVE CODE over them -> SYNTAX ERROR. [was: $F228-$FEFF held EDIT_LINE_BUF, DETOK_BUF, the gate cells $F500-$F504 and the machine stack (below $FF00).] Typed SAVE CODE over it -> SYNTAX ERROR; LOAD and VERIFY of files whose header start is in it, or with a typed start in it -> BAD FILE.
  // The reviewer's hang case is LOAD "c:STK1" CODE 65024 (256 bytes over the stack): before the check the command never came back.
  n = 0;
  for (const r of ['57344,1', '65279,1', '61823,1', '61822,2', '65279,2', '62720,8', '65024,256', '61000,2000', '61992,3000', '60000,1', '61439,1']) { n++; cmd(`SAVE "c:R${n}" CODE ${r}`, 'SYNTAX ERROR'); }
  if (d.names().some((x) => /^R\d/.test(x))) bad.push(`a refused SAVE made a file: ${d.names()}`);
  for (const f of ['STK1', 'GAT1', 'BUF1', 'BUF2', 'BUF3']) { cmd(`LOAD "c:${f}" CODE`, 'BAD FILE'); cmd(`VERIFY "c:${f}" CODE`, 'BAD FILE'); }
  cmd('LOAD "c:STK1" CODE 65024', 'BAD FILE'); cmd('LOAD "c:GAT1" CODE 62720', 'BAD FILE'); cmd('LOAD "c:OK2" CODE 65279', 'BAD FILE'); cmd('LOAD "c:OK2" CODE 61816', 'BAD FILE'); cmd('LOAD "c:OK2" CODE 57344', 'BAD FILE');
  cmd('SAVE "c:H1" CODE 40000,4', 'SAVED');   // the machine is still alive after all of them
  notes.push(`${n} SAVE CODE ranges in $E000-$F17F and $F500-$FEFF -> SYNTAX ERROR, no file; 5 files with a header start in it and 4 typed starts -> BAD FILE (the stack hang case among them)`);
  cmd('SAVE "c:H2" CODE 61984,8', 'SAVED'); cmd('SAVE "c:H3" CODE 61824,168', 'SAVED'); cmd('SAVE "c:H4" CODE 65280,256', 'SAVED'); cmd('SAVE "c:H5" CODE 65280,1', 'SAVED');
  poke(m, 0xF180, new Uint8Array(168)); cmd('LOAD "c:UDG" CODE', 'LOADED'); if (!peek(m, 0xF180, 168).every((v, i) => v === (i ^ 0x55))) bad.push('UDG ($F180, 168 B): bytes differ');
  cmd('LOAD "c:LOW" CODE', 'LOADED'); cmd('VERIFY "c:LOW" CODE', 'VERIFIED');
  cmd('LOAD "c:TOP" CODE', 'LOADED'); cmd('VERIFY "c:TOP" CODE', 'VERIFIED'); if (!peek(m, 0xFF00, 16).every((v, i) => v === data[i])) bad.push('TOP ($FF00): bytes differ');
  cmd('SAVE "c:H6" CODE 40000,4', 'SAVED'); cmd('LOAD "c:H6" CODE', 'LOADED');
  notes.push('the edges stay allowed: $F180 (the first user character), $F227 as the last byte (P6.1 H1: $F228-$F4FF refused), the UDG table 61824+168, $FF00 and up (save, load, verify), and the machine works after them');
  notes.push('the edges ($9FFF, $9FF0+16, $F180, $F218+16, $FFFF) save; $9FF0 and $F218 files load and verify; $A000 and $E000 are refused');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p25-code-exrom-range');
