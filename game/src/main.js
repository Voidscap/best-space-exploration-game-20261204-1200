// Boot, plus the one game loop: input is read every frame, the world
// advances in fixed 1/60 s steps (several in a slow frame, none in a fast
// one), and the renderer paints whatever is there. The game moves between
// four screens: title, play, paused and game over.
//
// ?seed=N fixes the starfield and the ore belt. ?shot=start|play|discovery|end
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.

import { BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { createWorld, worldStep } from './world.js';
import {
  ACTION_BRAKE, ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_SCAN,
  createInput,
} from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';
import {
  SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
} from './world.js';

/** The longest frame the loop will catch up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;
const STEP = 1 / 60;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const world = createWorld(createRandom(seed));
// A test hook, only with ?debug: lets an automated playtest read the state.
if (params.get('debug')) window.__world = world;
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio(() => world.muted);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage may be off (private windows): the best score then lasts this visit only.
  }
}

world.best = readBest();

function announce(text) {
  statusEl.textContent = text;
}

/** Convert a click's screen pixels into chart units, using the camera. */
function toWorldCoords(screenPoint) {
  const { w, h } = renderer.size();
  const camX = Math.max(w / 2, Math.min(4200 - w / 2, world.ship.x)) - w / 2;
  const camY = Math.max(h / 2, Math.min(3000 - h / 2, world.ship.y)) - h / 2;
  return { x: screenPoint.x + camX, y: screenPoint.y + camY };
}

/** Sounds and announcements for the events the world raised this frame. */
function handleEvents() {
  for (const event of world.events.splice(0)) {
    if (event.type === 'discovery') audio.discovery();
    if (event.type === 'bump') audio.bump();
    if (event.type === 'docked') audio.dock();
    if (event.type === 'ore') audio.ore();
    if (event.type === 'over') {
      if (world.score > world.best) {
        world.best = world.score;
        saveBest(world.best);
      }
      announce(`Expedition complete. ${world.score} points. ${world.reason}`);
    }
  }
  if (world.scan && Math.random() < 0.06) audio.scanTick();
  audio.setThrust(world.screen === SCREEN_PLAY && !!world.burning && world.fuel > 0);
}

const heldKeys = new Set();
window.addEventListener('keydown', (e) => heldKeys.add(e.code));
window.addEventListener('keyup', (e) => heldKeys.delete(e.code));

let last = performance.now();
let accumulator = 0;

function frame(nowMs) {
  const t = nowMs / 1000;
  const elapsed = Math.min(MAX_FRAME, (nowMs - last) / 1000);
  last = nowMs;

  if (input.consume(ACTION_MUTE)) {
    world.muted = !world.muted;
    announce(world.muted ? 'Sound muted.' : 'Sound on.');
  }
  if (input.consume(ACTION_PAUSE) && (world.screen === SCREEN_PLAY || world.screen === SCREEN_PAUSED)) {
    world.screen = world.screen === SCREEN_PLAY ? SCREEN_PAUSED : SCREEN_PLAY;
    input.reset();
    announce(world.screen === SCREEN_PAUSED ? 'Paused.' : 'Resumed.');
  }
  if (world.screen === SCREEN_TITLE && input.consume(ACTION_CONFIRM)) {
    audio.unlock();
    world.screen = SCREEN_PLAY;
    announce('Expedition under way. Scan the Reach — and mind the fuel.');
  }
  if (world.screen === SCREEN_OVER && input.consume(ACTION_CONFIRM)) {
    audio.unlock();
    const best = world.best;
    const fresh = createWorld(createRandom(Math.floor(Math.random() * 4294967296)));
    Object.keys(fresh).forEach((k) => { world[k] = fresh[k]; });
    world.best = best;
    world.screen = SCREEN_PLAY;
    input.reset();
    announce('A new expedition begins.');
  }

  const navClick = input.takeNavTarget();
  if (navClick) {
    audio.unlock();
    if (world.screen === SCREEN_PLAY) world.nav = toWorldCoords(navClick);
    else if (world.screen === SCREEN_TITLE) {
      world.screen = SCREEN_PLAY;
      announce('Expedition under way. Scan the Reach — and mind the fuel.');
    }
  }

  if (world.screen === SCREEN_PLAY) {
    const thrust = input.thrust();
    const scanPressed = input.consume(ACTION_SCAN);
    const braking = heldKeys.has('Space');
    accumulator += elapsed;
    let steps = 0;
    while (accumulator >= STEP && steps < 5) {
      worldStep(world, thrust, steps === 0 && scanPressed, braking, t, STEP);
      accumulator -= STEP;
      steps++;
    }
    if (steps === 5) accumulator = 0;
  } else {
    input.consume(ACTION_SCAN);
    accumulator = 0;
  }

  handleEvents();
  renderer.draw(world, t);
  requestAnimationFrame(frame);
}

if (shot) {
  // Screenshot mode: stage the scene, paint it twice, signal readiness.
  stageShot(world, shot);
  renderer.draw(world, 1.5);
  renderer.draw(world, 1.6);
  window.__shotReady = true;
  document.title = `STARWARD — ${shot}`;
} else {
  requestAnimationFrame(frame);
}
