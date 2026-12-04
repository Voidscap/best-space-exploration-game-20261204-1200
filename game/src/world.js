// The world: the ship, the bodies, the ore, the clock and the expedition
// log. Physics is thrust plus drag, so the ship drifts and every burn costs
// fuel. A scan takes time and fuel and pays data; a discovery can reveal a
// hidden body or grant fuel, which changes which route makes sense next.
// Docking at Meridian sells data and refuels. Ore rocks pay credits. The
// expedition ends when the clock runs out, the hull fails, or the pilot
// calls it home.

import {
  BODIES, BRAKE, BUMP_DAMAGE, BUMP_SPEED, DATA_PRICE, DOCK_RANGE,
  DRAG, FUEL_BURN_PER_SECOND, FUEL_MAX, FUEL_SCAN_COST, HULL_MAX,
  MAX_SPEED, MISSION_SECONDS, ORE_BELT, ORE_PER_ROCK, ORE_VALUE,
  REFUEL_PRICE, SCAN_RANGE, SCAN_SECONDS, SCORE_PER_CREDIT,
  SCORE_PER_DATA, SCORE_PER_DISCOVERY, SCORE_PER_UNIT_FLOWN, START, THRUST, WORLD_H, WORLD_W,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

export const EVENT_DISCOVERY = 'discovery';
export const EVENT_DOCKED = 'docked';
export const EVENT_ORE = 'ore';
export const EVENT_BUMP = 'bump';
export const EVENT_OVER = 'over';

/** How many log lines the HUD keeps on screen. */
export const LOG_SHOWN = 6;

/**
 * @param {{ next: () => number, range: (a: number, b: number) => number }} rng
 */
export function createWorld(rng) {
  const world = { _rng: rng };
  const bodies = BODIES.map((b) => ({ ...b, scanned: false, revealed: !b.hidden }));
  const rocks = [];
  for (let i = 0; i < ORE_BELT.rocks; i++) {
    rocks.push({
      x: ORE_BELT.x + rng.range(0, ORE_BELT.w),
      y: ORE_BELT.y + rng.range(0, ORE_BELT.h),
      r: rng.range(9, 18),
      ore: ORE_PER_ROCK,
      spin: rng.range(-0.6, 0.6),
      angle: rng.range(0, Math.PI * 2),
    });
  }
  const stars = [];
  for (let i = 0; i < 260; i++) {
    stars.push({
      x: rng.range(0, WORLD_W), y: rng.range(0, WORLD_H),
      r: rng.range(0.6, 2.2), tw: rng.range(0, Math.PI * 2),
      layer: rng.next() < 0.5 ? 0.35 : 0.7,
    });
  }

  Object.assign(world, {
    screen: SCREEN_TITLE,
    time: 0,
    clock: MISSION_SECONDS,
    fuel: FUEL_MAX,
    hull: HULL_MAX,
    credits: 20,
    data: 0,
    score: 0,
    distance: 0,
    discoveries: 0,
    ship: { x: START.x, y: START.y, vx: 0, vy: 0, angle: START.angle },
    nav: null,
    scan: null,
    banner: null,
    bannerAt: 0,
    log: [],
    events: [],
    bodies,
    rocks,
    stars,
    reason: '',
    muted: false,
    best: 0,
  });

  worldAddLog(world, 'Expedition launched. Meridian Station behind you — the Reach ahead.');
  return world;
}

/** Append a line to the discovery log, newest last, capped for the HUD. */
export function worldAddLog(world, text) {
  world.log.push({ at: world.clock, text });
  if (world.log.length > 40) world.log.shift();
}

/** The nearest body to the ship, with its distance, or null when far away. */
export function nearestBody(world, maxDist) {
  let nearest = null;
  let nearestGap = maxDist;
  for (const b of world.bodies) {
    if (!b.revealed) continue;
    const gap = Math.hypot(b.x - world.ship.x, b.y - world.ship.y) - b.r;
    if (gap < nearestGap) { nearestGap = gap; nearest = b; }
  }
  return nearest === null ? null : { body: nearest, gap: nearestGap };
}

/** What the E key would do right now, for the HUD hint. */
export function contextAction(world) {
  if (world.screen !== SCREEN_PLAY) return null;
  const near = nearestBody(world, DOCK_RANGE + 40);
  if (near && near.body.kind === 'station') return { verb: 'Dock at Meridian', body: near.body };
  if (world.scan) return { verb: 'Scanning…', body: world.scan.body };
  const scannable = nearestBody(world, SCAN_RANGE);
  if (scannable && !scannable.body.scanned && scannable.body.kind !== 'station') {
    return { verb: `Scan ${scannable.body.name}`, body: scannable.body };
  }
  return null;
}

/**
 * One fixed step of the simulation. `thrust` is the four held directions;
 * `scanPressed` and `brakeHeld` come from input; `now` is the wall clock.
 */
export function worldStep(world, thrust, scanPressed, brakeHeld, now, dt = 1 / 60) {
  if (world.screen !== SCREEN_PLAY) return;
  world.time += dt;
  world.clock -= dt;

  const ship = world.ship;
  let burning = false;
  if (world.fuel > 0) {
    const ax = (thrust.right ? THRUST : 0) - (thrust.left ? THRUST : 0);
    const ay = (thrust.down ? THRUST : 0) - (thrust.up ? THRUST : 0);
    if (ax !== 0 || ay !== 0) {
      burning = true;
      ship.vx += ax * dt;
      ship.vy += ay * dt;
      world.fuel = Math.max(0, world.fuel - FUEL_BURN_PER_SECOND * dt);
      if (Math.abs(ax) + Math.abs(ay) > 0) {
        ship.angle = Math.atan2(ship.vy, ship.vx);
      }
    }
  }
  if (brakeHeld) {
    ship.vx *= Math.pow(BRAKE, -dt * 4);
    ship.vy *= Math.pow(BRAKE, -dt * 4);
  }
  const dragFactor = Math.exp(-DRAG * dt);
  ship.vx *= dragFactor;
  ship.vy *= dragFactor;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > MAX_SPEED) {
    ship.vx = (ship.vx / speed) * MAX_SPEED;
    ship.vy = (ship.vy / speed) * MAX_SPEED;
  }
  const nextX = ship.x + ship.vx * dt;
  const nextY = ship.y + ship.vy * dt;
  world.distance += Math.hypot(nextX - ship.x, nextY - ship.y);
  ship.x = Math.max(30, Math.min(WORLD_W - 30, nextX));
  ship.y = Math.max(30, Math.min(WORLD_H - 30, nextY));
  if (ship.x === 30 || ship.x === WORLD_W - 30) ship.vx *= -0.4;
  if (ship.y === 30 || ship.y === WORLD_H - 30) ship.vy *= -0.4;
  world.burning = burning;

  // The Maw pulls: close is a shortcut, closer is a mistake.
  const maw = world.bodies.find((b) => b.id === 'maw');
  if (maw && maw.revealed) {
    const dx = maw.x - ship.x;
    const dy = maw.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d < 700 && d > maw.r + 20) {
      const pull = (26000 / (d * d)) * dt;
      ship.vx += (dx / d) * pull * 60;
      ship.vy += (dy / d) * pull * 60;
    }
    if (d < maw.r + 24) {
      world.hull = 0;
      endExpedition(world, 'The Maw took the Kestrel. The black hole keeps its secrets.');
      return;
    }
  }

  // Ore rocks: fly through one to scoop its ore, at a small hull cost if fast.
  for (const rock of world.rocks) {
    if (rock.ore <= 0) continue;
    const d = Math.hypot(rock.x - ship.x, rock.y - ship.y);
    if (d < rock.r + 16) {
      const gained = rock.ore;
      rock.ore = 0;
      world.credits += gained * ORE_VALUE;
      worldAddLog(world, `Scooped ${gained} ore from the belt (+${gained * ORE_VALUE} credits).`);
      world.events.push({ type: EVENT_ORE, at: now, amount: gained * ORE_VALUE });
      if (speed > BUMP_SPEED) {
        world.hull = Math.max(0, world.hull - BUMP_DAMAGE / 2);
        world.events.push({ type: EVENT_BUMP, at: now });
        worldAddLog(world, 'Rock strike — hull grazed scooping ore.');
      }
    }
  }

  // Bumping a body hurts; the station forgives a gentle touch.
  for (const b of world.bodies) {
    if (!b.revealed || b.kind === 'nebula') continue;
    const d = Math.hypot(b.x - ship.x, b.y - ship.y);
    if (d < b.r + 14 && speed > BUMP_SPEED) {
      world.hull = Math.max(0, world.hull - BUMP_DAMAGE);
      const away = Math.atan2(ship.y - b.y, ship.x - b.x);
      ship.vx = Math.cos(away) * 140;
      ship.vy = Math.sin(away) * 140;
      world.events.push({ type: EVENT_BUMP, at: now });
      worldAddLog(world, `Hull strike near ${b.name} — down to ${Math.round(world.hull)}%.`);
      if (world.hull <= 0) {
        endExpedition(world, `Hull failure near ${b.name}. The Kestrel drifts home on a rescue tug.`);
        return;
      }
    }
  }

  // Scanning: hold near a body and press E; it takes time and fuel.
  if (world.scan) {
    const active = world.scan;
    const d = Math.hypot(active.body.x - ship.x, active.body.y - ship.y) - active.body.r;
    if (d > SCAN_RANGE + 60 || world.fuel <= 0) {
      worldAddLog(world, `Scan of ${active.body.name} interrupted.`);
      world.scan = null;
    } else {
      active.progress += dt / SCAN_SECONDS;
      world.fuel = Math.max(0, world.fuel - (FUEL_SCAN_COST / SCAN_SECONDS) * dt);
      if (active.progress >= 1) {
        finishScan(world, active.body, now);
        world.scan = null;
      }
    }
  } else if (scanPressed) {
    const near = nearestBody(world, DOCK_RANGE + 40);
    if (near && near.body.kind === 'station') {
      dockAtMeridian(world, now);
    } else {
      const target = nearestBody(world, SCAN_RANGE);
      if (target && !target.body.scanned && target.body.kind !== 'station') {
        world.scan = { body: target.body, progress: 0 };
        worldAddLog(world, `Scanning ${target.body.name}…`);
      }
    }
  }

  if (world.clock <= 0) {
    world.clock = 0;
    endExpedition(world, 'The expedition window closed. The Kestrel turns for home with what it found.');
  }
  if (world.fuel <= 0 && speed < 8 && !world.scan) {
    worldAddLog(world, 'Fuel exhausted — drifting. Docking is the only way home now.');
  }
}

