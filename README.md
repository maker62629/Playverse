# Playverse

Browser games and calculator games, hosted on GitHub Pages. The home page is a galaxy title screen. Enter opens simple buttons for Games, Calculator Games, Evo Formulas and Classified. Each section is a plain grid, and a game opens to a page with its gameplay clip, a short description and a Play button (`game.html`).

## Add a game

1. Put the game in `games/my-game/` with an `index.html` and a wide `cover.jpg`.
2. Optional: add `clip.mp4`, a silent 480x300 gameplay video of about 6 seconds, and set it as `clip` in the list. It plays on the game's page.
3. Add one entry to `assets/games-list.js`. It shows up in the games grid and gets its own page.

Calculator games are listed in `assets/calc-catalog.js` and formulas in `assets/formulas-list.js`.

When you change one of these files, raise its `?v=` number in the pages that load it, so browsers fetch the new copy.

## Files

- `index.html`: galaxy title screen and the four buttons (`assets/simple.css` styles the new pages)
- `games.html`, `calc-games.html`: the grids, `game.html`: a game's clip, description and Play, `calc-game.html`: send a game to a calculator
