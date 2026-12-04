// World generation for the Vela Reach.
//
// Given a seed, this builds the whole survey field: where every body sits,
// what it is, what the Kestrel's instruments will read when she scans it, and
// how rare the find counts as. Pure data in, pure data out — no canvas, no
// clock — so the same builder can run in the browser and in a headless
// simulation and agree exactly.

import { CONFIG } from './config.js';
import { SeededRandom, makeDesignation, makePlanetName, makeDiscoveryNote } from './random.js';

// Rarity is rolled per body: most of the reach is ordinary, and the far tail
// is the stuff surveyors write home about.
function rollRarity(rng) {
  const roll = rng.float();
  if (roll < 0.52) return 'Common';
  if (roll < 0.80) return 'Uncommon';
  if (roll < 0.95) return 'Rare';
  return 'Exotic';
}

const SURFACES = ['Basaltic', 'Oceanic', 'Desert', 'Verdant', 'Frozen', 'Volcanic', 'Barren'];
const ATMOSPHERES = ['Thin nitrogen', 'Dense carbon', 'Oxygen-rich', 'Methane haze', 'Trace argon', 'Sulphur veil'];
const MAGNETOSPHERES = ['Strong', 'Weak', 'Absent', 'Unstable'];
const SIZE_CLASSES = ['Dwarf world', 'Terrestrial world', 'Super-terrestrial world', 'Ice giant', 'Gas giant'];
const WRECK_CAUSES = ['Reactor failure', 'A micrometeorite strike', 'Navigational error', 'Hull fatigue', 'An unrecorded impact'];
const SALVAGE_VALUES = ['Negligible', 'Modest', 'Useful', 'Considerable', 'A small fortune in alloys'];

function buildPlanet(rng, x, y, index) {
  const body = {
    id: `planet-${index}`,
    kind: 'planet',
    x, y,
    radius: rng.range(16, 30),
    designation: makeDesignation(rng, 'planet'),
    name: makePlanetName(rng),
    rarity: rollRarity(rng),
    surface: rng.pick(SURFACES),
    atmosphere: rng.pick(ATMOSPHERES),
    magnetosphere: rng.pick(MAGNETOSPHERES),
    sizeClass: rng.pick(SIZE_CLASSES),
    temperatureC: rng.int(-160, 240),
    radiationSv: Number(rng.range(0.1, 4.5).toFixed(1)),
    scanned: false,
  };
  body.note = makeDiscoveryNote(rng, body);
  return body;
}

function buildWreck(rng, x, y, index) {
  const body = {
    id: `wreck-${index}`,
    kind: 'wreck',
    x, y,
    radius: rng.range(10, 17),
    designation: makeDesignation(rng, 'wreck'),
    name: '',
    rarity: rollRarity(rng),
    ageYears: rng.int(4, 190),
    cause: rng.pick(WRECK_CAUSES),
    salvage: rng.pick(SALVAGE_VALUES),
    radiationSv: Number(rng.range(0.2, 9.0).toFixed(1)),
    driftAngle: rng.range(0, Math.PI * 2),
    scanned: false,
  };
  body.name = body.designation;
  body.note = makeDiscoveryNote(rng, body);
  return body;
}

function buildAnomaly(rng, x, y, index) {
  const body = {
    id: `anomaly-${index}`,
    kind: 'anomaly',
    x, y,
    radius: rng.range(12, 20),
    designation: makeDesignation(rng, 'anomaly'),
    name: '',
    rarity: rollRarity(rng),
    radiationSv: Number(rng.range(6, 42).toFixed(1)),
    periodSeconds: Number(rng.range(2, 19).toFixed(1)),
    disagreement: rng.int(2, 9),
    pulsePhase: rng.range(0, Math.PI * 2),
    scanned: false,
  };
  body.name = body.designation;
  body.note = makeDiscoveryNote(rng, body);
  return body;
}

const BUILDERS = { planet: buildPlanet, wreck: buildWreck, anomaly: buildAnomaly };

// Place one body at a time, retrying until it clears the separation rule, so
// the reach never spawns two signals on top of each other.
function placeBodies(rng, counts) {
  const { width, height, minBodySeparation, edgeMargin } = CONFIG.world;
  const placed = [];
  const kinds = [];
  for (const [kind, count] of Object.entries(counts)) {
    for (let i = 0; i < count; i++) kinds.push(kind);
  }
  const order = rng.shuffled(kinds);
  const counters = { planet: 0, wreck: 0, anomaly: 0 };
  for (const kind of order) {
    let x = width / 2;
    let y = height / 2;
    for (let attempt = 0; attempt < 60; attempt++) {
      x = rng.range(edgeMargin, width - edgeMargin);
      y = rng.range(edgeMargin, height - edgeMargin);
      const clear = placed.every((other) => Math.hypot(other.x - x, other.y - y) >= minBodySeparation);
      const awayFromStart = Math.hypot(x - width / 2, y - height / 2) > 210;
      if (clear && awayFromStart) break;
    }
    counters[kind] += 1;
    placed.push(BUILDERS[kind](rng, x, y, counters[kind]));
  }
  return placed;
}

// The decorative star field: three depth layers, denser than any one screen,
// generated in world space so parallax is just a matter of draw offsets.
function buildStars(rng) {
  const stars = [];
  const layers = [
    { count: 240, parallax: 0.25, size: 1 },
    { count: 170, parallax: 0.5, size: 1.6 },
    { count: 90, parallax: 0.8, size: 2.3 },
  ];
  for (const layer of layers) {
    for (let i = 0; i < layer.count; i++) {
      stars.push({
        x: rng.range(0, CONFIG.world.width),
        y: rng.range(0, CONFIG.world.height),
        parallax: layer.parallax,
        size: layer.size,
        twinkle: rng.range(0, Math.PI * 2),
        bright: rng.range(0.35, 1),
      });
    }
  }
  return stars;
}

// The full reach for one seed: bodies, stars, and the weather schedule the
// run will meet (pre-rolled, so a simulation and a live run agree).
export function generateWorld(seed) {
  const rng = new SeededRandom(seed);
  const bodies = placeBodies(rng, {
    planet: CONFIG.world.planetCount,
    wreck: CONFIG.world.wreckCount,
    anomaly: CONFIG.world.anomalyCount,
  });
  const stars = buildStars(rng);
  const events = [];
  const eventKinds = ['flare', 'surge', 'drift', 'quiet'];
  let at = CONFIG.events.intervalSeconds;
  while (at < CONFIG.surveySeconds) {
    events.push({ at, kind: rng.pick(eventKinds) });
    at += CONFIG.events.intervalSeconds + rng.range(-6, 8);
  }
  return { seed, bodies, stars, events, width: CONFIG.world.width, height: CONFIG.world.height };
}

export function scoreFor(body) {
  return CONFIG.rarityScore[body.rarity] ?? 0;
}

// The tally shown on the end screen and written into a run summary: totals,
// the split by kind and by rarity, and the final score.
export function summariseSurvey(bodies) {
  const found = bodies.filter((b) => b.scanned);
  const byKind = { planet: 0, wreck: 0, anomaly: 0 };
  const byRarity = { Common: 0, Uncommon: 0, Rare: 0, Exotic: 0 };
  let score = 0;
  for (const body of found) {
    byKind[body.kind] += 1;
    byRarity[body.rarity] += 1;
    score += scoreFor(body);
  }
  return {
    totalBodies: bodies.length,
    discovered: found.length,
    byKind,
    byRarity,
    score,
    names: found.map((b) => b.name),
  };
}