/** A scan completes: log it, pay the data, apply its grant. */
function finishScan(world, body, now) {
  body.scanned = true;
  world.discoveries += 1;
  world.data += body.data;
  worldAddLog(world, body.scan);
  world.banner = { title: `Discovered: ${body.name}`, text: body.scan, at: now };
  world.bannerAt = world.time;
  world.events.push({ type: EVENT_DISCOVERY, at: now, body: body.name });
  if (body.grants) {
    if (body.grants.fuel) {
      world.fuel = Math.min(FUEL_MAX, world.fuel + body.grants.fuel);
      worldAddLog(world, `Salvaged ${body.grants.fuel} fuel from the ${body.name}.`);
    }
    if (body.grants.reveals) {
      const hidden = world.bodies.find((b) => b.id === body.grants.reveals);
      if (hidden && !hidden.revealed) {
        hidden.revealed = true;
        worldAddLog(world, `New chart entry: ${hidden.name} — ${hidden.blurb}`);
      }
    }
  }
}

/** Docking at Meridian: sell data, refuel, repair a little. */
function dockAtMeridian(world, now) {
  const earned = world.data * DATA_PRICE;
  const dataSold = world.data;
  const refuelCost = world.fuel < FUEL_MAX ? REFUEL_PRICE : 0;
  world.credits += earned;
  world.data = 0;
  let refuelled = false;
  if (refuelCost > 0 && world.credits >= refuelCost) {
    world.credits -= refuelCost;
    world.fuel = FUEL_MAX;
    refuelled = true;
  }
  world.hull = Math.min(HULL_MAX, world.hull + 15);
  world.ship.vx = 0;
  world.ship.vy = 0;
  const fuelNote = refuelCost === 0
    ? 'tank already full'
    : refuelled ? `refuelled for ${refuelCost} credits` : 'not enough credits to refuel';
  worldAddLog(world, dataSold > 0
    ? `Docked at Meridian: sold ${dataSold} survey data for ${earned} credits, ${fuelNote}. Hull patched.`
    : `Docked at Meridian: ${fuelNote}. Hull patched.`);
  world.events.push({ type: EVENT_DOCKED, at: now });
}

