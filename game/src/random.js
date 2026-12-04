// Deterministic randomness for STARWARD.
//
// Everything procedural in the game — the star field, the bodies, their
// names, their readings and the weather — is drawn from one seeded stream,
// so a given seed always produces the same reach and the same survey.

// mulberry32: a small, fast 32-bit generator with a respectable period for
// a game of this size. Returns a function producing floats in [0, 1).
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A friendlier wrapper around the raw stream with the helpers the world
// builder keeps reaching for.
export class SeededRandom {
  constructor(seed) {
    this.next = mulberry32(seed);
  }

  float() {
    return this.next();
  }

  // Float in [min, max).
  range(min, max) {
    return min + this.next() * (max - min);
  }

  // Integer in [min, max], both ends included.
  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  // True with probability p.
  chance(p) {
    return this.next() < p;
  }

  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }

  // A copy of the list shuffled with the stream (Fisher–Yates).
  shuffled(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }
}

// ---------------------------------------------------------------------------
// Name and flavour pools. Designations are assembled from parts so the reach
// can hold far more names than a hand-written list ever would.
// ---------------------------------------------------------------------------

const GREEK = [
  'Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta',
  'Iota', 'Kappa', 'Lambda', 'Mu', 'Nu', 'Xi', 'Omicron', 'Sigma',
  'Tau', 'Upsilon', 'Phi', 'Chi', 'Psi', 'Omega',
];

const PLANET_ROOTS = [
  'Vesper', 'Caldera', 'Ostara', 'Mireille', 'Tarn', 'Hollow', 'Serein',
  'Alder', 'Brume', 'Cinder', 'Vey', 'Orison', 'Lumen', 'Thresh', 'Aurel',
  'Nix', 'Solenne', 'Rook', 'Fenwick', 'Isolde',
];

const WRECK_NAMES = [
  'ISV Meridian', 'FV Calloway', 'ISV Petrichor', 'FV Anselm', 'ISV Low Chorus',
  'FV Bartram', 'ISV Night Parcel', 'FV Ostra', 'ISV Half Light', 'FV Corvid',
  'ISV Tallow', 'FV Rennet', 'ISV Slow Anthem', 'FV Marchetti',
];

const ANOMALY_ROOTS = [
  'The Listening', 'A Cold in the Static', 'The Unlit Door', 'A Second Shadow',
  'The Patient Signal', 'A Fold in the Dark', 'The Glass Choir', 'A Held Breath',
  'The Missing Second', 'A Warm Spot in Vacuum', 'The Counterfeit Star',
  'An Echo Without a Source',
];

// One catalogue designation per body, e.g. "VL-441 Theta" for planets or a
// hull registry for wrecks. `rng` decides everything.
export function makeDesignation(rng, kind) {
  const catalogue = `VL-${rng.int(100, 989)}`;
  if (kind === 'planet') return `${catalogue} ${rng.pick(GREEK)}`;
  if (kind === 'wreck') return rng.pick(WRECK_NAMES);
  return rng.pick(ANOMALY_ROOTS);
}

export function makePlanetName(rng) {
  const root = rng.pick(PLANET_ROOTS);
  const suffix = rng.pick(['Prime', 'Minor', 'Major', 'II', 'III', 'IV', 'VI', 'IX']);
  return `${root} ${suffix}`;
}

// Short surveyor's prose for the discovery card. Templates are per kind and
// filled with the body's own measured parameters, so no two cards read alike.
const PLANET_NOTES = [
  (b) => `A ${b.surface.toLowerCase()} world under a ${b.atmosphere.toLowerCase()} sky. Surface temperature holds near ${b.temperatureC}°C and the magnetosphere is ${b.magnetosphere.toLowerCase()}. Logged as a navigation anchor for the reach.`,
  (b) => `Long-range optics resolve ${b.surface.toLowerCase()} terrain banded by weather. Mean temperature ${b.temperatureC}°C; atmospheric class: ${b.atmosphere.toLowerCase()}. The Kestrel's charts are better for this pass.`,
  (b) => `Survey complete. ${b.name} is a ${b.sizeClass.toLowerCase()} with ${b.atmosphere.toLowerCase()} air and a ${b.magnetosphere.toLowerCase()} field. Temperature at the terminator: ${b.temperatureC}°C.`,
];

const WRECK_NOTES = [
  (b) => `The ${b.name} broke up ${b.ageYears} years ago. Her beacon still repeats a callsign nobody answers. Cause of loss reads as ${b.cause.toLowerCase()}; salvage value assessed as ${b.salvage.toLowerCase()}.`,
  (b) => `Debris field mapped and marked for later recovery. Registry matches the ${b.name}, lost ${b.ageYears} years back. Flight recorders point to ${b.cause.toLowerCase()}.`,
  (b) => `A cold hull, tumbling slowly. The ${b.name} has drifted here for ${b.ageYears} years since ${b.cause.toLowerCase()} ended her run. The survey flags her orbit so no one else finds her the hard way.`,
];

const ANOMALY_NOTES = [
  (b) => `Instruments disagree about ${b.name} in ${b.disagreement} separate ways. Radiation at the boundary runs ${b.radiationSv} mSv and the signal repeats every ${b.periodSeconds} seconds. The Kestrel keeps her distance and takes notes.`,
  (b) => `Whatever ${b.name} is, it noticed the scan at ${b.periodSeconds}-second intervals and answered twice. Radiation ${b.radiationSv} mSv. The entry is filed under phenomena, with misgivings.`,
  (b) => `A standing impossibility, patiently being one. ${b.name} radiates ${b.radiationSv} mSv and folds local sensor returns into ${b.disagreement} contradictory shapes. Charted, buoyed, and left alone.`,
];

export function makeDiscoveryNote(rng, body) {
  const pool = body.kind === 'planet' ? PLANET_NOTES : body.kind === 'wreck' ? WRECK_NOTES : ANOMALY_NOTES;
  return rng.pick(pool)(body);
}
