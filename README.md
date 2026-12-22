# coderX

Browser games and calculator games, hosted on GitHub Pages. The home page is a 3D galaxy where every game is a planet.

## Add a game

1. Put the game in `games/my-game/` with an `index.html` and a wide `cover.jpg`.
2. Add one entry to `assets/games-list.js`. It shows up as a planet and in `games.html`.
3. Optional: give its planet a look in `assets/space/looks.js`. Without one it gets an automatic look.

Calculator games are listed in `assets/calc-catalog.js` and formulas in `assets/formulas-list.js`.

When you change one of these files, raise its `?v=` number in the pages that load it, so browsers fetch the new copy.

## Files

- `index.html` and `assets/space/`: the space home page (`app.js` navigation and layout, `shaders.js` planet drawing, `looks.js` planet looks)
- `games.html`, `calc-games.html`: plain list versions, `calc-game.html`: send a game to a calculator
