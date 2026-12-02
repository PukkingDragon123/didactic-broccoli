// The title menu's icons: 20 x 20 hand-pixelled objects (ink outline, 3-4 tones lit from the upper left), one per item,
// never the gacha capsule (owner's rule): the shutter key (New Game), the shop ledger (Continue), the noren (Host Shop),
// a delivery bike (Join Friend), a makimono scroll (Credits), a half-rolled shutter (Visit Shop). '#' ink, '.' clear,
// letters from PAL. Painted into the fuda by src/menu/tags.js.
//   ICONS[name] -> rows      iconPx(name) -> { w, h, d } (RGBA)
export const PAL = {
  '#': 0x1e1418, 'Y': 0xf2cf62, 'y': 0xcf9a2e, 'o': 0x8a5a1c, 'W': 0xc89058, 'w': 0x9a6434, 'v': 0x6a4024, 'V': 0x7e5030, 'B': 0x4e6ab0, 'b': 0x2c3c7c, 'n': 0x1a2250, 'C': 0xf8efd8, 'c': 0xdcc8a0, 'k': 0xa88a60, 'R': 0xe0503c, 'r': 0xb3262a, 'q': 0x781a1e, 'S': 0xdce0e6, 's': 0xa2a8b2, 't': 0x646a76,
};
export const ICONS = {
  // New Game: the shop shutter key on a wooden fob
  key: [
    '..#####.............',
    '.#YYYYY#............',
    '#YY###YY#...........',
    '#Y#...#Y###########.',
    '#Y#...#YYYYYYYYYYYY#',
    '#Y#...#yyyyyyyyyyyy#',
    '#yy###yoooooooooooo#',
    '.#yyyyo#####yo##yo#.',
    '..#####....#yo##oo#.',
    '....r......#oo#####.',
    '....r......####.....',
    '..######............',
    '.#WWrWWW#...........',
    '.#WvWWWw#...........',
    '.#WWWWWw#...........',
    '.#WwvvWw#...........',
    '.#WWWWWw#...........',
    '.#WvWWww#...........',
    '.#wwwwwv#...........',
    '..######............',
  ],
  // Continue: the shop ledger, a ribbon at your page
  ledger: [
    '.###############....',
    '.#nBBBBBBBBBBBB#....',
    '.#nBbbbbbbbbbbb##...',
    '.#nBbbbbbbbbbbb#CC#.',
    '.#nBb########bb#Ck#.',
    '.#nBb#CCCCCC#bb#Ck#.',
    '.#nBb#C####C#bb#Ck#.',
    '.#nBb#CCCCCC#bb#Ck#.',
    '.#nBb#C###CC#bb#Ck#.',
    '.#nBb#CCCCCC#bb#Ck#.',
    '.#nBb########bb#Ck#.',
    '.#nBbbbbbbbbbbb#Ck#.',
    '.#nBbbbbbbbbbbb#Ck#.',
    '.#nbbbbbbbbbbbb#Ck#.',
    '.#nbbbbbbbbbbbb#Ck#.',
    '.#nnnnnnnnnnnnn#Ck#.',
    '.###############Ck#.',
    '..#CCCrRCCCCCCCCkk#.',
    '...###rR###########.',
    '.....#rR#...........',
  ],
  // Host Shop: the noren hung out (open for guests)
  noren: [
    '....................',
    '.##################.',
    '#WWWWWWWWWWWWWWWWWW#',
    '#wwwwwwwwwwwwwwwwwwv',
    '.#BBBBB#BBBBB#BBBBB#',
    '.#bbbbb#bbbbb#bbbbb#',
    '.#bbbbb#bbbbb#bbbbb#',
    '.#bbbbb#bbCbb#bbbbb#',
    '.#bnbbb#bCbCb#bbbnb#',
    '.#bnbbb#CbCbC#bbbnb#',
    '.#bnbbb#bCbCb#bbbnb#',
    '.#bnbbb#bbCbb#bbbnb#',
    '.#bnbbb#bbbbb#bbbnb#',
    '.#bnbbb#bbnbb#bbbnb#',
    '.#bnbbb#bbnbb#bbbnb#',
    '.#nnbbb#bbnbb#bbnnb#',
    '.#nnnnn#nnnnn#nnnnn#',
    '.#######nnnnn#######',
    '........#####.......',
    '....................',
  ],
  // Join Friend: a delivery bike, off to a friend
  bike: [
    '....................',
    '....................',
    '....................',
    '....................',
    '....................',
    '.............#######',
    '..........###s#WwWw#',
    '......####.#t##wWwW#',
    '.....#vvvv###t#WwWw#',
    '......#rRRRRRR######',
    '..####r#R####r####..',
    '.#ssssr#R#.#rsqsss#.',
    '#s###r#s#R#rs#q###s#',
    '#s##tr#s#Rr#s##q##s#',
    '#s#tSqqqqS##s#tSt#s#',
    '#s##t##s####s##t##s#',
    '#s#####s#..#s#####s#',
    '.#sssss#....#sssss#.',
    '..#####......#####..',
    '....................',
  ],
  // Credits: a makimono scroll with its seal
  scroll: [
    '..##.............##.',
    '.#oo#...........#oo#',
    '.#vv#...........#vv#',
    '.#Ww#############Ww#',
    '.#WwCCCCCCCCCCCc#Ww#',
    '.#WwCCCCCCCCCCCc#Ww#',
    '.#WwCCC####C##Cc#Ww#',
    '.#WwCCCCCCCCCCCc#Ww#',
    '##WwCC##C####CCc#Ww#',
    'r#WwCCCCCCCCCCCc#Ww#',
    'r#WwCC####C###Cc#Ww#',
    '#rWwCCCCCCCCCCCc#Ww#',
    '.#WwCC#C###RRRCc#Ww#',
    '.#WwCCCCCCCRrRCc#Ww#',
    '.#WwCCCCCCCRRRCc#Ww#',
    '.#Wwcccccccccccc#Ww#',
    '.#Ww#############Ww#',
    '.#vv#...........#vv#',
    '.#oo#...........#oo#',
    '..##.............##.',
  ],
  // Visit Shop: a half-rolled shutter, the shop lit inside
  shutter: [
    '....................',
    '.##################.',
    '#tttttttttttttttttt#',
    '#tsssssssssssssssst#',
    '#tsssssssssssssssst#',
    '#tSSSSSSSSSSSSSSSSt#',
    '#tsssssssssssssssst#',
    '#tSSSSSSSSSSSSSSSSt#',
    '#tsssssssssssssssst#',
    '#tSSSSSSSSSSSSSSSSt#',
    '#tsssssssssssssssst#',
    '#tSSSSSSS##SSSSSSSt#',
    '#t################t#',
    '#tnnnnnnnnnnnnnnnnt#',
    '#tnnnnYYYnnyyynnnnt#',
    '#tnnnnYYYnnyyynnnnt#',
    '#tnnnnYYYnnyyynnnnt#',
    '#toooooooooooooooot#',
    '#tttttttttttttttttt#',
    '.##################.',
  ],
};
const cache = new Map();
export function iconPx(name) {
  if (cache.has(name)) return cache.get(name);
  const rows = ICONS[name];
  if (!rows) return null;
  const w = rows[0].length, h = rows.length, d = new Uint8ClampedArray(w * h * 4);
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const c = PAL[ch];
    if (c == null) return;
    const i = (y * w + x) * 4;
    d[i] = (c >> 16) & 255; d[i + 1] = (c >> 8) & 255; d[i + 2] = c & 255; d[i + 3] = 255;
  }));
  const px = { w, h, d };
  cache.set(name, px);
  return px;
}
