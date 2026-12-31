/* ============================================================
   LEVELS — 15 handcrafted jobs + endless contract generator
   Legend: # wall  . floor  w water  x crate  v vent  D door  L keycard door
           H lockpick door  B blast door  V vault  T terminal  S safe  P start
           X extraction  R reinforcements  K keycard  $ loot  o light  C camera
           - | timed laser   ~ : always-on laser   a-u (not o) patrol waypoints
   ============================================================ */
const DISTRICTS = [
  { id: 'docks', name: 'The Docks', need: 0, desc: 'Rusty warehouses and container yards on the night shift. Lazy guards, bad lighting. A good place to learn the trade.' },
  { id: 'tower', name: 'Financial Tower', need: 8, desc: 'Glass, marble and money. Bright lobbies, more cameras, blast doors that seal when things get hot.' },
  { id: 'orbital', name: 'Orbital Bank', need: 20, desc: 'A vault in low orbit. Always-on laser grids, sharp-eyed guards and almost no shadows. The big score.' }
];
const LEVELS = [
  /* ------------------------------- THE DOCKS ------------------------------- */
  {
    id: 'd1', district: 0, name: 'Pier 9 Warehouse', pay: 600, par: 150, diffIdx: 0, detect: 0.85, pal: 'docks', lightHue: 190,
    brief: 'A sleepy warehouse with a small office vault. Learn to sneak.',
    intro: 'Two guards and one lazy lookout. Crouch (C) in the dark, sneak behind a guard and press E for a takedown. Vault is in the south-east office.',
    guards: ['ab', 'c', 'de'],
    map: [
      '################################',
      '#wwwwwwwwwwwwwwwwwwwwwwwwwwwwww#',
      '#XX..P....o.......a.......b....#',
      '#XX............................#',
      '#######D##########.#####D#######',
      '#.........#..............#.....#',
      '#..$...o..#..xx......xx..#..$..#',
      '#.........D......o.......#.....#',
      '#..c......#..xx......xx..D..o..#',
      '#.........#..............#.....#',
      '#####D#####......d.......#######',
      '#.........#..............#.....#',
      '#..o...$..#######D########..V..#',
      '#.........D.....e........D.....#',
      '#.........#.............o#.....#',
      '################################'
    ]
  },
  {
    id: 'd2', district: 0, name: 'Cold Storage', pay: 800, par: 180, diffIdx: 1, detect: 0.9, pal: 'docks', lightHue: 200, terms: ['cams'],
    brief: 'A refrigerated depot watched by cameras. Find the security terminal.',
    intro: 'Cameras sweep the freezer hall. Hack the terminal in the west office to shut them all down, or time your moves.',
    guards: ['ab', 'c', 'd', 'ef'],
    map: [
      '##################################',
      '#........#.........o.......#.....#',
      '#..T.....#.................#..V..#',
      '#....o...D...xxxx...xxxx...D.....#',
      '#........#...xxxx...xxxx...#C....#',
      '#........#....a.........b..#..o..#',
      '####D#####.................#.....#',
      '#........#...xxxx...xxxx...###D###',
      '#..c.....D...xxxx...xxxx...D.....#',
      '#....$...#C.......o........#..$..#',
      '#........#.................#..d..#',
      '#####D########D#############.....#',
      '#XX.P.................e....#.....#',
      '#XX......o......f..........D..o..#',
      '##################################'
    ]
  },
  {
    id: 'd3', district: 0, name: 'Customs Office', pay: 1000, par: 210, diffIdx: 2, detect: 0.95, pal: 'docks', lightHue: 40, terms: ['recon'], safeValue: 450,
    brief: 'Seized goods behind keycard doors. The supervisor keeps the card.',
    intro: 'The vault room needs the keycard from the supervisor\'s office (north-west). There is a safe in the archive behind a locked door.',
    guards: ['a', 'bc', 'de', 'g', 'fh'],
    map: [
      '####################################',
      '#..........#............#..........#',
      '#..K....o..#..x..x..o...#....V.....#',
      '#..........#............#..........#',
      '#....a.....#..x..x..b...#C.........#',
      '#..........D............L......o...#',
      '#..........#.c..........#..........#',
      '#####D###########D#############L####',
      '#XX..............o.................#',
      '#XXP....d.......................e..#',
      '#..................................#',
      '#####H##########D##########D########',
      '#..........#............#..........#',
      '#..S....o..#..T.....o...#..x.x.x...#',
      '#..........#............#..........#',
      '#..$..$....D.....$......D..x.x.x.$.#',
      '#..........#.....g......#..f.......#',
      '#..........#............#.......h..#',
      '####################################'
    ]
  },
  {
    id: 'd4', district: 0, name: 'Container Yard', pay: 1300, par: 240, diffIdx: 3, detect: 1.0, pal: 'docks', lightHue: 190, terms: ['lasers'], laser: [2.2, 1.6],
    brief: 'Stacks of containers and a laser-guarded customs vault. Try the vents.',
    intro: 'The vault building has a laser hall. Wait for the beams to blink off, hack the laser terminal, or crawl in through the vent on its west wall.',
    guards: ['ab', 'cd', 'eg', 'f', 'h'],
    map: [
      '########################################',
      '#wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww#',
      '#wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww#',
      '#XX...o.........a..........o......b....#',
      '#XX....................................#',
      '#P..........................############',
      '#..xxxx..xxxx...xxxx..xxxx..#....T.....#',
      '#..xxxx..xxxx...xxxx..xxxx..#..o.......#',
      '#..........o..c............C#......h...#',
      '#...........................#..........#',
      '#..xxxx..xxxx...xxxx..xxxx..###D########',
      '#..xxxx..xxxx...xxxx..xxxx..#...|..|...#',
      '#...d...................e...#...|..|...#',
      '#............o..............D...|..|...#',
      '#..xxxx..xxxx...xxxx..xxxx..#...|..|...#',
      '#..xxxx..xxxx...xxxx..xxxx..#...|..|.o.#',
      '#...........................########D###',
      '#....f.........o......g.....#C.........#',
      '#..xxxx..xxxx...xxxx..xxxx..#..........#',
      '#..xxxx..xxxx...xxxx..xxxx..v..........#',
      '#..$........................#....V.....#',
      '#...........$...........$...#..$...o...#',
      '#R..........................############',
      '########################################'
    ]
  },
  {
    id: 'd5', district: 0, name: "Harbor Master's Office", pay: 1700, par: 300, diffIdx: 4, detect: 1.0, pal: 'docks', lightHue: 40, terms: ['cams'], laser: [2.4, 1.4], safeValue: 600,
    brief: 'The boss of the docks keeps the real money here. Everything you have learned, at once.',
    intro: 'Keycard sits behind a laser grid (or crawl the vent from the west room). The vault room is keycard locked. Blast doors seal at heat ★★.',
    guards: ['ab', 'c', 'd', 'ep', 'f', 'gq'],
    map: [
      '##########################################',
      '#wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww#',
      '#XX..o.........a................b....o.R#',
      '#XX.....................................#',
      '#P..xxx..xxx..######D######..xxx..xxx...#',
      '#............C#..........C#.............#',
      '#..c..........#.T.....p...#....o....d...#',
      '#.............D....o......D.............#',
      '#..xxx..xxx...#..........#..xxx..xxx....#',
      '#.........o...#....e.....#..............#',
      '#######D#######B########H################',
      '#.........#..........#.........#........#',
      '#.$...o...#----------#...o.....#...S....#',
      '#.........#..........#.........L........#',
      '#..f......v..........v....g....#..V..o..#',
      '#.........#..K...o...#.......q.#........#',
      '##########################################'
    ]
  },
  /* ---------------------------- FINANCIAL TOWER ---------------------------- */
  {
    id: 'f1', district: 1, name: 'Lobby Night Shift', pay: 2200, par: 270, diffIdx: 5, detect: 1.0, pal: 'tower', lightHue: 210, terms: ['lights'], safeValue: 700, lootValue: 160,
    brief: 'A marble lobby lit like a stage. Kill the lights, then walk in.',
    intro: 'The lobby is bright. Hack the terminal in the east office (locked door) to black out the whole floor, or use Shock Darts. The vault room has a blast door.',
    guards: ['a', 'bc', 'de', 'fg', 'h'],
    map: [
      '########################################',
      '#........#....................#........#',
      '#..S..o..D.......o......o.....#...V....#',
      '#........#....................#........#',
      '#....a...#..xx....xxxx....xx..#C....o..#',
      '######B###....................####B#####',
      '#........C......b......c.......C.......#',
      '#..o...........................o.......#',
      '#........xxxxxx........xxxxxx..........#',
      '#....d...xxxxxx...o....xxxxxx.....e....#',
      '#..............................o.......#',
      '#####D#######D######~~######D#########D#',
      '#.........#....................#.......#',
      '#..$...o..#.......f....g.......#...T...#',
      '#.........#.....o..............H.......#',
      '#XX.......D....................#...h...#',
      '#XXP......#....$.........R.....#....o..#',
      '########################################'
    ]
  },
  {
    id: 'f2', district: 1, name: 'Server Floor', pay: 2600, par: 300, diffIdx: 6, detect: 1.05, pal: 'tower', lightHue: 160, ambient: 0.1, terms: ['cams', 'recon'], laser: [2.0, 1.5],
    brief: 'Rows of humming server racks in near darkness. Perfect for a ghost.',
    intro: 'It is dark between the racks, but the cameras see well. Two terminals: cameras off and a guard tracker. Lasers guard the vault aisle.',
    guards: ['ab', 'cd', 'ef', 'gh', 'i', 'jk'],
    map: [
      '##########################################',
      '#XX.....#................................#',
      '#XXP....D..xxxxxx..xxxxxx..xxxxxx..xxxx..#',
      '#.......#...a...............b............#',
      '#.......#..xxxxxx..xxxxxx..xxxxxx..xxxx..#',
      '#...o...#................................#',
      '#.......#..xxxxxx..xxxxxx..xxxxxx..xxxx..#',
      '####D####....c.............o.....d.......#',
      '#..T....#..xxxxxx..xxxxxx..xxxxxx..xxxx..#',
      '#.......D...........o....................#',
      '#..e....#######D############D#############',
      '#.......#..........#.......C#...........C#',
      '#..o....v..........#........|...........:#',
      '#...f...#....g.....D........|....V......:#',
      '#.......#..........#...i....|...........:#',
      '#.T.....#.o...$....#........|.....o.....:#',
      '#.......#.......h..#....j...#$.......k...#',
      '##########################################'
    ]
  },
  {
    id: 'f3', district: 1, name: 'Executive Suites', pay: 3000, par: 330, diffIdx: 7, detect: 1.1, pal: 'tower', lightHue: 30, terms: ['blast'], safeValue: 800, lootValue: 180,
    brief: 'Corner offices full of safes. The CEO keeps the vault card on their desk.',
    intro: 'Locked offices hide safes. Find the keycard in the CEO office (north-east), then reach the vault. A lockdown terminal stops the blast doors sealing.',
    guards: ['ab', 'c', 'de', 'f', 'gh', 'i'],
    map: [
      '############################################',
      '#.........#.........#.........#...........#',
      '#..S..o...#...S..o..#..S...o..#....K..o...#',
      '#.........#.........#.........#...........#',
      '#.........#....c....#.........#.....f.....#',
      '####H#########H#########H#########B########',
      '#..........................................#',
      '#..a......o..........b.........o...........#',
      '#..........................................#',
      '#####D#######L#######D#########B######D####',
      '#...g...#.........#.........#.......#.....#',
      '#..$....#..xxxxx..#....T....#...V...#..$..#',
      '#....o..#..xxxxx..#..o......#.......#..o..#',
      '#.......#....d....D....e....#C...i..H.....#',
      '#.......B.........#.........#.......#.....#',
      '#XX.....#..o......#..h......#...o...#.....#',
      '#XXP....#.........#........R#.......#.....#',
      '############################################'
    ]
  },
  {
    id: 'f4', district: 1, name: 'Trading Floor', pay: 3500, par: 330, diffIdx: 8, detect: 1.15, pal: 'tower', lightHue: 200, terms: ['lasers', 'cams'], lootValue: 200,
    brief: 'An open floor of desks, glass and cameras. The vault sits behind solid laser grids.',
    intro: 'Always-on lasers seal the vault: hack the laser terminal (south-west) or blast them with an EMP. Cameras everywhere: the second terminal kills them.',
    guards: ['ab', 'cd', 'ef', 'g', 'hi', 'j', 'k'],
    map: [
      '##############################################',
      '#XX.....#.................................C..#',
      '#XXP....D..x.x.x..x.x.x....o....x.x.x..x.x.x.#',
      '#.......#...a........................b.......#',
      '#....o..#..x.x.x..x.x.x.........x.x.x..x.x.x.#',
      '#.......#.....................o..............#',
      '####D####C.....c....x.x.x...x.x.x.....d......#',
      '#.......#......o.............................#',
      '#..T....#..x.x.x..x.x.x....e....x.x.x..x.x.x.#',
      '#.......D...........................f........#',
      '#...g...#..x.x.x..x.x.x.........x.x.x..x.x.x.#',
      '#.......#................o...................#',
      '#########~~#####D########D###########~~#######',
      '#.......#......#.........#..........#........#',
      '#..T....#..h...#....V....#...j......#...$....#',
      '#....o..D......#C........#.......o..D...k....#',
      '#.......#...i..#.........#..........#.....o..#',
      '#.......#..$...#....$....#......$...#........#',
      '##############################################'
    ]
  },
  {
    id: 'f5', district: 1, name: 'Penthouse Vault', pay: 4200, par: 390, diffIdx: 9, detect: 1.2, pal: 'tower', lightHue: 45, terms: ['cams', 'blast', 'lights'], laser: [2.0, 1.4], safeValue: 1000, lootValue: 220,
    brief: 'The top floor. Private security, blast doors, lasers and a three-layer vault... almost.',
    intro: 'Three terminals: cameras, lockdown override and lights. The keycard is in the security office (west). The vault wing is behind timed lasers and blast doors.',
    guards: ['ab', 'c', 'de', 'fg', 'h', 'ij', 'k', 'lm'],
    map: [
      '################################################',
      '#.........#.................#..................#',
      '#..T...o..#...x.......x.....#....o......S......#',
      '#....a....D...x...o...x.....B..................#',
      '#..K......#...x.......x.....#..xxxx....xxxx....#',
      '#.........#......b..........#....f.........g...#',
      '######D########D#######D#####......xxxx........#',
      '#.....................c.....#C...........o.....#',
      '#..o.........d.........o....###B###########D####',
      '#.........................e.#.........#........#',
      '#XX.........................#--------.#...h....#',
      '#XXP........................#.........L..o.....#',
      '#####D#######H##########D####.........#........#',
      '#.........#........#........#....V....#......T.#',
      '#...i..o..#..S..o..#..T..k..#.........#........#',
      '#.........#........#........#C...o....#..m.....#',
      '#..j......v........#.....$..#......l..#....R...#',
      '################################################'
    ]
  },
  /* ------------------------------ ORBITAL BANK ------------------------------ */
  {
    id: 'o1', district: 2, name: 'Docking Ring', pay: 5000, par: 360, diffIdx: 10, detect: 1.2, pal: 'orbital', lightHue: 280, ambient: 0.13, terms: ['lasers', 'recon'], laser: [1.9, 1.5], lootValue: 260,
    brief: 'Board the station through the cargo ring. Solid laser gates everywhere.',
    intro: 'Always-on laser gates block the ring. EMP them, crawl the maintenance vents, or hack the laser terminal in the cargo office.',
    guards: ['ab', 'cd', 'ef', 'g', 'hi', 'j', 'k'],
    map: [
      '##############################################',
      '#XX......#..........o..........#.............#',
      '#XXP.....D....a................D....o....b...#',
      '#........#..........x..x.......#.............#',
      '#...o....#####~~#########~~#####....xx..xx...#',
      '#........#.......#.......#.....#.............#',
      '######D###...c...#..T....#..d..######D########',
      '#.........#......#...o...#.....#.............#',
      '#..o......v......D.......D.....v.....e.......#',
      '#.........#......#.......#.....#...........f.#',
      '#....g....#####:#####v#######:##....o........#',
      '#.........#.................................C#',
      '#.........#...h.....o..........i.............#',
      '#.....$...#..................................#',
      '##D########---######--------######---##H######',
      '#..........#.......#........#......#.........#',
      '#..T....o..#...j...#...V....#......#..S..k...#',
      '#..........#.......#....o...#..$...#.........#',
      '##############################################'
    ]
  },
  {
    id: 'o2', district: 2, name: 'Zero-G Archive', pay: 5800, par: 390, diffIdx: 11, detect: 1.25, pal: 'orbital', lightHue: 300, ambient: 0.09, terms: ['recon', 'cams'], lootValue: 280, safeValue: 1200,
    brief: 'Endless dark stacks of bearer bonds. Many guards, few lights.',
    intro: 'The archive is a maze of dark stacks. Lots of guards patrol it. Use the darkness, decoys and the guard tracker terminal.',
    guards: ['ab', 'cd', 'ef', 'gh', 'ij', 'kl', 'm', 'np'],
    map: [
      '##############################################',
      '#XX.....#...................................C#',
      '#XXP....D..xxxx.xxxx.xxxx...xxxx.xxxx.xxxx...#',
      '#.......#..xxxx.xxxx.xxxx...xxxx.xxxx.xxxx...#',
      '#..T....#.......a..........o.........b.......#',
      '#.......#..xxxx.xxxx.xxxx...xxxx.xxxx.xxxx...#',
      '###D#####..xxxx.xxxx.xxxx...xxxx.xxxx.xxxx...#',
      '#.......#..c..............d..................#',
      '#..o....#..xxxx.xxxx.xxxx...xxxx.xxxx.xxxx...#',
      '#.......D..xxxx.xxxx.xxxx...xxxx.xxxx.xxxx...#',
      '#...e...#...........o.......f...........g....#',
      '#.......#..xxxx.xxxx.xxxx...xxxx.xxxx.xxxx...#',
      '#.......#..xxxx.xxxx.xxxx...xxxx.xxxx.xxxx...#',
      '#.......#....h..............i.............o..#',
      '#####H###########D##############D###########D#',
      '#.......#..........#.........#.......#.......#',
      '#..S..o.#..j....T..#....V....#...k...v...$...#',
      '#.......#....o.....#C........#..o..m.#..n....#',
      '#..$....D....l.....D.....p...D.......#...o...#',
      '##############################################'
    ]
  },
  {
    id: 'o3', district: 2, name: 'Security Spine', pay: 6600, par: 420, diffIdx: 12, detect: 1.3, pal: 'orbital', lightHue: 260, ambient: 0.12, terms: ['lasers', 'blast', 'cams'], laser: [1.8, 1.3], lootValue: 300,
    brief: 'One long armored corridor through the heart of the station. Timing is everything.',
    intro: 'The spine is a gauntlet of blinking lasers and cameras. Side rooms hold terminals and loot. Blast doors split the spine into sections.',
    guards: ['a', 'c', 'de', 'fg', 'h', 'ij', 'k', 'lm'],
    map: [
      '##################################################',
      '#.......#.........#..........#.........#.........#',
      '#..T....#...a.....#...S....o.#....c....#..T...o..#',
      '#....o..#.........#..........#.........#.........#',
      '###D#########D#########D##########D########D######',
      '#XX..C...|....B....C...|....B....C...|....B....C.#',
      '#XXP.....|....B........|....B........|....B......#',
      '#........|....B..d.....|....B.....f..|....B......#',
      '#..e.....|....B........|....B........|....B....g.#',
      '###D#########D#########D######L###D########D######',
      '#.......#.........#..........#.........#.........#',
      '#..$..o.#..h...$..#....i.....#...V.....#...$..o..#',
      '#.......#.........v...o......#.........#.....k...#',
      '#...K...#....o....#.......j..#...o...l.#.........#',
      '#.......#.........#..........#.........#....m..R.#',
      '##################################################'
    ]
  },
  {
    id: 'o4', district: 2, name: 'Reactor Deck', pay: 7500, par: 450, diffIdx: 13, detect: 1.35, pal: 'orbital', lightHue: 20, ambient: 0.11, terms: ['lights', 'lasers', 'recon'], laser: [1.8, 1.2], lootValue: 320, safeValue: 1400,
    brief: 'The reactor core glows hot. Guards ring it. The vault hides behind the coolant loops.',
    intro: 'A bright reactor core sits in the middle. Go around through the dark coolant tunnels (vents) or cut the lights first. Keycard is in the engineering bay.',
    guards: ['ab', 'cd', 'ef', 'gh', 'ij', 'k', 'lm', 'n', 'pq'],
    map: [
      '##################################################',
      '#XX.....#.........................#..............#',
      '#XXP....D....a...........b........D...c....T.....#',
      '#.......#.........o...............#.........o....#',
      '#..o....#####D###############D#####..............#',
      '#.......#..........#.....#.........#....d........#',
      '####D####..e.......#..o..#......f..####D##########',
      '#.......#..........~.....~.........#.............#',
      '#..K....v..xxxx....#.....#...xxxx..v...g.....h...#',
      '#.......#..xxxx....#..o..#...xxxx..#.............#',
      '#....i..#..........###:###.........#.....o.......#',
      '#.......#....j.....................#.............#',
      '###D#####...........k..............######L########',
      '#.......#..xxxx...............xxxx.#.............#',
      '#..T....#..xxxx....o..........xxxx.:.....V.......#',
      '#....o..D..........l......m........:.............#',
      '#.......#..........................#C.......n....#',
      '#..S....#..$...........p.....q.$...#....o........#',
      '##################################################'
    ]
  },
  {
    id: 'o5', district: 2, name: 'The Core Vault', pay: 10000, par: 540, diffIdx: 14, detect: 1.4, pal: 'orbital', lightHue: 320, ambient: 0.12, terms: ['cams', 'lasers', 'blast', 'recon'], laser: [1.7, 1.2], lootValue: 380, safeValue: 1800,
    brief: 'The heart of the Orbital Bank. Every trick in the book, and a three-layer vault.',
    intro: 'Final job. Four terminals, keycard doors, solid laser gates, blast doors and a heavy guard force. Plan your route on the map (Tab).',
    guards: ['ab', 'cd', 'ef', 'gh', 'ij', 'kl', 'm', 'n', 'pq', 's'],
    map: [
      '####################################################',
      '#XX.....#..............#...........#...............#',
      '#XXP....D....a.........D.....o.....D....b.....T....#',
      '#.......#.......o......#...........#........o......#',
      '#..o....#..x.x.x.x.....#..C....c...#...x.x.x.x.....#',
      '#.......#..............#####B#######...............#',
      '####D######D########.......d.......########D########',
      '#..........#...............................#.......#',
      '#..T....o..#..xxxx....e.......f....xxxx....#...S...#',
      '#..........#..xxxx.................xxxx....H.......#',
      '#....g.....D...........o.....o.............#....o..#',
      '#..........#..xxxx......h..........xxxx....#.......#',
      '#####v######..xxxx.................xxxx....###D#####',
      '#..........#.........i.......j.............#.......#',
      '#..K.......#####~~######L#########~~########...k...#',
      '#....o.....#.............#.........#.......v.......#',
      '#..........#..l.......$..#....V....#..T....#..o..$.#',
      '#.....m....B.........o...B.........#....n..#.......#',
      '#..$.......#.p.......q...#C...o....#.......#.s...R.#',
      '####################################################'
    ]
  }
];
LEVELS.forEach(l => { l.districtName = DISTRICTS[l.district].name; });

