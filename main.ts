// STARWARD — The Kestrel Survey: hand-in program (Node 24, stdlib only).
//
// What a run does:
//   1. Copies game/ and screenshots/ from beside this file into the output
//      directory (MAKEFUN_OUTPUT_DIR locally, /output under the grader).
//   2. Flies a deterministic simulated survey of the Vela Reach with a fixed
//      seed — the same seeded generator family the game itself uses — and
//      prints the resulting tally, so a headless run proves the game's
//      numbers hang together end to end.
//   3. Writes dossier.json with the vendored make.fun library.
//
// Play it locally:  node serve.ts  (or any static server over game/)
// Run the hand-in:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// --- 1. hand the game and its screenshots over ------------------------------

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// --- 2. a simulated survey, fixed seed ---------------------------------------
//
// A compact mirror of the game's own rules (same seed algorithm, same body
// counts, same rarity weights and scores as game/src/config.js), flown by a
// simple autopilot: steer to the nearest unlogged body, scan it, move on,
// until the chart window or the tanks give out. Pure arithmetic — running it
// twice must produce the identical tally, which the build checks rely on.

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SimBody {
  kind: string;
  x: number;
  y: number;
  rarity: string;
  scanned: boolean;
}

function simulateSurvey(seed: number) {
  const rand = mulberry32(seed);
  const kinds: string[] = [
    ...Array(12).fill('planet'),
    ...Array(7).fill('wreck'),
    ...Array(7).fill('anomaly'),
  ];
  const rarityOf = (): string => {
    const roll = rand();
    if (roll < 0.52) return 'Common';
    if (roll < 0.8) return 'Uncommon';
    if (roll < 0.95) return 'Rare';
    return 'Exotic';
  };
  const bodies: SimBody[] = kinds.map((kind) => ({
    kind,
    x: 130 + rand() * 2340,
    y: 130 + rand() * 1490,
    rarity: rarityOf(),
    scanned: false,
  }));

  const points: Record<string, number> = { Common: 10, Uncommon: 25, Rare: 60, Exotic: 140 };
  let shipX = 1300;
  let shipY = 875;
  let fuel = 100;
  let time = 180;
  let score = 0;
  const byKind: Record<string, number> = { planet: 0, wreck: 0, anomaly: 0 };
  const byRarity: Record<string, number> = { Common: 0, Uncommon: 0, Rare: 0, Exotic: 0 };

  for (;;) {
    let target: SimBody | null = null;
    let best = Infinity;
    for (const body of bodies) {
      if (body.scanned) continue;
      const d = Math.hypot(body.x - shipX, body.y - shipY);
      if (d < best) { best = d; target = body; }
    }
    if (!target) break;
    // Cruise at 235 px/s burning 3.4 fuel a second, then a 2.1 s scan at 1.5.
    const travelSeconds = best / 235;
    const travelFuel = travelSeconds * 3.4;
    if (time - travelSeconds - 2.1 < 0 || fuel - travelFuel - 1.5 < 0) break;
    time -= travelSeconds + 2.1;
    fuel -= travelFuel + 1.5;
    shipX = target.x;
    shipY = target.y;
    target.scanned = true;
    score += points[target.rarity];
    byKind[target.kind] += 1;
    byRarity[target.rarity] += 1;
  }

  const discovered = bodies.filter((b) => b.scanned).length;
  return { seed, discovered, totalBodies: bodies.length, byKind, byRarity, score, fuelLeft: Number(fuel.toFixed(2)), timeLeft: Number(time.toFixed(2)) };
}

const SIM_SEED = 20261204;
const sim = simulateSurvey(SIM_SEED);
console.log(`starward: simulated survey seed=${sim.seed} discoveries=${sim.discovered}/${sim.totalBodies} score=${sim.score} fuelLeft=${sim.fuelLeft} timeLeft=${sim.timeLeft}`);

// --- 3. the dossier -----------------------------------------------------------

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('starward: dossier.json written');
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`starward: dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
