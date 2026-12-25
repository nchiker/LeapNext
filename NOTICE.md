# Licensing notice

The MIT License in `LICENSE` covers LeapNext's source and documentation unless a file states otherwise.

Timex, Sinclair and ULAplus are names associated with their respective owners. LeapNext is an independent
community project and is not affiliated with or endorsed by them.

## Where the code comes from

- **2068-Leap** (MIT License, copyright (c) 2026 Charlie Day). LeapNext grew from 2068 Leap V2: its sources were
  taken from Leap commit `29356c7`.
- **2068-Leap-C** (MIT License, copyright (c) 2026 Charlie Day; https://github.com/nchiker/2068-Leap-C). Leap had
  already brought back code from Leap-C, and LeapNext carries what remains of it, including the calculator's
  arithmetic and the line routine's design. Leap's `NOTICE.md` records each part.

## Stock ROM code

The TS2068's ROM is Timex's adaptation of the ZX Spectrum ROM, whose code is copyright Amstrad plc (formerly
Sinclair Research Ltd). Leap removed the parts it had derived from it in release `v2.1.0-emu.1`, before LeapNext
was started. The calculator's dispatcher was rewritten from the calculator's interface, not by a separated
clean-room team: the literal values and the 5-byte number format are kept.

Checked 2026-12-25 on build `925600560c4b`: `leapnext-0.rom`, `leapnext-1.rom` and `leapnext-banks.bin` share no
run of 12 bytes or more (runs of one repeated byte aside) with the Spectrum 48K, TC2068 or TS2068 ROMs. The method
is Leap's `tools/check_provenance.py`. This compares bytes; it is not a legal opinion, and it was not run on
earlier builds. Some comments in the source still describe tape routines "ported from the real TS2068 ROM"; LeapNext
has no tape and those routines are not built.

No stock ROM is part of this repository.