/* ---------------- endless contracts: rooms built from templates ---------------- */
const CONTRACT_WORDS = [['Silent', 'Neon', 'Midnight', 'Glass', 'Velvet', 'Chrome', 'Static', 'Black', 'Cobalt', 'Ghost', 'Hollow', 'Iron'], ['Ledger', 'Exchange', 'Holdings', 'Depot', 'Mint', 'Archive', 'Reserve', 'Trust', 'Annex', 'Freight', 'Clinic', 'Gallery']];
function contractName(n) { const r = mulberry(n * 7919 + 17); return pick2(CONTRACT_WORDS[0], r) + ' ' + pick2(CONTRACT_WORDS[1], r); }
function pick2(a, r) { return a[Math.floor(r() * a.length)]; }
function contractPay(n) { return 1500 + n * 450; }
function makeContract(n, seed) {
  if (seed == null) seed = (save.contracts.seed && save.contracts.seedN === n) ? save.contracts.seed : (Math.random() * 1e9) | 0;
  save.contracts.seed = seed; save.contracts.seedN = n; saveDirty = true;
  for (let attempt = 0; attempt < 40; attempt++) {
    const def = genContract(n, seed + attempt * 101);
    if (def) { def.seed = seed; return def; }
  }
  return Object.assign({}, LEVELS[0], { id: 'c' + n, contract: true, n, name: 'Contract #' + (n + 1) });
}
function genContract(n, seed) {
  const r = mulberry(seed);
  const ri = (a, b) => a + Math.floor(r() * (b - a + 1));
  const cols = 3 + Math.min(2, Math.floor(n / 3)), rows = 2 + Math.min(2, Math.floor(n / 4));
  const CW = 10, CH = 8; // cell incl. one wall line
  const w = cols * CW + 1, h = rows * CH + 1;
  const m = []; for (let y = 0; y < h; y++) m.push(new Array(w).fill('#'));
  const set = (x, y, c) => { if (x > 0 && y > 0 && x < w - 1 && y < h - 1) m[y][x] = c; };
  const get = (x, y) => (m[y] && m[y][x]) || '#';
  // carve rooms
  for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) for (let y = 1; y < CH; y++) for (let x = 1; x < CW; x++) set(cx * CW + x, cy * CH + y, '.');
  // spanning tree with extra loops
  const id = (cx, cy) => cy * cols + cx;
  const seen = new Set([0]); const stack = [[0, 0]]; const edges = [];
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [cx + dx, cy + dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < cols && y < rows && !seen.has(id(x, y)));
    if (!nb.length) { stack.pop(); continue; }
    const [nx, ny] = nb[Math.floor(r() * nb.length)];
    seen.add(id(nx, ny)); edges.push([cx, cy, nx, ny, true]); stack.push([nx, ny]);
  }
  for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    if (cx < cols - 1 && r() < 0.35 && !edges.some(e => (e[0] === cx && e[1] === cy && e[2] === cx + 1 && e[3] === cy) || (e[2] === cx && e[3] === cy && e[0] === cx + 1 && e[1] === cy))) edges.push([cx, cy, cx + 1, cy, false]);
    if (cy < rows - 1 && r() < 0.35 && !edges.some(e => (e[0] === cx && e[1] === cy && e[2] === cx && e[3] === cy + 1) || (e[2] === cx && e[3] === cy && e[0] === cx && e[1] === cy + 1))) edges.push([cx, cy, cx, cy + 1, false]);
  }
  const doors = [];
  for (const [ax, ay, bx, by, tree] of edges) {
    let x, y;
    if (ay === by) { x = Math.max(ax, bx) * CW; y = ay * CH + ri(2, CH - 2); }
    else { y = Math.max(ay, by) * CH; x = ax * CW + ri(2, CW - 2); }
    let c = 'D';
    const roll = r();
    if (!tree && n >= 2 && roll < 0.3) c = 'v';
    else if (n >= 1 && roll < 0.18) c = 'H';
    else if (!tree && n >= 3 && roll < 0.5) c = 'B';
    set(x, y, c); doors.push([x, y]);
  }
  // room templates
  const cells = []; for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) cells.push([cx, cy]);
  const nearDoor = (x, y) => doors.some(([dx, dy]) => Math.abs(dx - x) + Math.abs(dy - y) <= 2);
  const startCell = [0, rows - 1];
  // farthest cell from start by BFS over edges
  const dist = {}; dist[id(...startCell)] = 0; const q = [startCell];
  while (q.length) { const [cx, cy] = q.shift(); for (const e of edges) { let o = null; if (e[0] === cx && e[1] === cy) o = [e[2], e[3]]; else if (e[2] === cx && e[3] === cy) o = [e[0], e[1]]; if (o && dist[id(...o)] == null) { dist[id(...o)] = dist[id(cx, cy)] + 1; q.push(o); } } }
  let vaultCell = cells[0], bd = -1; for (const c of cells) { const d = dist[id(...c)] || 0; if (d > bd || (d === bd && r() < 0.5)) { bd = d; vaultCell = c; } }
  const free = (cx, cy) => { const out = []; for (let y = 2; y < CH - 1; y++) for (let x = 2; x < CW - 1; x++) { const X = cx * CW + x, Y = cy * CH + y; if (get(X, Y) === '.' && !nearDoor(X, Y)) out.push([X, Y]); } return out; };
  const place = (cx, cy, c) => { const f = free(cx, cy); if (!f.length) return null; const p = f[Math.floor(r() * f.length)]; set(p[0], p[1], c); return p; };
  const guardTiles = [];
  for (const [cx, cy] of cells) {
    const isStart = cx === startCell[0] && cy === startCell[1], isVault = cx === vaultCell[0] && cy === vaultCell[1];
    const t = isStart ? 'start' : isVault ? 'vault' : pick2(['office', 'storage', 'laser', 'dark', 'hall', 'camera'], r);
    const X0 = cx * CW, Y0 = cy * CH;
    if (t === 'start') {
      set(X0 + 1, Y0 + CH - 1, 'X'); set(X0 + 2, Y0 + CH - 1, 'X'); set(X0 + 1, Y0 + CH - 2, 'X'); set(X0 + 2, Y0 + CH - 2, 'X');
      set(X0 + 3, Y0 + CH - 1, 'P'); set(X0 + 6, Y0 + 2, 'o');
      continue;
    }
    if (t === 'office' || t === 'vault') { for (let k = 0; k < 2; k++) place(cx, cy, 'x'); place(cx, cy, 'o'); }
    if (t === 'storage') { for (let k = 0; k < 4; k++) { const p = place(cx, cy, 'x'); if (p && r() < 0.6 && get(p[0] + 1, p[1]) === '.' && !nearDoor(p[0] + 1, p[1])) set(p[0] + 1, p[1], 'x'); } if (r() < 0.5) place(cx, cy, 'o'); }
    if (t === 'hall') { place(cx, cy, 'o'); if (r() < 0.5) place(cx, cy, 'o'); }
    if (t === 'dark') { place(cx, cy, 'x'); }
    if (t === 'camera') { set(X0 + 1, Y0 + 1, 'C'); place(cx, cy, 'o'); }
    if (t === 'laser') {
      // a timed laser line across the middle of the room (always passable when off)
      const yy = Y0 + Math.floor(CH / 2); let ok = true; for (let x = 1; x < CW; x++) if (nearDoor(X0 + x, yy)) ok = false;
      if (ok) for (let x = 1; x < CW; x++) set(X0 + x, yy, '-'); else place(cx, cy, 'o');
    }
    if (isVault) { const p = place(cx, cy, 'V'); if (!p) return null; if (n >= 2) set(X0 + CW - 1, Y0 + 1, 'C'); }
    // loot & guards
    const lootN = ri(0, 2); for (let k = 0; k < lootN; k++) place(cx, cy, '$');
    if (r() < 0.25 + n * 0.02) place(cx, cy, 'S');
  }
  // terminals
  const termEffects = shuffle(['cams', 'lasers', 'recon', 'lights', 'blast'], r);
  const terms = [];
  const tn = 1 + (n >= 3 ? 1 : 0);
  for (let k = 0; k < tn; k++) { const c = cells[ri(0, cells.length - 1)]; if (c === vaultCell) continue; if (place(c[0], c[1], 'T')) terms.push(termEffects[k]); }
  // reinforcement point near start
  set(startCell[0] * CW + CW - 2, startCell[1] * CH + CH - 1, 'R');
  // guards: 2-3 waypoints across rooms
  const gN = Math.min(11, 3 + Math.floor(n * 0.7));
  for (let k = 0; k < gN; k++) {
    const pts = [], hops = r() < 0.25 ? 1 : ri(2, 3);
    for (let j = 0; j < hops; j++) {
      const c = cells[ri(0, cells.length - 1)];
      if (c[0] === startCell[0] && c[1] === startCell[1]) continue;
      const f = free(c[0], c[1]); if (!f.length) continue; pts.push(f[Math.floor(r() * f.length)]);
    }
    if (pts.length) guardTiles.push(pts);
  }
  const map = m.map(row => row.join(''));
  // shift terminal effects into map order (parser reads row-major)
  const termOrder = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (map[y][x] === 'T') termOrder.push(termOrder.length);
  const def = {
    id: 'c' + n, contract: true, n, name: 'Contract #' + (n + 1) + ': ' + contractName(n), districtName: 'Contract', pal: 'contract', lightHue: 150,
    pay: contractPay(n), par: 150 + cols * rows * 14, diffIdx: Math.min(14, 2 + n), detect: Math.min(1.45, 0.95 + n * 0.04), ambient: 0.14,
    terms, guards: [], guardTiles, map, laser: [2.2 - Math.min(0.6, n * 0.05), 1.5], lootValue: 120 + n * 20, safeValue: 400 + n * 80,
    brief: 'Random building.', intel: 'A randomly generated building. Threat level ' + Math.min(10, 1 + Math.floor(n / 2)) + '. Vault location unknown: explore.'
  };
  return validateDef(def) ? def : null;
}

