// STARWARD — The Kestrel Survey: game entry point and state machine.
//
// States: 'start' (briefing), 'play' (flying and scanning), 'discovery'
// (a find is on screen, the clock is paused), 'end' (the dossier).
// The loop runs on requestAnimationFrame with a clamped delta; the same
// update() can be stepped by hand, which is how screenshots and headless
// checks drive the game deterministically.

import { CONFIG } from './config.js';
import { generateWorld, summariseSurvey, scoreFor } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';

const EVENT_TEXT = {
  flare: 'Solar flare — hull plating scorched.',
  surge: 'A drifting fuel cache! Tanks topped up.',
  drift: 'Micrometeorite grit — fuel lines vented.',
  quiet: 'Deep space, quiet and cold. The survey goes on.',
};

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas);
    this.sound = new SoundEngine();
    this.input.onFirstGesture = () => this.sound.unlock();
    this.state = 'start';
    this.seed = CONFIG.defaultSeed;
    this.reset(this.seed);
    this.lastFrame = 0;
    window.addEventListener('resize', () => this.renderer.resize());
  }

  // A fresh reach and a fresh Kestrel for the given seed.
  reset(seed) {
    this.seed = seed;
    this.world = generateWorld(seed);
    this.ship = {
      x: this.world.width / 2,
      y: this.world.height / 2,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      radius: CONFIG.ship.radius,
    };
    this.fuel = CONFIG.ship.startFuel;
    this.hull = CONFIG.ship.startHull;
    this.timeLeft = CONFIG.surveySeconds;
    this.elapsed = 0;
    this.discoveries = [];
    this.score = 0;
    this.scanTarget = null;
    this.scanProgress = 0;
    this.scanSoundPlayed = false;
    this.thrusting = false;
    this.collisionCooldown = 0;
    this.message = '';
    this.messageUntil = 0;
    this.eventText = '';
    this.eventUntil = 0;
    this.eventsFired = 0;
    this.lastDiscovery = null;
    this.lastScore = 0;
    this.endReason = '';
    this.summary = null;
  }

  startRun(seed = this.seed) {
    this.reset(seed);
    this.state = 'play';
    this.sound.unlock();
    this.sound.ui();
    this.showMessage('Survey started. Find the signals.');
  }

  showMessage(text, seconds = 2.6) {
    this.message = text;
    this.messageUntil = this.elapsed + seconds;
  }

  // The body the scanner can currently lock: nearest unscanned body whose
  // signal ring the ship sits inside.
  findScanTarget() {
    let best = null;
    let bestDist = Infinity;
    for (const body of this.world.bodies) {
      if (body.scanned) continue;
      const dist = Math.hypot(body.x - this.ship.x, body.y - this.ship.y);
      if (dist <= CONFIG.scan.range + body.radius && dist < bestDist) {
        best = body;
        bestDist = dist;
      }
    }
    return best;
  }

  update(dt) {
    if (this.state !== 'play') return;
    this.elapsed += dt;
    this.timeLeft -= dt;
    if (this.messageUntil && this.elapsed > this.messageUntil) this.message = '';
    if (this.eventUntil && this.elapsed > this.eventUntil) this.eventText = '';

    this.stepShip(dt);
    this.stepScan(dt);
    this.stepHazards(dt);
    this.stepEvents();

    if (this.timeLeft <= 0) this.endRun('The chart window closed — the Kestrel turns for home.');
    else if (this.hull <= 0) this.endRun('Hull integrity lost. The beacon carries the dossier home.');
    else if (this.fuel <= 0) this.endRun('Tanks dry. The Kestrel drifts, and the survey drifts with her.');
    else if (this.discoveries.length === this.world.bodies.length) {
      this.endRun('Every signal in the reach is logged. A complete survey.');
    }
  }

  stepShip(dt) {
    const ship = this.ship;
    const keys = this.input.keyVector();
    let tx = keys.x;
    let ty = keys.y;

    // Pointer flight: hold to fly toward the pointer's world position.
    if (this.input.pointerDown && tx === 0 && ty === 0) {
      const cam = this.renderer.cameraFor(ship);
      const wx = this.input.pointerX + cam.x;
      const wy = this.input.pointerY + cam.y;
      const dx = wx - ship.x;
      const dy = wy - ship.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 14) {
        tx = dx / dist;
        ty = dy / dist;
      }
    }

    this.thrusting = (tx !== 0 || ty !== 0) && this.fuel > 0;
    if (this.thrusting) {
      const len = Math.hypot(tx, ty) || 1;
      ship.vx += (tx / len) * CONFIG.ship.thrustAccel * dt;
      ship.vy += (ty / len) * CONFIG.ship.thrustAccel * dt;
      this.fuel = Math.max(0, this.fuel - CONFIG.ship.fuelPerThrustSecond * dt);
      ship.angle = Math.atan2(ship.vy, ship.vx);
    } else {
      const keep = Math.pow(CONFIG.ship.dragPerSecond, dt);
      ship.vx *= keep;
      ship.vy *= keep;
    }

    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > CONFIG.ship.maxSpeed) {
      ship.vx = (ship.vx / speed) * CONFIG.ship.maxSpeed;
      ship.vy = (ship.vy / speed) * CONFIG.ship.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;

    // The reach has edges; the Kestrel bounces off the chart border.
    const w = this.world.width;
    const h = this.world.height;
    if (ship.x < ship.radius) { ship.x = ship.radius; ship.vx = Math.abs(ship.vx) * 0.5; }
    if (ship.y < ship.radius) { ship.y = ship.radius; ship.vy = Math.abs(ship.vy) * 0.5; }
    if (ship.x > w - ship.radius) { ship.x = w - ship.radius; ship.vx = -Math.abs(ship.vx) * 0.5; }
    if (ship.y > h - ship.radius) { ship.y = h - ship.radius; ship.vy = -Math.abs(ship.vy) * 0.5; }
    if (speed > 4) ship.angle = Math.atan2(ship.vy, ship.vx);
    this.sound.setThrust(this.thrusting ? Math.min(1, speed / CONFIG.ship.maxSpeed) : 0);
  }

  stepScan(dt) {
    const target = this.findScanTarget();
    if (target !== this.scanTarget) {
      if (this.scanProgress > 0 && this.scanTarget) this.sound.scanLost();
      this.scanTarget = target;
      this.scanProgress = 0;
      this.scanSoundPlayed = false;
    }
    if (!target) return;

    if (this.input.scanHeld && this.fuel > 0) {
      if (!this.scanSoundPlayed) {
        this.sound.scanCharge(CONFIG.scan.chargeSeconds);
        this.scanSoundPlayed = true;
      }
      this.scanProgress += dt / CONFIG.scan.chargeSeconds;
      if (this.scanProgress >= 1) this.completeScan(target);
    } else if (this.scanProgress > 0) {
      // Let go early and the charge bleeds away.
      this.scanProgress = Math.max(0, this.scanProgress - dt * 1.6);
      if (this.scanProgress === 0) this.scanSoundPlayed = false;
    }
  }

  completeScan(body) {
    body.scanned = true;
    this.fuel = Math.max(0, this.fuel - CONFIG.ship.fuelPerScan);
    this.lastScore = scoreFor(body);
    this.score += this.lastScore;
    this.lastDiscovery = body;
    this.discoveries.push(body);
    this.scanProgress = 0;
    this.scanTarget = null;
    this.sound.discovery(body.rarity);
    this.state = 'discovery';
    this.updateStatus(`${body.kind} discovered: ${body.name}, ${body.rarity}.`);
  }

  stepHazards(dt) {
    this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);
    for (const body of this.world.bodies) {
      const dist = Math.hypot(body.x - this.ship.x, body.y - this.ship.y);
      // Anomalies radiate: loitering inside the hazard radius costs hull.
      if (body.kind === 'anomaly' && dist < CONFIG.scan.hazardRadius + body.radius) {
        this.hull = Math.max(0, this.hull - CONFIG.scan.hazardHullPerSecond * dt);
        if (Math.random() < dt * 2) this.showMessage('Radiation warning — pull away from the anomaly.', 1.2);
      }
      // Solid bodies are solid: a fast meeting costs hull and bounces.
      if (body.kind !== 'anomaly' && dist < body.radius + this.ship.radius && this.collisionCooldown <= 0) {
        const speed = Math.hypot(this.ship.vx, this.ship.vy);
        if (speed > 55) {
          this.hull = Math.max(0, this.hull - CONFIG.scan.collisionHullLoss);
          this.sound.alarm();
          this.showMessage('Collision! Hull plating buckled.');
          const nx = (this.ship.x - body.x) / (dist || 1);
          const ny = (this.ship.y - body.y) / (dist || 1);
          this.ship.vx = nx * speed * 0.55;
          this.ship.vy = ny * speed * 0.55;
          this.collisionCooldown = CONFIG.scan.collisionCooldownSeconds;
        }
      }
    }
  }

  stepEvents() {
    const due = this.world.events[this.eventsFired];
    if (!due || this.elapsed < due.at) return;
    this.eventsFired += 1;
    if (due.kind === 'flare') {
      this.hull = Math.max(0, this.hull - CONFIG.events.flareHullLoss);
      this.sound.alarm();
    } else if (due.kind === 'surge') {
      this.fuel = Math.min(CONFIG.ship.startFuel, this.fuel + CONFIG.events.surgeFuelGain);
    } else if (due.kind === 'drift') {
      this.fuel = Math.max(0, this.fuel - CONFIG.events.driftFuelLoss);
    }
    this.eventText = EVENT_TEXT[due.kind];
    this.eventUntil = this.elapsed + 4.5;
  }

  endRun(reason) {
    if (this.state === 'end') return;
    this.endReason = reason;
    this.summary = summariseSurvey(this.world.bodies);
    this.summary.score = this.score;
    this.state = 'end';
    this.sound.setThrust(0);
    this.updateStatus(`Survey over. ${this.summary.discovered} discoveries, score ${this.score}.`);
  }

  // One-shot actions from menus and panels.
  handleActions() {
    if (this.state === 'start') {
      if (this.input.take('confirm') || this.input.take('any')) this.startRun(this.seed);
    } else if (this.state === 'discovery') {
      if (this.input.take('confirm') || this.input.take('scan')) {
        this.state = 'play';
        this.sound.ui();
      }
    } else if (this.state === 'end') {
      if (this.input.take('confirm')) {
        // A fresh reach each time the survey is flown again.
        this.startRun((this.seed * 31 + 17) % 2147483647);
      }
    }
    if (this.state !== 'play') this.input.clearPressed();
  }

  updateStatus(text) {
    const el = document.getElementById('status');
    if (el) el.textContent = text;
  }

  // Deterministic hand-stepping for screenshots and checks: run the world
  // forward in fixed slices with a scripted thrust direction.
  simulate(seconds, thrust = { x: 0, y: 0 }, scan = false) {
    const step = 1 / 30;
    const savedKeys = { ...this.input.held };
    this.input.held.up = thrust.y < 0;
    this.input.held.down = thrust.y > 0;
    this.input.held.left = thrust.x < 0;
    this.input.held.right = thrust.x > 0;
    this.input.scanHeld = scan;
    let remaining = seconds;
    while (remaining > 0 && this.state === 'play') {
      this.update(Math.min(step, remaining));
      remaining -= step;
    }
    this.input.held = savedKeys;
    this.input.scanHeld = false;
  }

  frame(nowMs) {
    const dt = Math.min(0.05, Math.max(0, (nowMs - this.lastFrame) / 1000 || 0));
    this.lastFrame = nowMs;
    this.handleActions();
    if (this.state === 'play') this.update(dt);
    this.renderer.draw(this, nowMs);
    requestAnimationFrame((t) => this.frame(t));
  }
}

// Boot.
const canvas = document.getElementById('game');
const game = new Game(canvas);
window.__STARWARD__ = game;
requestAnimationFrame((t) => {
  game.lastFrame = t;
  game.frame(t);
});
