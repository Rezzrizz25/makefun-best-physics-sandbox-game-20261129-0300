# Tumbleworks — a physics sandbox

[![Make the best physics sandbox game](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Rezzrizz25/makefun-best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Rezzrizz25/makefun-best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)

Play make.fun bounties with me: https://make.fun/r/v4m1pbv2

A complete, original physics sandbox game that plays offline in a desktop
browser from its own files. Build towers, bridges and machines from planks,
balls, boxes and sand, then knock them down, blow them up, flip gravity and
watch it all tumble. Keyboard and mouse, no network requests, no build step.

## Play

Open `game/index.html` in desktop Chrome (or serve the repo root with
`node serve.ts` and open http://localhost:8080). Pick a tool from the
toolbar, click or drag in the scene to build, grab and throw anything, and
use the presets to drop a tower, a bridge or a domino run into the world.

## How it is built

- `main.ts` (Node 22, standard library only) hands the game in: it copies
  `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`
  with `buildDossier` from `vendor/makefun-game.ts`.
- `game/` is plain static files: `index.html` plus its own JavaScript
  modules — a hand-rolled 2D physics engine (gravity, collisions, joints,
  materials), canvas rendering and synthesized WebAudio sounds. No library,
  no network request.
- `screenshots/` holds real renders of the game's own code in a browser;
  the first by name is the cover.

## License

MIT — see [LICENSE](LICENSE).
