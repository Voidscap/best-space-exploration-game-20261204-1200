// Screenshot support for STARWARD.
//
// Loading the game with ?shot=<state>&seed=<n> freezes it in a composed
// state for a headless screenshot: no timers run down and no input is
// needed, because each shot drives the real game logic by hand.
//
//   ?shot=start      the briefing screen over a fresh reach
//   ?shot=play       mid-survey: under way toward the first signal
//   ?shot=discovery  the moment after the first scan completes
//   ?shot=end        the sealed dossier after a simulated full run
//
// Without a shot parameter this module does nothing at all.

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number(params.get('seed'));

function game() {
  return window.__STARWARD__;
}

function waitForGame(done) {
  if (game()) done(game());
  else requestAnimationFrame(() => waitForGame(done));
}

// Aim the scripted helm at a body: the thrust direction from ship to target.
function toward(g, body) {
  const dx = body.x - g.ship.x;
  const dy = body.y - g.ship.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

// Park the ship just inside a body's scan ring, nose toward it.
function parkBeside(g, body) {
  g.ship.x = body.x - (body.radius + 52);
  g.ship.y = body.y + 18;
  g.ship.vx = 0;
  g.ship.vy = 0;
  g.ship.angle = Math.atan2(body.y - g.ship.y, body.x - g.ship.x);
}

function applyShot(g) {
  const seed = Number.isInteger(seedParam) && seedParam > 0 ? seedParam : g.seed;

  if (shot === 'start') {
    g.reset(seed);
    g.state = 'start';
    return;
  }

  g.startRun(seed);
  const bodies = g.world.bodies;

  if (shot === 'play') {
    // Under way toward the nearest signal, tanks partly spent: fly a few
    // scripted seconds, then compose the frame with the Kestrel in open
    // space, nose on the signal, so the shot reads at a glance.
    const first = bodies[0];
    g.simulate(3.0, toward(g, first));
    g.ship.x = first.x - 300;
    g.ship.y = first.y - 150;
    g.ship.vx = 120;
    g.ship.vy = 60;
    g.ship.angle = Math.atan2(first.y - g.ship.y, first.x - g.ship.x);
    g.thrusting = true;
    g.showMessage('Signal ahead — closing to scan range.');
    return;
  }

  if (shot === 'discovery') {
    const target = bodies.find((b) => b.kind === 'planet') || bodies[0];
    parkBeside(g, target);
    g.simulate(CONFIG_SCAN_SECONDS, { x: 0, y: 0 }, true);
    if (g.state !== 'discovery') {
      // The scripted hold should have finished the scan; if the ship
      // drifted out of the ring, finish it directly so the shot is stable.
      g.completeScan(target);
    }
    return;
  }

  if (shot === 'end') {
    // Fly a plausible partial survey: scan the first six bodies in reach
    // order, spend some chart time, then let the window close.
    const route = bodies.slice(0, 6);
    for (const body of route) {
      parkBeside(g, body);
      g.completeScan(body);
      g.state = 'play';
    }
    g.simulate(9, { x: 0.6, y: -0.4 });
    g.fuel = Math.max(4, g.fuel - 38);
    g.hull = Math.max(9, g.hull - 27);
    g.timeLeft = 0;
    g.endRun('The chart window closed — the Kestrel turns for home.');
    return;
  }
}

// The scan charge duration, mirrored here so the discovery shot holds the
// scan key for exactly long enough (kept in step with config.js).
const CONFIG_SCAN_SECONDS = 2.1;

if (shot) {
  waitForGame((g) => {
    applyShot(g);
    // Mark readiness for the screenshot driver.
    document.title = `STARWARD [shot:${shot}]`;
    window.__SHOT_READY__ = shot;
  });
}
