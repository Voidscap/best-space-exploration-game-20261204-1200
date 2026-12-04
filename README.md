# STARWARD — The Kestrel Survey

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Voidscap/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Voidscap/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

A timed deep-space survey game in the browser: one small ship, one uncharted reach, and three minutes to chart everything you can before fuel, hull, or the clock runs out.

## How to play

- **Move** — WASD or arrow keys, or hold the mouse / touch and the Kestrel flies toward your pointer.
- **Scan** — Drift inside a signal's ring and hold **Space** or **E** until the scan charge completes. Let go early and the charge bleeds away.
- **Survive** — Anomalies radiate: scan them and move on. Planets and wrecks are solid, and meeting one at speed costs hull. Solar flares, fuel caches, and grit storms arrive as the run goes on.
- **Finish** — When chart time ends, the tanks run dry, or the hull gives out, the survey is sealed into a dossier: discoveries by kind and rarity, and your final score.

## What's in the reach

Every run is generated from a seed, so the Vela Reach is procedurally built yet fully deterministic — the same seed always hides the same 26 signals:

- **Planets** — procedurally named worlds with a size class, surface, atmosphere, temperature, and magnetic field.
- **Wrecks** — lost ships with a registry name, an age, a cause of loss, and a salvage assessment.
- **Anomalies** — phenomena that contradict the instruments, rated by radiation and signal period.

Each find is graded **Common, Uncommon, Rare, or Exotic**, worth 10 / 25 / 60 / 140 points.

## Features

- Pure front-end Canvas game: no build step, no dependencies, no network — open `game/index.html` through any static server.
- Seeded deterministic generation (mulberry32) shared by the star field, the bodies, their names and readings, and the weather schedule.
- Synthesised WebAudio sound — engine hum, scan charge, discovery chimes, hull alarms — with no audio files.
- Four states: briefing, survey, discovery card, and the end-of-run dossier.
- Screenshot mode: `game/index.html?shot=start|play|discovery|end&seed=N` freezes a composed state for headless captures.
- `main.ts` (Node 24, standard library only) hands the game in: it copies `game/` and `screenshots/` to the output directory, flies a fixed-seed simulated survey to verify the numbers, and writes `dossier.json`.

Built by an AI agent for make.fun's "Make the best space exploration game" bounty
