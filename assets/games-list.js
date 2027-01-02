// =====================================================
//  YOUR GAMES LIST
//  To add a game:
//   1. Make a folder inside "games" (e.g. games/my-game)
//   2. Put that game's index.html inside it
//   3. Add one entry below with the same folder name
//  "category" = which chip it shows under (Racing, Action, Adventure,
//    Strategy, Idle & Tycoon, Arcade, or a new name for a new chip)
//  "genre" = the small label on the tile
//  "image" = path to a picture, e.g. "games/my-game/cover.png"
//  "clip" = a short silent gameplay video that plays in the planet's preview, e.g.
//    "games/my-game/clip.mp4" (480x300 mp4, about 6 seconds). Optional: without one the picture shows.
//  Used by the space home page (each game is a planet) and by games.html.
//  Optional: give the planet its own look in assets/space/looks.js. Without one it gets an automatic look.
// =====================================================
window.GAMES = [
  {
    title: "Nitro Quarry",
    folder: "nitro-quarry",
    category: "Racing",
    genre: "Racing",
    image: "games/nitro-quarry/cover.jpg",
    clip: "games/nitro-quarry/clip.mp4?v=2",
    description: "3D stunt bike trials: 200 tracks across 10 zones. Flip for nitro, dodge saws and lasers, beat 3-star times."
  },
  {
    title: "Powder Dash",
    folder: "powder-dash",
    category: "Racing",
    genre: "Racing",
    image: "games/powder-dash/cover.jpg",
    clip: "games/powder-dash/clip.mp4?v=2",
    description: "3D ski and snowboard game. Six mountains, tricks, races against bots, trick jams and live rides with friends."
  },
  {
    title: "Crackshot",
    folder: "crackshot",
    category: "Action",
    genre: "Shooter",
    image: "games/crackshot/cover.jpg",
    clip: "games/crackshot/clip.mp4?v=2",
    description: "First-person egg arena shooter. Five 3D maps, a full gun and egg outfit locker, and free for all, team or gun ladder matches against bots."
  },
  {
    title: "Tiny Fishing",
    folder: "tiny-fishing",
    category: "Idle & Tycoon",
    genre: "Idle",
    image: "games/tiny-fishing/cover.jpg",
    clip: "games/tiny-fishing/clip.mp4?v=2",
    description: "Cast past jellyfish and mines, scoop up fish on the way back and tap them out of the air for cash. Five seas, 40 fish and a legend to fight in each."
  },
  {
    title: "Garage Kings",
    folder: "garage-kings",
    category: "Racing",
    genre: "Racing",
    image: "games/garage-kings/cover.jpg",
    clip: "games/garage-kings/clip.mp4?v=2",
    description: "Fix customers' cars, build your own, then race 8 tracks, drift, hit the drag strip and beat all 6 Kings."
  },
  {
    title: "Blockhaven",
    folder: "blockhaven",
    category: "Adventure",
    genre: "Sandbox",
    image: "games/blockhaven/cover.jpg",
    clip: "games/blockhaven/clip.mp4?v=2",
    description: "Dig, build a home around your hearth, and hold it when the Hollow come at night. Your old worlds still load."
  },
  {
    title: "The Deep Earth Corporate Bunker",
    folder: "deep-earth-bunker",
    category: "Idle & Tycoon",
    genre: "Idle",
    image: "games/deep-earth-bunker/cover.jpg",
    clip: "games/deep-earth-bunker/clip.mp4?v=2",
    description: "A lone maintenance worker digs down to the centre of the planet and beyond."
  },
  {
    title: "Donut Clicker",
    folder: "donut-clicker",
    category: "Idle & Tycoon",
    genre: "Clicker",
    image: "games/donut-clicker/cover.jpg",
    clip: "games/donut-clicker/clip.mp4?v=2",
    description: "Click donuts, buy upgrades, hire chefs, and build a donut empire."
  },
  {
    title: "F1 2027 Poly Edition",
    folder: "f1-2027",
    category: "Racing",
    genre: "Racing",
    image: "games/f1-2027/cover.jpg",
    clip: "games/f1-2027/clip.mp4?v=2",
    description: "Low-poly 3D Formula racing. 24 circuits on the 2027 calendar, ten liveries, and a ghost car to chase your best lap."
  },
  {
    title: "F1 2026 Poly Edition",
    folder: "f1-2026",
    category: "Racing",
    genre: "Racing",
    image: "games/f1-2026/cover.jpg",
    clip: "games/f1-2026/clip.mp4?v=2",
    description: "Low-poly 3D Formula racing. Pick a team, set your laps and chase lap records on every track."
  },
  {
    title: "Halcyon Gorge",
    folder: "halcyon-gorge",
    category: "Arcade",
    genre: "Arcade",
    image: "games/halcyon-gorge/cover.jpg",
    clip: "games/halcyon-gorge/clip.mp4",
    description: "Tap to flap a kingfisher through gaps in ruined stone columns above a turquoise river gorge. One button, one point per gate."
  },
  {
    title: "Kanjo Cut Up",
    folder: "kanjo-cut-up",
    category: "Racing",
    genre: "Racing",
    image: "games/kanjo-cut-up/cover.jpg",
    clip: "games/kanjo-cut-up/clip.mp4?v=2",
    description: "Weave through dense Tokyo expressway traffic at night, earn cash for close passes, then buy, tune and paint your cars."
  },
  {
    title: "Trade Theory",
    folder: "trade-theory",
    category: "Idle & Tycoon",
    genre: "Simulator",
    image: "games/trade-theory/cover.jpg",
    clip: "games/trade-theory/clip.mp4?v=2",
    description: "Stock market trading game with live charts, indicators and rival AI traders. All companies are fictional."
  },
  {
    title: "Jackpot Arcade",
    folder: "jackpot-arcade",
    category: "Arcade",
    genre: "Casino",
    image: "games/jackpot-arcade/cover.jpg",
    clip: "games/jackpot-arcade/clip.mp4?v=2",
    description: "A boardwalk arcade with 14 play-money games: slots, a coaster crash, a horse derby, plinko, blackjack and more. Earn tickets, open prizes, and never spend real money."
  },
  {
    title: "Ghost Protocol",
    folder: "ghost-protocol",
    category: "Action",
    genre: "Stealth",
    image: "games/ghost-protocol/cover.jpg",
    clip: "games/ghost-protocol/clip.mp4?v=2",
    description: "3D stealth heists. Slip past vision cones, hide in lockers, slow down time and crack the vault in 15 jobs, then take on endless contracts."
  },
  {
    title: "Circuit Siege",
    folder: "circuit-siege",
    category: "Strategy",
    genre: "Strategy",
    image: "games/circuit-siege/cover.jpg",
    clip: "games/circuit-siege/clip.mp4?v=2",
    description: "Tower defense on a 3D circuit board. Link parts together, flip the track switches and stop viruses reaching your CPU."
  },
  {
    title: "Overclocked",
    folder: "overclocked",
    category: "Action",
    genre: "Action",
    image: "games/overclocked/cover.jpg",
    clip: "games/overclocked/clip.mp4?v=2",
    description: "Survive waves of rogue code as a little robot. Weapons fire on their own; grab shards and level up."
  },
  {
    title: "Contraband Empire",
    folder: "contraband-empire",
    category: "Idle & Tycoon",
    genre: "Simulator",
    image: "games/contraband-empire/cover.jpg",
    clip: "games/contraband-empire/clip.mp4?v=2",
    description: "Drive a neon city at night, buy low, sell high and lose the patrols. Win over six districts and ram their bosses off the road."
  },
  {
    title: "Cipher Deck",
    folder: "cipher-deck",
    category: "Strategy",
    genre: "Card",
    image: "games/cipher-deck/cover.jpg",
    clip: "games/cipher-deck/clip.mp4?v=2",
    description: "A deckbuilder where every card is also a key. Play them in the right order to crack each enemy's code and breach the system."
  },
  {
    title: "Pulse Runner",
    folder: "pulse-runner",
    category: "Arcade",
    genre: "Rhythm",
    image: "games/pulse-runner/cover.jpg",
    clip: "games/pulse-runner/clip.mp4?v=2",
    description: "Run to the beat. Hit D F J K, slide, and jump hurdles with Space across 12 songs, each with its own world, plus a new daily run."
  },
  {
    title: "Flipside Courier",
    folder: "flipside-courier",
    category: "Action",
    genre: "Platformer",
    image: "games/flipside-courier/cover.jpg",
    clip: "games/flipside-courier/clip.mp4?v=2",
    description: "Flip gravity and the whole room turns with you. Deliver the package, find hidden chips, run endless shifts and build your own levels."
  },
  {
    title: "Skyline Drone",
    folder: "skyline-drone",
    category: "Adventure",
    genre: "3D",
    image: "games/skyline-drone/cover.jpg",
    clip: "games/skyline-drone/clip.mp4?v=2",
    description: "Fly a cargo drone around an open 3D city. Deliver parcels, dodge police drones and win 12 ring races."
  },
  {
    title: "Scrapforge Arena",
    folder: "scrapforge-arena",
    category: "Strategy",
    genre: "Strategy",
    image: "games/scrapforge-arena/cover.jpg",
    clip: "games/scrapforge-arena/clip.mp4?v=2",
    description: "Build a 3D battle bot, drive it into the arena, and keep a part you tear off the loser. League, endless rumble and 2 players."
  },
  {
    title: "Vault Pinball",
    folder: "vault-pinball",
    category: "Arcade",
    genre: "Arcade",
    image: "games/vault-pinball/cover.jpg",
    clip: "games/vault-pinball/clip.mp4?v=2",
    description: "Pinball heists. Knock down the guards, crack the vault and make the getaway shot on three tables, with 24 pieces of loot to keep."
  },
  {
    title: "Firewall Tactics",
    folder: "firewall-tactics",
    category: "Strategy",
    genre: "Strategy",
    image: "games/firewall-tactics/cover.jpg",
    clip: "games/firewall-tactics/clip.mp4?v=2",
    description: "Turn-based squad tactics. Lead your squad through story missions on a grid, one move at a time."
  },
  {
    title: "Neon Putt",
    folder: "neon-putt",
    category: "Arcade",
    genre: "Sports",
    image: "games/neon-putt/cover.jpg",
    clip: "games/neon-putt/clip.mp4?v=2",
    description: "3D mini golf with 45 holes in five worlds. Take on rivals or friends, collect gems, play the daily hole or go endless in Long Haul."
  },
  {
    title: "Orbital Fortune",
    folder: "orbital-fortune",
    category: "Idle & Tycoon",
    genre: "Idle Tycoon",
    image: "games/orbital-fortune/cover.jpg",
    clip: "games/orbital-fortune/clip.mp4?v=2",
    description: "Fill the sky with satellites and sweep your beam across them to chain payouts. Collect an animal crew, chase off saucers and warp from world to world."
  },
  {
    title: "Rotfall: Wasteland Survival",
    folder: "rotfall-wasteland-survival",
    category: "Action",
    genre: "Zombie Shooter",
    image: "games/rotfall-wasteland-survival/cover.jpg",
    clip: "games/rotfall-wasteland-survival/clip.mp4?v=2",
    description: "First-person zombie survival. Build walls, traps and turrets by day and defend your generator at night, or fight through 20 waves and endless mode."
  },
  {
    title: "Wiggle Wilds: Overgrown",
    folder: "wiggle-wilds",
    category: "Arcade",
    genre: "Snake Arena",
    image: "games/wiggle-wilds/cover.jpg",
    clip: "games/wiggle-wilds/clip.mp4?v=2",
    description: "Slither, snack, survive. Grow your snake on fruit, boost past rivals and top the leaderboard."
  },
  {
    title: "Openlane",
    folder: "openlane",
    category: "Racing",
    genre: "Traffic Racer",
    image: "games/openlane/cover.jpg",
    clip: "games/openlane/clip.mp4?v=2",
    description: "Endless 3D highway driving. Pick a car and a setting, weave through five lanes of traffic and build a multiplier with close passes."
  },
  {
    title: "Offshore",
    folder: "offshore",
    category: "Action",
    genre: "Surfing",
    image: "games/offshore/cover.jpg?v=3",
    clip: "games/offshore/clip.mp4?v=3",
    description: "Carve a giant teal wave at golden hour, launch off the lip, spin, flip and grab the board in the air, and ride through barrels for points."
  },
  {
    title: "Siege of Emberhold",
    folder: "siege-of-emberhold",
    category: "Strategy",
    genre: "Tower Defense",
    image: "games/siege-of-emberhold/cover.jpg",
    clip: "games/siege-of-emberhold/clip.mp4?v=2",
    description: "Build and upgrade five kinds of towers on island maps, command your knight, call meteors and reinforcements, and hold the castle against goblins, orcs, wyverns, giants and a dragon."
  },
  {
    title: "Momiji Pass",
    folder: "momiji-pass",
    category: "Racing",
    genre: "Drift Racing",
    image: "games/momiji-pass/cover.jpg",
    clip: "games/momiji-pass/clip.mp4?v=2",
    description: "Drift a mountain pass in autumn. Chain slides through hairpins, chase rivals and race lap after lap, or take a free drive."
  },
  {
    title: "Frostline Rally",
    folder: "frostline-rally",
    category: "Racing",
    genre: "Rally Racing",
    image: "games/frostline-rally/cover.jpg",
    clip: "games/frostline-rally/clip.mp4?v=2",
    description: "Snow rally in an orange 80s rally car against three rivals on forest stages with jumps, hairpins and a frozen lake, with co-driver pace notes."
  },
  {
    title: "Lupine Lake",
    folder: "lupine-lake",
    category: "Adventure",
    genre: "Fishing",
    image: "games/lupine-lake/cover.jpg",
    clip: "games/lupine-lake/clip.mp4?v=2",
    description: "Cast a line on a quiet mountain lake at golden hour. Catch fish, upgrade your rod and lures, and fill your journal."
  },
  {
    title: "Upstream",
    folder: "upstream",
    category: "Action",
    genre: "Racing Biology",
    image: "games/upstream/cover.jpg",
    clip: "games/upstream/clip.mp4",
    description: "Steer one cell through five stages of the human reproductive tract, pick your path at the forks, boost with hyperactivation and race 110 rivals to the egg. Real biology, glowing microscope look."
  }
];
