// Screenshot staging: ?shot=start|play|discovery|end (with &seed=N) paints
// a single scene instead of running the loop, paints it twice, and sets
// window.__shotReady once the paint is done, so a headless browser can
// capture it. Every scene is built from the game's own code and state —
// the title screen, a mid-expedition flight with a filled log, a discovery
// banner, and the expedition summary.

import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, worldAddLog } from './world.js';

/**
 * Stage one scene on `world` and return the screen it should be drawn in.
 * @param {object} world the world's state, created fresh by main.js.
 * @param {string} shot start | play | discovery | end.
 */
export function stageShot(world, shot) {
  if (shot === 'start') {
    world.screen = SCREEN_TITLE;
    world.best = 1480;
    return;
  }
  if (shot === 'play') {
    world.screen = SCREEN_PLAY;
    world.ship.x = 1900;
    world.ship.y = 1850;
    world.ship.vx = 150;
    world.ship.vy = -60;
    world.ship.angle = Math.atan2(-60, 150);
    world.burning = true;
    world.fuel = 62;
    world.hull = 88;
    world.credits = 142;
    world.data = 340;
    world.discoveries = 3;
    world.clock = 60 * 6 + 24;
    world.time = 60 * 3 + 36;
    world.distance = 18400;
    world.nav = { x: 1500, y: 2050 };
    markScanned(world, 'cinder');
    markScanned(world, 'thalassa');
    markScanned(world, 'argo');
    world.log = [];
    worldAddLog(world, 'Expedition launched. Meridian Station behind you — the Reach ahead.');
    worldAddLog(world, 'Cinder: basalt plains split by rivers of cooling lava. Old volcanoes, no life, rich in metals.');
    worldAddLog(world, 'Thalassa: a world-wide ocean. Sonar echoes suggest reefs — and something large, moving slowly.');
    worldAddLog(world, 'Wreck of the Argo: hull intact, crew gone. Her tanks still hold fuel — and her log names a far world.');
    worldAddLog(world, 'New chart entry: Terminus — The far world. Xenocrystal fields glitter under twin suns.');
    worldAddLog(world, 'Scooped 3 ore from the belt (+18 credits).');
    return;
  }
  if (shot === 'discovery') {
    world.screen = SCREEN_PLAY;
    world.ship.x = 3180;
    world.ship.y = 900;
    world.ship.vx = 60;
    world.ship.vy = 20;
    world.ship.angle = Math.atan2(20, 60);
    world.fuel = 47;
    world.hull = 81;
    world.credits = 210;
    world.data = 760;
    world.discoveries = 5;
    world.clock = 60 * 4 + 12;
    world.time = 60 * 5 + 48;
    world.distance = 31200;
    markScanned(world, 'cinder');
    markScanned(world, 'thalassa');
    markScanned(world, 'vela');
    markScanned(world, 'halcyon');
    markScanned(world, 'veil');
    world.log = [];
    worldAddLog(world, 'Vela Prime: ammonia storms wider than worlds. The upper clouds hold harvestable helium-3.');
    worldAddLog(world, 'Halcyon: cryovolcanoes venting water ice. Beneath the crust, a liquid sea — and warmth.');
    worldAddLog(world, 'The Veil: ionised gas, strange harmonics. Inside the cloud the instruments sing — a signal, repeating.');
    worldAddLog(world, 'New chart entry: The Old Beacon — A signal older than any colony. It is still transmitting.');
    world.banner = {
      title: 'Discovered: The Veil Nebula',
      text: 'The Veil: ionised gas, strange harmonics. Inside the cloud the instruments sing — a signal, repeating.',
      at: world.time,
    };
    // Aged one second, so the banner has fully faded in when painted.
    world.bannerAt = world.time - 1;
    return;
  }
  if (shot === 'end') {
    stageShot(world, 'play');
    world.ship.x = 700;
    world.ship.y = 1500;
    world.ship.vx = 0;
    world.ship.vy = 0;
    world.screen = SCREEN_OVER;
    world.score = 2840;
    world.reason = 'The expedition window closed. The Kestrel turns for home with what it found.';
    world.best = 2840;
    return;
  }
}

function markScanned(world, id) {
  const body = world.bodies.find((b) => b.id === id);
  if (body) {
    body.scanned = true;
    if (body.grants && body.grants.reveals) {
      const revealed = world.bodies.find((other) => other.id === body.grants.reveals);
      if (revealed) revealed.revealed = true;
    }
  }
}

export { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE };
