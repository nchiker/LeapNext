// P3.4: the inputs of the pixel oracle (docs/parts/P3.4.md, Q4), shared by the recorder (tools/oracle-p34.mjs, which records Leap's results in out/baseline/p34.json under p34.lock.json) and the
// units t2:p34-programs and t2:p34-lines (which run LeapNext and compare; they never run Leap). Deterministic: no Math.random.
// The programs are narrow-mode (modes 1-2 geometry) graphics programs with the print attribute's INK never equal to its PAPER at a plot (class I would excuse those; t2:p34-clash pins them).
// Syntax: Leap V2 writes `AT r,c` as its own statement; `PRINT AT r,c;` is a syntax error (plan review H2), so every unit asserts compile error 0.
export const EDGE_PROGRAMS = [
  ['CLS', 'PLOT 0,0', 'PLOT 255,0', 'PLOT 0,191', 'PLOT 255,191'],
  ['CLS', 'PLOT -5,-5', 'PLOT 300,200', 'PLOT 255.9,191.9', 'PLOT -0.7,0.7', 'PLOT 128,-1000', 'PLOT 1000,96'],
  ['CLS', 'LINE 0,0 TO 255,191', 'LINE 255,0 TO 0,191', 'LINE 0,96 TO 255,96', 'LINE 128,0 TO 128,191'],
  ['CLS', 'LINE 10,10 TO 10,10', 'LINE 3,3 TO 4,3', 'LINE 100,100 TO 101,101', 'LINE 50,50 TO 52,51', 'LINE 50,60 TO 51,62'],
  ['CLS', 'LINE -50,-50 TO 300,300', 'LINE -10,50 TO 100,50', 'LINE 100,-20 TO 100,500', 'LINE 300,10 TO -300,180'],
  ['CLS', 'LINE 0,0 TO 191,191', 'LINE 0,0 TO 192,191', 'LINE 255,191 TO 0,0', 'LINE 0,191 TO 255,0'],
  ['CLS', 'OVER 1', 'PLOT 10,10', 'PLOT 10,10', 'PLOT 11,10', 'LINE 0,0 TO 50,40', 'LINE 0,0 TO 50,40', 'LINE 5,5 TO 5,5', 'OVER 0'],
  ['CLS', 'OVER 1', 'LINE 0,20 TO 100,20', 'LINE 50,0 TO 50,40', 'OVER 0'],
  ['CLS', 'INVERSE 1', 'PLOT 20,20', 'LINE 0,0 TO 40,30', 'INVERSE 0', 'PLOT 21,20'],
  ['CLS', 'INK 2', 'PAPER 6', 'PLOT 3,3', 'INK 4', 'PAPER 1', 'PLOT 5,5', 'BRIGHT 1', 'PLOT 6,6', 'FLASH 1', 'PLOT 7,7', 'FLASH 0', 'BRIGHT 0'],
  ['CLS', 'PAPER 1', 'AT 0,1', 'PRINT " ";', 'PAPER 7', 'INK 0', 'LINE 0,0 TO 0,20', 'LINE 0,0 TO 20,20', 'LINE 0,0 TO 30,3'],
  ['CLS', 'AT 0,0', 'PRINT "HELLO WORLD";', 'INK 2', 'LINE 0,3 TO 100,3', 'PLOT 2,2', 'AT 1,0', 'PRINT "ABC";', 'PLOT 6,9'],
  ['CLS', 'PLOT 2,0', 'AT 0,0', 'PRINT "H";', 'PLOT 6,0'],
  ['CLS', 'PLOT 2,0', 'AT 0,0', 'PRINT "H";', 'LINE 0,1 TO 7,1', 'AT 0,0', 'PRINT "I";', 'LINE 0,6 TO 7,6'],
  ['CLS', 'AT 5,5', 'PRINT "X";', 'AT 0,0', 'PRINT POINT(41,41);POINT(40,40);POINT(42,43);POINT(-1,-1);POINT(999,999)'],
  ['CLS', 'INK 3', 'PLOT 0,0', 'AT 10,0', 'PRINT ATTR(0,0);" ";ATTR(0,1);" ";ATTR(24,0);" ";ATTR(-1,0);" ";ATTR(0,32);" ";ATTR(23,31)'],
  ['CLS', 'BRIGHT 1', 'FLASH 1', 'INK 5', 'PAPER 2', 'PLOT 100,100', 'BRIGHT 0', 'FLASH 0', 'INK 0', 'PAPER 7', 'AT 20,0', 'PRINT ATTR(12,12)'],
  ['CLS', 'FOR i=0 TO 255 STEP 7', 'LINE i,0 TO 255-i,191', 'NEXT i'],
  ['CLS', 'FOR i=0 TO 191 STEP 5', 'INK INT(i/5)-7*INT(i/35)', 'LINE 0,i TO 255,191-i', 'NEXT i', 'INK 0'],
  ['CLS', 'FOR a=0 TO 360 STEP 9', 'LINE 128,96 TO 128+100*COS (a/57.3),96+90*SIN (a/57.3)', 'NEXT a'],
  ['CLS', 'PLOT 0,0', 'CLS', 'PLOT 7,7', 'AT 3,0', 'PRINT POINT(0,0);POINT(7,7)'],
  ['CLS', 'PAPER 2', 'CLS', 'INK 6', 'LINE 0,0 TO 255,191', 'PAPER 7', 'INK 0', 'AT 21,0', 'PRINT "bottom";', 'AT 21,0', 'PRINT "x";'],
  ['CLS', 'FOR i=1 TO 30', 'PRINT i', 'NEXT i', 'PLOT 0,0', 'LINE 0,0 TO 255,191', 'FOR i=1 TO 5', 'PRINT i', 'NEXT i'],
  ['CLS', 'PLOT 1,1', 'PLOT 8,1', 'PLOT 16,1', 'PLOT 255,0', 'INK 2', 'PLOT 1,2', 'PLOT 8,2', 'LINE 0,0 TO 255,0', 'LINE 0,191 TO 255,191'],
  // box filter, last column and last row (mutant 'boxlast'): the only cell that differs is the line's last one; its attribute is printed (the T3r record's attrs cover text cells only)
  ['CLS', 'INK 2', 'PLOT 20,0', 'INK 0', 'LINE 0,0 TO 20,0', 'AT 5,0', 'PRINT ATTR(0,2)'],
  ['CLS', 'INK 2', 'PLOT 0,20', 'INK 0', 'LINE 0,0 TO 0,20', 'AT 5,0', 'PRINT ATTR(2,0)'],
  ['CLS', 'INK 2', 'PLOT 0,0', 'INK 0', 'LINE 20,20 TO 0,0', 'AT 5,0', 'PRINT ATTR(0,0);" ";ATTR(2,2)'],
];
// A fixed-seed generator (the corrected one of the plan review, H2): CLS, INK, PAPER, BRIGHT, FLASH, OVER, INVERSE, PLOT, LINE, AT + PRINT, POINT, ATTR with off-screen, fractional and negative values.
export function fuzzPrograms(n = 120, seed = 7) {
  let s = seed; const rnd = (k) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return Math.floor(s / 65536) % k; };
  const coord = (max) => { const r = rnd(12); return r < 7 ? rnd(max + 1) : r < 8 ? -rnd(20) : r < 9 ? max + rnd(30) : r < 10 ? rnd(max * 10) / 10 : r < 11 ? -(rnd(10) / 10) : [0, max][rnd(2)]; };
  const out = [];
  for (let p = 0; p < n; p++) {
    const L = [], cnt = 6 + rnd(10); let ink = 0, paper = 7;
    const fix = () => { if (ink === paper) { ink = (paper + 1 + rnd(6)) & 7; if (ink === paper) ink = (paper + 1) & 7; L.push(`INK ${ink}`); } };   // INK is never PAPER at a plot (class I)
    L.push('CLS');
    for (let i = 0; i < cnt; i++) {
      const r = rnd(100);
      if (r < 14) { ink = rnd(8); L.push(`INK ${ink}`); }
      else if (r < 24) { paper = rnd(8); L.push(`PAPER ${paper}`); }
      else if (r < 28) L.push(`BRIGHT ${rnd(2)}`);
      else if (r < 31) L.push(`FLASH ${rnd(2)}`);
      else if (r < 36) L.push(`OVER ${rnd(2)}`);
      else if (r < 40) L.push(`INVERSE ${rnd(2)}`);
      else if (r < 44) L.push('CLS');
      else if (r < 62) { fix(); L.push(`PLOT ${coord(255)}, ${coord(191)}`); }
      else if (r < 80) { fix(); L.push(`LINE ${coord(255)}, ${coord(191)} TO ${coord(255)}, ${coord(191)}`); }
      else if (r < 88) { L.push('OVER 0'); fix(); L.push(`AT ${rnd(22)}, ${rnd(30)}`); L.push(`PRINT "${['AB', 'HELLO', 'x', '#7', 'WWWWWWWW'][rnd(5)]}";`); }
      else if (r < 94) { L.push('OVER 0'); fix(); L.push(`PRINT POINT(${coord(255)}, ${coord(191)});" ";ATTR(${rnd(24)}, ${rnd(32)})`); }
      else { L.push('OVER 0'); fix(); L.push(`PRINT ATTR(${rnd(24)}, ${rnd(32)})`); }
    }
    out.push(L);
  }
  return out;
}
// Class I (plan review M1): a pixel plotted with INK equal to its cell's paper is stored as the paper and is lost at the next recolour of that cell; Leap keeps the bit. Recorded so that t2:p34-clash can pin the difference.
export const CLASH_PROGRAMS = [
  ['CLS', 'INK 7', 'PLOT 10,10', 'INK 0', 'PLOT 12,10'],
  ['CLS', 'INK 7', 'LINE 0,0 TO 40,0', 'INK 0', 'PLOT 5,5'],
];
export const programs = () => [...EDGE_PROGRAMS.map((lines, i) => ({ id: `e${String(i).padStart(2, '0')}`, lines })), ...fuzzPrograms().map((lines, i) => ({ id: `f${String(i).padStart(3, '0')}`, lines })), ...CLASH_PROGRAMS.map((lines, i) => ({ id: `c${i}`, lines }))]
  .map((p) => ({ set: 'p34', ...p, keys: [], maxi: 60_000_000, packages: [], post_lost: false, tags: [] }));
// The lines: every dx, dy from -24 to 24 around (128,96), 800 fixed-seed random lines, 11 corner and tie lines (plan review M5: Leap's real GFX_LINE against LeapNext's, no model).
export function lineCases() {
  const out = []; for (let dx = -24; dx <= 24; dx++) for (let dy = -24; dy <= 24; dy++) out.push([128, 96, 128 + dx, 96 + dy]);
  let seed = 99; const rnd = (k) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.floor(seed / 65536) % k; };
  for (let i = 0; i < 800; i++) out.push([rnd(256), rnd(192), rnd(256), rnd(192)]);
  for (const c of [[0, 0, 255, 191], [255, 191, 0, 0], [0, 191, 255, 0], [255, 0, 0, 191], [0, 0, 255, 0], [0, 0, 0, 191], [255, 0, 255, 191], [0, 0, 191, 191], [0, 0, 190, 191], [0, 0, 192, 191], [0, 191, 191, 0]]) out.push(c);
  return out;
}