/* ---------------- level validation (also used for contracts) ---------------- */
function validateDef(def, report) {
  const errs = [];
  const rows = def.map, h = rows.length, w = Math.max(...rows.map(r => r.length));
  const at = (x, y) => (rows[y] && rows[y][x]) || '#';
  let P = null, V = null; const need = []; let K = null; const wps = {};
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = at(x, y);
    if (c === 'P') P = [x, y]; if (c === 'V') V = [x, y]; if (c === 'K') K = [x, y];
    if ('XT$S'.includes(c)) need.push([x, y, c]);
    if (WP_CHARS.includes(c)) wps[c] = [x, y];
    if ((x === 0 || y === 0 || x === w - 1 || y === h - 1) && c !== '#') errs.push('open border at ' + x + ',' + y);
  }
  if (!P) errs.push('no start'); if (!V) errs.push('no vault');
  if (!need.some(n => n[2] === 'X')) errs.push('no exit');
  const solid = c => '#wxVTS'.includes(c) || c === ' ';
  const flood = (withKey) => {
    const seen = new Set(), q = [P]; seen.add(P[1] * w + P[0]);
    while (q.length) {
      const [x, y] = q.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, c = at(nx, ny), k = ny * w + nx;
        if (seen.has(k) || solid(c)) continue;
        if (c === 'L' && !withKey) continue;
        // lasers count as passable (timed) - always-on needs gadgets but terminals exist
        seen.add(k); q.push([nx, ny]);
      }
    }
    return seen;
  };
  if (P) {
    const s0 = flood(false);
    const hasL = rows.some(r => r.includes('L'));
    if (hasL && !K) errs.push('keycard door but no keycard');
    if (K && !s0.has(K[1] * w + K[0])) errs.push('keycard unreachable without key');
    const s1 = flood(true);
    const adj = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => s1.has((y + dy) * w + x + dx));
    if (V && !adj(V[0], V[1])) errs.push('vault unreachable');
    for (const [x, y, c] of need) { if (c === 'X' || c === '$') { if (!s1.has(y * w + x)) errs.push(c + ' unreachable at ' + x + ',' + y); } else if (!adj(x, y)) errs.push(c + ' unreachable at ' + x + ',' + y); }
  }
  for (const g of def.guards || []) for (const c of g) if (!wps[c]) errs.push('guard waypoint ' + c + ' missing');
  // cameras need a wall neighbour
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) === 'C' && ![[0, -1], [0, 1], [-1, 0], [1, 0]].some(([dx, dy]) => at(x + dx, y + dy) === '#')) errs.push('camera without wall at ' + x + ',' + y);
  const tcount = rows.join('').split('T').length - 1;
  if ((def.terms || []).length < tcount && !def.contract) errs.push('terminals ' + tcount + ' but effects ' + (def.terms || []).length);
  if (report) report.push(...errs);
  return errs.length === 0;
}