/** Score the expedition and open the summary screen. */
export function endExpedition(world, reason) {
  if (world.screen === SCREEN_OVER) return;
  world.screen = SCREEN_OVER;
  world.reason = reason;
  // The score is the data found, plus credits kept, plus the ground covered.
  const foundData = world.bodies
    .filter((b) => b.scanned)
    .reduce((sum, b) => sum + b.data, 0);
  world.score = Math.round(
    foundData * SCORE_PER_DATA +
    world.credits * SCORE_PER_CREDIT +
    world.distance * SCORE_PER_UNIT_FLOWN +
    world.discoveries * SCORE_PER_DISCOVERY,
  );
  world.events.push({ type: EVENT_OVER, at: world.time, score: world.score });
}

/** The pilot's final tally, for the summary screen. */
export function expeditionSummary(world) {
  const foundData = world.bodies
    .filter((b) => b.scanned)
    .reduce((sum, b) => sum + b.data, 0);
  return {
    score: world.score,
    discoveries: world.discoveries,
    totalBodies: world.bodies.filter((b) => b.revealed).length,
    data: foundData,
    credits: world.credits,
    distance: Math.round(world.distance),
    timeUsed: Math.round(world.time),
    reason: world.reason,
  };
}

/** Start a fresh expedition from the title screen. */
export function startExpedition(world) {
  const fresh = createWorld(world._rng);
  Object.keys(fresh).forEach((k) => { world[k] = fresh[k]; });
  world.screen = SCREEN_PLAY;
  worldAddLog(world, 'Expedition under way. Scan the Reach — and mind the fuel.');
}
