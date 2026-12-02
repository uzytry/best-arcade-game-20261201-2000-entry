# Prism Aegis — Shield the Core

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/uzytry/best-arcade-game-20261201-2000-entry/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/uzytry/best-arcade-game-20261201-2000-entry/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

An original arcade defence game for the make.fun **best arcade game** bounty. Shards of
light fall toward your core from every side. Your only weapon is the prism shield: a ring
of three coloured segments — cyan, magenta, amber — with gaps between them. Rotate the
ring so the matching colour meets each shard and it is absorbed for score and combo. The
wrong colour deflects the shard but kills your combo. A shard through a gap breaches the
core, and three breaches end the run.

Risk pays: absorbing a shard at a segment's very edge is a **CLOSE CALL ×3**, combo
multiplies every absorb up to ×8, and absorbs charge the **NOVA** — a shockwave that
clears the field when the waves close in. Every 5,000 points earns a life. Waves escalate
through streams, pincers, spirals, colour rushes and ring bursts, with speeders, splitters
that punish wrong colours, weaving shards, and heavy orbs that take two matching absorbs
to crack. Every fifth wave is a surge.

## Controls

- **Mouse** — twist around the core to rotate the shield (touch drag works too)
- **← / →** or **A / D** — rotate
- **Space** or **click** — fire the nova when charged
- **P / Esc** — pause · **R** — instant restart · **M** — mute · **Enter** — start

## Run it

Static files, no build step, no network: serve `game/` with any static server and open
`index.html` in a desktop browser. With Node 22:

```
node serve.ts        # then open http://localhost:8080
```

Hand the entry in (copies `game/` and `screenshots/` to `out/` and writes the dossier):

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — the page; everything it loads lives under `game/`
- `game/src/config.js` — field geometry, colours, shard kinds, wave tuning
- `game/src/random.js` — seeded RNG and angle helpers (runs and screenshots are reproducible)
- `game/src/world.js` — the simulation: waves, shards, shield resolution, scoring
- `game/src/particles.js` — spark bursts, shockwave rings, floating score popups
- `game/src/render.js` — starfield, core, shield, shards, HUD, title/pause/game-over screens
- `game/src/input.js` — keyboard, mouse and touch as one per-frame reading
- `game/src/audio.js` — WebAudio-synthesised effects and bass pulse (no audio files)
- `game/src/shots.js` — the autopilot and the staged screenshot scenes (`?shot=play|nova|title|over`)
- `game/src/main.js` — boot, screen machine, fixed-step loop
- `main.ts` — the hand-in program; `vendor/makefun-game.ts` is the kit library, unchanged
- `screenshots/` — four renders of the game by its own code; the first is the cover

Sound is synthesised live with WebAudio; the game loads nothing over the network.
