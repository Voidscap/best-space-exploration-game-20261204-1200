// STARWARD — The Kestrel Survey: all the tunable numbers and all the places
// of the Vela Reach live in this one file, so balance and content can change
// without touching the engine. The chart is 4200 x 3000 units; the ship
// starts docked at Meridian Station, and the expedition ends when the clock
// runs out, the hull fails, or the pilot calls it home. Nothing here names
// any existing game, place or character.

/** Canvas-independent world size, in chart units. */
export const WORLD_W = 4200;
export const WORLD_H = 3000;

/** One mission clock, in seconds of real play. */
export const MISSION_SECONDS = 600;

/** Physics: thrust, drag and the speeds the ship can reach. */
export const THRUST = 260;
export const DRAG = 0.55;
export const MAX_SPEED = 420;
export const BRAKE = 3.2;

/** Fuel: a full tank, what thrust burns, and what a scan costs. */
export const FUEL_MAX = 100;
export const FUEL_BURN_PER_SECOND = 4.5;
export const FUEL_SCAN_COST = 2;

/** Hull: what a hard bump costs, and the speed that counts as hard. */
export const HULL_MAX = 100;
export const BUMP_SPEED = 170;
export const BUMP_DAMAGE = 12;

/** Credits: what ore sells for, what a full tank costs, what data pays. */
export const ORE_VALUE = 6;
export const REFUEL_PRICE = 24;
export const DATA_PRICE = 9;

/** How far a scan reaches, and how long one takes, in seconds. */
export const SCAN_RANGE = 260;
export const SCAN_SECONDS = 2.2;

/** How close the ship must be to dock, and the ore a rock carries. */
export const DOCK_RANGE = 90;
export const ORE_PER_ROCK = 3;

/** Score: discoveries pay the most, data next, credits and distance a little. */
export const SCORE_PER_DATA = 1;
export const SCORE_PER_CREDIT = 0.25;
export const SCORE_PER_DISCOVERY = 100;
export const SCORE_PER_UNIT_FLOWN = 0.02;

/** A body is one place worth reaching: a planet, a moon, a station, a wreck,
 *  a beacon, a nebula or the black hole at the chart's far edge. `kind`
 *  decides how it is drawn and what docking or scanning it allows; `hidden`
 *  bodies stay off the chart until a discovery reveals them. */
export const BODIES = [
  {
    id: 'meridian', name: 'Meridian Station', kind: 'station',
    x: 600, y: 1500, r: 46, color: '#7fd4ff',
    blurb: 'Home port. Dock here to refuel and sell survey data.',
    scan: 'Meridian Station: your home port. Fuel, repairs and a warm bunk.',
    data: 0,
  },
  {
    id: 'cinder', name: 'Cinder', kind: 'planet',
    x: 1150, y: 1050, r: 74, color: '#d97b4f',
    blurb: 'A scorched rock world, cracked with cooling lava flows.',
    scan: 'Cinder: basalt plains split by rivers of cooling lava. Old volcanoes, no life, rich in metals.',
    data: 120,
  },
  {
    id: 'thalassa', name: 'Thalassa', kind: 'planet',
    x: 1500, y: 2050, r: 96, color: '#3f8fd2',
    blurb: 'An ocean world under a thin blue sky. Something moves below.',
    scan: 'Thalassa: a world-wide ocean. Sonar echoes suggest reefs — and something large, moving slowly.',
    data: 180,
  },
  {
    id: 'vela', name: 'Vela Prime', kind: 'giant',
    x: 2250, y: 1250, r: 150, color: '#c9a86a',
    blurb: 'A banded gas giant. Its storms could swallow a moon.',
    scan: 'Vela Prime: ammonia storms wider than worlds. The upper clouds hold harvestable helium-3.',
    data: 220,
  },
  {
    id: 'halcyon', name: 'Halcyon', kind: 'moon',
    x: 2480, y: 1000, r: 40, color: '#bfe3ea',
    blurb: 'Vela Prime’s ice moon. Geysers vent into the dark.',
    scan: 'Halcyon: cryovolcanoes venting water ice. Beneath the crust, a liquid sea — and warmth.',
    data: 200,
  },
  {
    id: 'argo', name: 'Wreck of the Argo', kind: 'wreck',
    x: 1750, y: 620, r: 34, color: '#9aa5b1',
    blurb: 'A derelict survey ship, silent for forty years.',
    scan: 'Wreck of the Argo: hull intact, crew gone. Her tanks still hold fuel — and her log names a far world.',
    data: 260,
    grants: { fuel: 35, reveals: 'terminus' },
  },
  {
    id: 'pyre', name: 'Pyre', kind: 'planet',
    x: 2900, y: 2100, r: 84, color: '#e0523d',
    blurb: 'A volcanic world, forever half on fire.',
    scan: 'Pyre: rivers of lava under a sulphur sky. The heat signature is wrong — something built vents here.',
    data: 240,
  },
  {
    id: 'veil', name: 'The Veil Nebula', kind: 'nebula',
    x: 3150, y: 700, r: 130, color: '#a678e8',
    blurb: 'A violet cloud where the charts go blank.',
    scan: 'The Veil: ionised gas, strange harmonics. Inside the cloud the instruments sing — a signal, repeating.',
    data: 280,
    grants: { reveals: 'beacon' },
  },
  {
    id: 'beacon', name: 'The Old Beacon', kind: 'beacon',
    x: 3450, y: 1450, r: 30, color: '#ffd76a',
    blurb: 'A signal older than any colony. It is still transmitting.',
    scan: 'The Old Beacon: pre-colony engineering, still broadcasting coordinates. It points past the chart’s edge.',
    data: 320,
    hidden: true,
    grants: { reveals: 'terminus' },
  },
  {
    id: 'maw', name: 'The Maw', kind: 'hole',
    x: 3800, y: 2400, r: 60, color: '#0a0a12',
    blurb: 'A small black hole. Do not get close. Do get a reading.',
    scan: 'The Maw: a stellar-mass black hole, patient and hungry. The reading alone is worth a fortune.',
    data: 400,
  },
  {
    id: 'terminus', name: 'Terminus', kind: 'planet',
    x: 3950, y: 450, r: 66, color: '#7be0c3',
    blurb: 'The far world. Xenocrystal fields glitter under twin suns.',
    scan: 'Terminus: xenocrystal fields under twin suns — the richest find of the expedition. The Reach is mapped.',
    data: 500,
    hidden: true,
  },
];

/** Ore rocks scattered through the belt between Thalassa and Pyre. */
export const ORE_BELT = { x: 2050, y: 1750, w: 900, h: 500, rocks: 14 };

/** Where the ship begins, docked at Meridian. */
export const START = { x: 600, y: 1560, angle: -Math.PI / 2 };

/** The pilot's best expedition, kept in local storage. */
export const BEST_KEY = 'starward-best-score';

/** The three lines the title screen shows under the game's name. */
export const TITLE_LINES = [
  'Chart the unmapped Vela Reach before the clock runs out.',
  'Thrust is fuel. Fuel is time. Every route is a decision.',
  'Scan what you find — a discovery can change the whole map.',
];
