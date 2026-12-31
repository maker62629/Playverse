// Turns the site's own lists into planets, so adding a game to a list adds a planet.
const GAMES_ = window.GAMES.filter(g => !g.soon).map(g => ({ id: g.folder, name: g.title, group: g.category, tag: g.genre, text: g.description, img: g.image, clip: g.clip, link: 'games/' + g.folder + '/' }));
const CALC = window.CALC_GAMES.map(c => ({ id: c.id, name: c.title, group: c.category || 'More games', tag: c.ce && c.evo ? 'Plus CE and Evo' : c.ce ? 'TI-84 Plus CE' : 'TI-84 Evo',
  text: c.desc, keys: c.controls, by: c.by, jb: !!(c.ce && c.ce.type === 'c'), img: c.shot, link: 'calc-game.html?g=' + encodeURIComponent(c.id) }));
const FORMULA_ = window.FORMULAS.map(f => ({ id: f.name.toLowerCase(), name: f.what, group: 'Evo Formulas', tag: f.name, text: f.desc, eq: f.eq }));
