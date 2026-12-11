// P3.5: the inputs of the graphics oracle (docs/parts/P3.5.md), shared by the recorder (tools/oracle-p35.mjs, which records Leap's results in out/baseline/p35.json under p35.lock.json) and the units
// t2:p35-programs and t2:p35-fill (which run LeapNext on the same programs and compare; they never run Leap). Deterministic: no Math.random.
// Leap needs a package for these statements and holds ONE at a time (a second install overwrites the first's image): shapes has CIRCLE and FILL, graphics has BLOCK FRAME INVERT CPLOT, so a program uses words of one
// family only (the recorder installs that one). LeapNext has the words built in (the unit runs the programs with no packages).
export const pkgOf = (lines) => { const sh = lines.some((l) => /\b(CIRCLE|FILL)\b/.test(l)), gr = lines.some((l) => /\b(BLOCK|FRAME|INVERT|CPLOT)\b/.test(l)); if (sh && gr) throw new Error('a program mixes shapes and graphics words: ' + lines.join(' : ')); return sh ? ['shapes'] : gr ? ['graphics'] : []; };
// The programs keep the print attribute's INK different from its PAPER at every drawing statement (class I of P3.4: t2:p34-clash pins the difference) and compile on both (compile error 0).
const BOX = ['BLOCK', 'FRAME', 'INVERT'];
export const EDGE_PROGRAMS = [
  // BLOCK, FRAME, INVERT: corners, order, off-screen, fractions, one-pixel and one-line boxes
  ['CLS', 'BLOCK 10,10,50,40'],
  ['CLS', 'BLOCK 50,40,10,10', 'FRAME 60,60,100,90', 'INVERT 100,90,60,60'],
  ['CLS', 'BLOCK 0,0,255,191', 'INK 2', 'FRAME 0,0,255,191'],
  ['CLS', 'BLOCK 5,5,5,5', 'FRAME 20,20,20,20', 'INVERT 30,30,30,30', 'BLOCK 40,40,40,45', 'BLOCK 50,50,60,50', 'FRAME 70,70,70,80', 'FRAME 80,80,90,80'],
  ['CLS', 'BLOCK -20,-20,10,10', 'BLOCK 250,185,300,300', 'FRAME -5,50,40,100', 'FRAME 200,150,400,170', 'INVERT -1,-1,3,3'],
  ['CLS', 'BLOCK 10.9,10.9,20.2,20.7', 'FRAME 40.5,40.5,60.5,60.5', 'INVERT 3.9,3.9,12.1,12.1'],
  ['CLS', 'BLOCK 300,10,320,30', 'BLOCK 10,300,30,320', 'FRAME 1000,1000,2000,2000', 'INVERT 256,0,257,1'],
  ['CLS', 'BLOCK 7,7,8,8', 'BLOCK 15,15,16,16', 'FRAME 23,23,40,24', 'INVERT 31,31,32,32'],
  ['CLS', 'BLOCK 0,0,7,7', 'BLOCK 8,8,15,15', 'FRAME 16,16,31,31', 'INVERT 32,32,47,47', 'FRAME 248,184,255,191'],
  ['CLS', 'OVER 1', 'BLOCK 10,10,50,40', 'BLOCK 30,20,70,60', 'FRAME 20,20,60,60', 'INVERT 10,10,50,40', 'OVER 0'],
  ['CLS', 'BLOCK 10,10,50,40', 'INVERT 20,20,80,60', 'INVERT 20,20,80,60'],
  ['CLS', 'INK 2', 'BLOCK 10,10,50,40', 'INK 4', 'PAPER 1', 'FRAME 20,20,80,60', 'BRIGHT 1', 'INVERT 5,5,25,25', 'BRIGHT 0', 'FLASH 1', 'BLOCK 100,100,120,120', 'FLASH 0'],
  ['CLS', 'INVERSE 1', 'BLOCK 10,10,50,40', 'INVERSE 0', 'FRAME 60,10,100,40'],
  ['CLS', 'AT 0,0', 'PRINT "HELLO WORLD";', 'INK 2', 'BLOCK 4,4,40,12', 'AT 3,0', 'PRINT "ABC";', 'FRAME 0,20,30,40'],
  ['CLS', 'PLOT 12,12', 'LINE 0,0 TO 60,30', 'INK 3', 'BLOCK 8,8,24,24', 'INK 0', 'FRAME 4,4,28,28'],
  ['CLS', 'BLOCK 10,10,50,40', 'p = POINT(30,25) * 100 + POINT(9,10) * 10 + POINT(51,41)', 'CLS', 'PRINT p'],
  ['CLS', 'BLOCK 10,10,50,40', 'INVERT 10,10,50,40', 'AT 0,0', 'PRINT POINT(30,25);POINT(10,10);ATTR(2,2)'],
  // CPLOT: the low byte, then 63 / 47 at most
  ['CLS', 'CPLOT 0,0', 'CPLOT 63,47', 'CPLOT 10,10', 'CPLOT 11,10', 'CPLOT 31,24'],
  ['CLS', 'CPLOT 64,48', 'CPLOT 100,100', 'CPLOT 300,0', 'CPLOT 0,300', 'CPLOT -1,-1', 'CPLOT -5,2', 'CPLOT 1000,1000'],
  ['CLS', 'CPLOT 2.9,3.9', 'CPLOT 20.5,20.5', 'OVER 1', 'CPLOT 20,20', 'CPLOT 20,20', 'CPLOT 21,20', 'OVER 0'],
  ['CLS', 'INK 2', 'CPLOT 5,5', 'INK 4', 'PAPER 6', 'CPLOT 6,5', 'BRIGHT 1', 'CPLOT 7,5', 'INVERSE 1', 'CPLOT 8,5'],
  // CIRCLE: radius 0, 1, 2, big, off-screen centre, fractions, the low byte of a radius
  ['CLS', 'CIRCLE 128,96,0', 'CIRCLE 50,50,1', 'CIRCLE 60,50,2', 'CIRCLE 70,50,3', 'CIRCLE 80,50,4', 'CIRCLE 90,50,5'],
  ['CLS', 'CIRCLE 128,96,40', 'CIRCLE 128,96,80', 'CIRCLE 128,96,95', 'CIRCLE 128,96,96'],
  ['CLS', 'CIRCLE 128,96,100', 'CIRCLE 0,0,50', 'CIRCLE 255,191,50', 'CIRCLE 255,0,30', 'CIRCLE 0,191,30'],
  ['CLS', 'CIRCLE -10,-10,30', 'CIRCLE 300,300,60', 'CIRCLE 128,-20,40', 'CIRCLE 128,220,40', 'CIRCLE -20,96,40', 'CIRCLE 270,96,40'],
  ['CLS', 'CIRCLE 128.9,96.9,33.7', 'CIRCLE 100.5,100.5,16.5', 'CIRCLE 60,60,0.9'],
  ['CLS', 'CIRCLE 128,96,300', 'CIRCLE 128,96,256', 'CIRCLE 128,96,257', 'CIRCLE 60,60,-5'],
  ['CLS', 'CIRCLE 300,0,30', 'CIRCLE 0,200,30', 'CIRCLE 128,300,30'],
  ['CLS', 'OVER 1', 'CIRCLE 128,96,40', 'CIRCLE 128,96,40', 'CIRCLE 128,96,30', 'OVER 0'],
  ['CLS', 'INK 2', 'CIRCLE 60,60,30', 'INK 4', 'PAPER 6', 'CIRCLE 70,60,30', 'BRIGHT 1', 'FLASH 1', 'CIRCLE 80,60,30'],
  ['CLS', 'AT 0,0', 'PRINT "HELLO WORLD";', 'INK 2', 'CIRCLE 20,10,15', 'AT 2,0', 'PRINT "ABC";'],
  ['CLS', 'CIRCLE 128,96,40', 'p = POINT(168,96) + POINT(128,56) + POINT(128,96)', 'CLS', 'PRINT p'],
  // FILL: empty screen, shapes, nested, text, a seed on a boundary, off-screen seeds, the clash
  ['CLS', 'INK 2', 'FILL 5,5'],
  ['CLS', 'INK 1', 'CIRCLE 128,96,60', 'INK 2', 'FILL 128,96', 'INK 4', 'FILL 5,5'],
  ['CLS', 'INK 1', 'FOR y = 50 TO 100', 'LINE 50,y TO 100,y', 'NEXT y', 'INK 2', 'FILL 60,60'],
  ['CLS', 'INK 1', 'LINE 50,50 TO 100,50', 'LINE 100,50 TO 100,100', 'LINE 100,100 TO 50,100', 'LINE 50,100 TO 50,50', 'INK 2', 'FILL 60,60', 'INK 3', 'FILL 10,10'],
  ['CLS', 'INK 1', 'CIRCLE 100,100,50', 'CIRCLE 100,100,40', 'CIRCLE 100,100,30', 'INK 2', 'FILL 100,100', 'INK 3', 'FILL 100,65', 'INK 4', 'FILL 100,55'],
  ['CLS', 'INK 1', 'LINE 0,0 TO 255,0', 'LINE 255,0 TO 255,191', 'LINE 255,191 TO 0,191', 'LINE 0,191 TO 0,0', 'INK 2', 'FILL 128,96'],
  ['CLS', 'INK 1', 'FOR y = 0 TO 191', 'LINE 0,y TO 255,y', 'NEXT y', 'INK 2', 'FILL 128,96'],
  ['CLS', 'INK 1', 'LINE 0,0 TO 255,191', 'INK 2', 'FILL 200,20', 'INK 3', 'FILL 20,170'],
  ['CLS', 'INK 1', 'LINE 0,96 TO 255,96', 'LINE 128,0 TO 128,191', 'INK 2', 'FILL 10,10', 'INK 3', 'FILL 200,10', 'INK 4', 'FILL 10,150', 'INK 5', 'FILL 200,150'],
  ['CLS', 'INK 2', 'FILL 300,250'],
  ['CLS', 'INK 2', 'FILL -5,-5'],
  ['CLS', 'INK 2', 'FILL 255,191'],
  ['CLS', 'INK 2', 'FILL 0,0', 'INK 3', 'FILL 255,191'],
  ['CLS', 'INK 1', 'PLOT 100,100', 'INK 2', 'FILL 100,100'],
  ['CLS', 'INK 1', 'PLOT 100,100', 'INK 2', 'FILL 101,100'],
  ['CLS', 'INK 1', 'FOR y = 50 TO 100', 'LINE 50,y TO 100,y', 'NEXT y', 'INK 2', 'FILL 70,70', 'INK 3', 'FILL 70,70'],
  ['CLS', 'INK 1', 'FOR y = 50 TO 100', 'LINE 50,y TO 100,y', 'NEXT y', 'INK 2', 'PAPER 5', 'FILL 70,70'],
  ['CLS', 'INK 1', 'CIRCLE 75,75,25', 'INK 2', 'BRIGHT 1', 'FLASH 1', 'FILL 75,75', 'BRIGHT 0', 'FLASH 0'],
  ['CLS', 'INK 1', 'CIRCLE 75,75,25', 'INK 2', 'OVER 1', 'FILL 75,75', 'OVER 0'],
  ['CLS', 'INK 1', 'CIRCLE 75,75,25', 'INK 2', 'INVERSE 1', 'FILL 75,75', 'INVERSE 0'],
  ['CLS', 'AT 0,0', 'PRINT "HELLO WORLD";', 'INK 2', 'FILL 4,4', 'AT 5,0', 'PRINT "ABC";', 'FILL 3,40'],
  ['CLS', 'INK 1', 'CIRCLE 80,80,40', 'INK 2', 'FILL 80,80', 'p = POINT(80,80) * 100 + POINT(40,80) * 10 + POINT(39,80)', 'CLS', 'PRINT p'],
  ['CLS', 'INK 1', 'CIRCLE 128,96,40', 'INK 2', 'FILL 128,96', 'AT 0,0', 'PRINT POINT(128,96);POINT(128,56);POINT(128,55);ATTR(12,16);ATTR(0,0)'],
  // a fill that crosses the cell grid (attribute clash on every touched cell) and one that leaves cell parts alone
  ['CLS', 'INK 1', 'LINE 3,3 TO 60,3', 'LINE 60,3 TO 60,60', 'LINE 60,60 TO 3,60', 'LINE 3,60 TO 3,3', 'PAPER 6', 'INK 2', 'FILL 20,20'],
  ['CLS', 'INK 1', 'LINE 1,1 TO 6,1', 'LINE 6,1 TO 6,6', 'LINE 6,6 TO 1,6', 'LINE 1,6 TO 1,1', 'INK 2', 'FILL 7,7', 'INK 3', 'FILL 0,0'],
  // the stack: a comb and a spiral make many seeds (Leap's stack holds 512, so some overflow it)
  ['CLS', 'INK 1', 'FOR x = 4 TO 250 STEP 4', 'LINE x,0 TO x,170', 'NEXT x', 'INK 2', 'FILL 2,100'],
  ['CLS', 'INK 1', 'FOR y = 2 TO 188 STEP 4', 'LINE 0,y TO 253,y', 'NEXT y', 'INK 2', 'FILL 255,0'],
  ['CLS', 'INK 1', 'FOR x = 2 TO 252 STEP 2', 'LINE x,0 TO x,190', 'NEXT x', 'INK 2', 'FILL 1,95'],
  ['CLS', 'INK 1', 'FOR i = 3 TO 90 STEP 3', 'CIRCLE 128,96,i', 'NEXT i', 'INK 2', 'FILL 0,0', 'INK 3', 'FILL 128,96'],
  ['CLS', 'INK 1', 'FOR i = 0 TO 40', 'PLOT i*6+3,10', 'PLOT i*6,20', 'PLOT i*6+3,30', 'NEXT i', 'INK 2', 'FILL 0,0'],
  // texture: a dotted screen (a fill at T=0 spreads through the dots), filling the dots themselves (T=1)
  ['CLS', 'INK 1', 'FOR y = 0 TO 190 STEP 2', 'FOR x = 0 TO 254 STEP 2', 'PLOT x,y', 'NEXT x', 'NEXT y', 'INK 2', 'FILL 1,1'],
  ['CLS', 'INK 1', 'FOR y = 0 TO 40 STEP 2', 'FOR x = 0 TO 254 STEP 2', 'PLOT x,y', 'NEXT x', 'NEXT y', 'INK 2', 'FILL 2,2'],
  ['CLS', 'INK 1', 'FOR y = 10 TO 100', 'LINE 10,y TO 200,y', 'NEXT y', 'INK 2', 'FILL 50,50', 'INK 3', 'FILL 50,50'],
  ['CLS', 'INK 1', 'CIRCLE 100,100,60', 'CIRCLE 100,100,50', 'LINE 40,100 TO 160,100', 'INK 2', 'FILL 100,60', 'INK 3', 'FILL 100,140'],
  // errors: a wrong count, a value too big
  ['CIRCLE 1,2'],
  ['CLS', 'BLOCK 70000,0,1,1'],
  ['CLS', 'BLOCK 1,2,3'],
  ['CLS', 'CPLOT 1'],
  ['CLS', 'FILL 1,2,3'],
  ['CLS', 'FRAME 1,2,3,4,5'],
  ['CLS', 'INVERT -70000,0,1,1'],
  ['CLS', 'a$ = "x"', 'CIRCLE a$,1,1'],
];
// A fixed-seed generator: the graphics words among CLS, INK, PAPER, BRIGHT, FLASH, OVER, INVERSE, PLOT, LINE, AT + PRINT, POINT, ATTR with off-screen, fractional and negative values.
export function fuzzPrograms(n = 100, seed = 11) {
  let s = seed; const rnd = (k) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return Math.floor(s / 65536) % k; };
  const coord = (max) => { const r = rnd(12); return r < 7 ? rnd(max + 1) : r < 8 ? -rnd(20) : r < 9 ? max + rnd(30) : r < 10 ? rnd(max * 10) / 10 : r < 11 ? -(rnd(10) / 10) : [0, max][rnd(2)]; };
  const out = [];
  for (let p = 0; p < n; p++) {
    const L = [], cnt = 5 + rnd(8), shapes = p % 2 === 0; let ink = 0, paper = 7;   // even: the shapes family (CIRCLE, FILL), odd: the graphics family
    const fix = () => { if (ink === paper) { ink = (paper + 1 + rnd(6)) & 7; if (ink === paper) ink = (paper + 1) & 7; L.push(`INK ${ink}`); } };
    L.push('CLS');
    for (let i = 0; i < cnt; i++) {
      const r = rnd(100);
      if (r < 10) { ink = rnd(8); L.push(`INK ${ink}`); }
      else if (r < 17) { paper = rnd(8); L.push(`PAPER ${paper}`); }
      else if (r < 20) L.push(`BRIGHT ${rnd(2)}`);
      else if (r < 22) L.push(`FLASH ${rnd(2)}`);
      else if (r < 27) L.push(`OVER ${rnd(2)}`);
      else if (r < 30) L.push(`INVERSE ${rnd(2)}`);
      else if (r < 32) L.push('CLS');
      else if (r < 40) { fix(); L.push(`PLOT ${coord(255)}, ${coord(191)}`); }
      else if (r < 48) { fix(); L.push(`LINE ${coord(255)}, ${coord(191)} TO ${coord(255)}, ${coord(191)}`); }
      else if (r < 68) { fix(); L.push(shapes ? `CIRCLE ${coord(255)}, ${coord(191)}, ${coord(70)}` : `${BOX[rnd(3)]} ${coord(255)}, ${coord(191)}, ${coord(255)}, ${coord(191)}`); }
      else if (r < 86) { fix(); L.push(shapes ? (rnd(3) ? `FILL ${coord(255)}, ${coord(191)}` : `CIRCLE ${coord(255)}, ${coord(191)}, ${coord(70)}`) : (rnd(4) ? `${BOX[rnd(3)]} ${coord(255)}, ${coord(191)}, ${coord(255)}, ${coord(191)}` : `CPLOT ${coord(63)}, ${coord(47)}`)); }
      else if (r < 92) { L.push('OVER 0'); fix(); L.push(`AT ${rnd(22)}, ${rnd(30)}`); L.push(`PRINT "${['AB', 'HELLO', 'x', '#7', 'WWWWWWWW'][rnd(5)]}";`); }
      else { L.push('OVER 0'); fix(); L.push(`PRINT POINT(${coord(255)}, ${coord(191)});" ";ATTR(${rnd(24)}, ${rnd(32)})`); }
    }
    out.push(L);
  }
  return out;
}
export const programs = () => [...EDGE_PROGRAMS.map((lines, i) => ({ id: `e${String(i).padStart(2, '0')}`, lines })), ...fuzzPrograms().map((lines, i) => ({ id: `f${String(i).padStart(3, '0')}`, lines }))]
  .map((p) => ({ set: 'p35', ...p, keys: [], maxi: 600_000_000, packages: pkgOf(p.lines), post_lost: false, tags: [] }));
