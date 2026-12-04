// STARWARD — The Kestrel Survey
// Central tuning table. Every balance number the game uses lives here so the
// feel of a run can be adjusted in one place without touching the logic.

export const CONFIG = {
  // The survey window: a run lasts three minutes of chart time.
  surveySeconds: 180,

  // The Kestrel herself.
  ship: {
    radius: 11,
    thrustAccel: 340,        // px per second^2 while the drive burns
    maxSpeed: 235,           // px per second, hard cap on velocity
    dragPerSecond: 0.55,     // fraction of velocity kept after one second adrift
    startFuel: 100,
    startHull: 100,
    fuelPerThrustSecond: 3.4,
    fuelPerScan: 1.5,
  },

  // The reach the Kestrel is sent into.
  world: {
    width: 2600,
    height: 1750,
    planetCount: 12,
    wreckCount: 7,
    anomalyCount: 7,
    minBodySeparation: 170,  // bodies are never seeded closer than this
    edgeMargin: 130,         // ... nor closer than this to the border
  },

  // Scanning: drift inside the ring, hold the key, let the array charge.
  scan: {
    range: 128,              // px from a body where its signal can be locked
    chargeSeconds: 2.1,      // uninterrupted seconds to finish one scan
    hazardRadius: 64,        // anomalies bite inside this radius
    hazardHullPerSecond: 5.5,
    collisionHullLoss: 7,
    collisionCooldownSeconds: 0.9,
  },

  // Scoring by rarity tier, shared by the live HUD and the end dossier.
  rarityScore: {
    Common: 10,
    Uncommon: 25,
    Rare: 60,
    Exotic: 140,
  },

  // Periodic deep-space weather: one event roughly every half minute.
  events: {
    intervalSeconds: 27,
    flareHullLoss: 6,
    surgeFuelGain: 9,
    driftFuelLoss: 5,
  },

  // Fixed seed for screenshot runs and for the headless simulation in main.ts.
  defaultSeed: 20261204,
};

export const RARITY_TIERS = ['Common', 'Uncommon', 'Rare', 'Exotic'];

// Display colour per body kind, used by both the map and the dossier panel.
export const KIND_STYLE = {
  planet: { label: 'Planet', colour: '#7fd4a8' },
  wreck: { label: 'Wreck', colour: '#e8b34b' },
  anomaly: { label: 'Anomaly', colour: '#c792ff' },
};

export const RARITY_COLOUR = {
  Common: '#b8c4ce',
  Uncommon: '#6fc3ff',
  Rare: '#ffb35c',
  Exotic: '#ff6fd8',
};
