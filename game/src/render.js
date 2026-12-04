// Canvas rendering for STARWARD.
//
// Everything is drawn with vector shapes on one full-window canvas: a deep
// space backdrop with parallax stars, the bodies of the reach, the Kestrel,
// and the HUD and panels for each game state. The renderer only reads the
// game object; it never changes it.

import { CONFIG, KIND_STYLE, RARITY_COLOUR } from './config.js';

const INK = '#e8f1f8';
const DIM = '#8fa6b8';
const PANEL = 'rgba(10, 20, 32, 0.88)';
const PANEL_EDGE = 'rgba(127, 212, 255, 0.45)';
const ACCENT = '#7fd4ff';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, fraction, colour) {
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  const filled = Math.max(0, Math.min(1, fraction));
  if (filled > 0) {
    ctx.fillStyle = colour;
    roundRect(ctx, x, y, w * filled, h, h / 2);
    ctx.fill();
  }
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.resize();
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Camera: centred on the ship, clamped so the view never leaves the reach.
  cameraFor(ship) {
    const half = { x: this.width / 2, y: this.height / 2 };
    const clamp = (v, max) => Math.max(0, Math.min(Math.max(0, max - this.width), v));
    return {
      x: CONFIG.world.width <= this.width ? (CONFIG.world.width - this.width) / 2 : clamp(ship.x - half.x, CONFIG.world.width),
      y: CONFIG.world.height <= this.height ? (CONFIG.world.height - this.height) / 2 : clamp(ship.y - half.y, CONFIG.world.height),
    };
  }

  draw(game, now) {
    const ctx = this.ctx;
    ctx.fillStyle = '#050a14';
    ctx.fillRect(0, 0, this.width, this.height);
    const cam = this.cameraFor(game.ship);
    this.drawStars(game, cam, now);
    this.drawReachBorder(cam);
    this.drawBodies(game, cam, now);
    this.drawShip(game, cam, now);
    this.drawHud(game);
    if (game.state === 'start') this.drawStart(game);
    if (game.state === 'discovery') this.drawDiscovery(game);
    if (game.state === 'end') this.drawEnd(game);
    if (game.message && game.state === 'play') this.drawToast(game);
  }

  drawStars(game, cam, now) {
    const ctx = this.ctx;
    for (const star of game.world.stars) {
      const sx = star.x - cam.x * star.parallax;
      const sy = star.y - cam.y * star.parallax;
      if (sx < -4 || sy < -4 || sx > this.width + 4 || sy > this.height + 4) continue;
      const flicker = 0.75 + 0.25 * Math.sin(now / 700 + star.twinkle);
      ctx.globalAlpha = star.bright * flicker;
      ctx.fillStyle = '#cfe6ff';
      ctx.beginPath();
      ctx.arc(sx, sy, star.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawReachBorder(cam) {
    const ctx = this.ctx;
    ctx.strokeStyle = 'rgba(127, 212, 255, 0.18)';
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 10]);
    ctx.strokeRect(-cam.x, -cam.y, CONFIG.world.width, CONFIG.world.height);
    ctx.setLineDash([]);
  }

  drawBodies(game, cam, now) {
    const ctx = this.ctx;
    for (const body of game.world.bodies) {
      const x = body.x - cam.x;
      const y = body.y - cam.y;
      if (x < -80 || y < -80 || x > this.width + 80 || y > this.height + 80) continue;
      const style = KIND_STYLE[body.kind];

      // Scan-range ring on the nearest unscanned body in reach.
      if (game.scanTarget === body && !body.scanned) {
        ctx.strokeStyle = 'rgba(127, 212, 255, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, CONFIG.scan.range, 0, Math.PI * 2);
        ctx.stroke();
        if (game.scanProgress > 0) {
          ctx.strokeStyle = ACCENT;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(x, y, CONFIG.scan.range, -Math.PI / 2, -Math.PI / 2 + game.scanProgress * Math.PI * 2);
          ctx.stroke();
        }
      }

      if (body.kind === 'planet') this.drawPlanet(body, x, y);
      else if (body.kind === 'wreck') this.drawWreck(body, x, y);
      else this.drawAnomaly(body, x, y, now);

      // Label: designation once scanned, a bare signal marker before.
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      if (body.scanned) {
        ctx.fillStyle = style.colour;
        ctx.fillText(body.name, x, y + body.radius + 16);
        ctx.fillStyle = RARITY_COLOUR[body.rarity];
        ctx.fillText(body.rarity, x, y + body.radius + 30);
      } else {
        ctx.fillStyle = 'rgba(200, 220, 235, 0.55)';
        ctx.fillText('· signal ·', x, y + body.radius + 16);
      }
    }
  }

  drawPlanet(body, x, y) {
    const ctx = this.ctx;
    const grad = ctx.createRadialGradient(x - body.radius * 0.4, y - body.radius * 0.4, body.radius * 0.2, x, y, body.radius);
    grad.addColorStop(0, '#a8e6c3');
    grad.addColorStop(0.55, KIND_STYLE.planet.colour);
    grad.addColorStop(1, '#2c6e4c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, body.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(220, 255, 235, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, body.radius * 0.72, 0.4, 2.4);
    ctx.stroke();
  }

  drawWreck(body, x, y) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(body.driftAngle);
    ctx.fillStyle = KIND_STYLE.wreck.colour;
    ctx.strokeStyle = '#7a5a17';
    ctx.lineWidth = 1.5;
    // A broken hull: two separated sections and a spar.
    ctx.beginPath();
    ctx.moveTo(-body.radius, -4);
    ctx.lineTo(-2, -7);
    ctx.lineTo(-2, 7);
    ctx.lineTo(-body.radius, 4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(3, -5);
    ctx.lineTo(body.radius, -2);
    ctx.lineTo(body.radius, 5);
    ctx.lineTo(3, 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeRect(-3, -1.5, 7, 3);
    ctx.restore();
  }

  drawAnomaly(body, x, y, now) {
    const ctx = this.ctx;
    const pulse = 1 + 0.18 * Math.sin(now / 420 + body.pulsePhase);
    const r = body.radius * pulse;
    const grad = ctx.createRadialGradient(x, y, 1, x, y, r * 2.1);
    grad.addColorStop(0, 'rgba(230, 200, 255, 0.95)');
    grad.addColorStop(0.35, 'rgba(199, 146, 255, 0.55)');
    grad.addColorStop(1, 'rgba(199, 146, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(230, 200, 255, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r, now / 900, now / 900 + Math.PI * 1.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, -now / 700, -now / 700 + Math.PI * 1.2);
    ctx.stroke();
  }

  drawShip(game, cam, now) {
    const ctx = this.ctx;
    const ship = game.ship;
    const x = ship.x - cam.x;
    const y = ship.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ship.angle);
    // Drive flame while thrusting.
    if (game.thrusting) {
      const flame = 12 + Math.random() * 7;
      ctx.fillStyle = 'rgba(255, 176, 92, 0.9)';
      ctx.beginPath();
      ctx.moveTo(-10, -4);
      ctx.lineTo(-10 - flame, 0);
      ctx.lineTo(-10, 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#dfeaf2';
    ctx.strokeStyle = '#5b7d94';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(-9, -9);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-9, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.arc(5, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // A soft ring so the eye can always find her.
    ctx.strokeStyle = 'rgba(127, 212, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 20 + 2 * Math.sin(now / 500), 0, Math.PI * 2);
    ctx.stroke();
  }

  drawHud(game) {
    const ctx = this.ctx;
    const w = Math.min(560, this.width - 24);
    panel(ctx, 12, 12, w, 64);
    ctx.textAlign = 'left';
    ctx.fillStyle = DIM;
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText('CHART TIME', 26, 32);
    ctx.fillText('FUEL', 150, 32);
    ctx.fillText('HULL', 300, 32);
    ctx.fillText('FINDINGS', 452, 32);
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillStyle = game.timeLeft <= 20 ? '#ff8a7a' : INK;
    ctx.fillText(formatClock(game.timeLeft), 26, 58);
    ctx.fillStyle = INK;
    ctx.fillText(`${game.discoveries.length} / ${game.world.bodies.length}`, 452, 58);
    bar(ctx, 150, 44, 128, 10, game.fuel / CONFIG.ship.startFuel, game.fuel <= 22 ? '#ff8a7a' : '#ffd166');
    bar(ctx, 300, 44, 128, 10, game.hull / CONFIG.ship.startHull, game.hull <= 30 ? '#ff8a7a' : '#7fd4a8');

    // Score and the current instruction line.
    ctx.textAlign = 'right';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(`SCORE ${game.score}`, this.width - 22, 38);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    const hint = game.state === 'play'
      ? (game.scanTarget ? 'Hold SPACE / E to scan the signal' : 'Fly to a signal — WASD / arrows, or hold the pointer')
      : '';
    ctx.fillText(hint, this.width - 22, 60);

    if (game.eventText && game.state === 'play') {
      ctx.textAlign = 'center';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillStyle = '#ffb35c';
      ctx.fillText(game.eventText, this.width / 2, this.height - 22);
    }
  }

  drawToast(game) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.fillText(game.message, this.width / 2, 104);
  }

  drawStart(game) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(3, 6, 12, 0.62)';
    ctx.fillRect(0, 0, this.width, this.height);
    const w = Math.min(620, this.width - 40);
    const h = 430;
    const x = (this.width - w) / 2;
    const y = (this.height - h) / 2;
    panel(ctx, x, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = DIM;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('A SURVEY OF THE VELA REACH', this.width / 2, y + 52);
    ctx.fillStyle = INK;
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText('STARWARD', this.width / 2, y + 112);
    ctx.fillStyle = ACCENT;
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('— The Kestrel Survey —', this.width / 2, y + 142);
    ctx.fillStyle = INK;
    ctx.font = '14px system-ui, sans-serif';
    const lines = [
      'One ship. One uncharted reach. Three minutes of chart time.',
      'Fly the Kestrel to each signal and hold a scan to log it:',
      'planets to chart, wrecks to mark, anomalies to survive.',
      'Watch your fuel, your hull, and the clock — when any of',
      'them runs out, the survey ends and the dossier is sealed.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, this.width / 2, y + 182 + i * 22));
    ctx.fillStyle = DIM;
    ctx.font = '12.5px system-ui, sans-serif';
    ctx.fillText('Move: WASD / arrow keys, or hold mouse / touch', this.width / 2, y + 312);
    ctx.fillText('Scan: hold SPACE or E inside a signal ring', this.width / 2, y + 334);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('Press ENTER or click to launch', this.width / 2, y + 386);
  }

  drawDiscovery(game) {
    const ctx = this.ctx;
    const body = game.lastDiscovery;
    if (!body) return;
    ctx.fillStyle = 'rgba(3, 6, 12, 0.55)';
    ctx.fillRect(0, 0, this.width, this.height);
    const w = Math.min(560, this.width - 40);
    const h = 356;
    const x = (this.width - w) / 2;
    const y = (this.height - h) / 2;
    panel(ctx, x, y, w, h);
    const style = KIND_STYLE[body.kind];
    ctx.textAlign = 'center';
    ctx.fillStyle = style.colour;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`${style.label.toUpperCase()} LOGGED · ${body.designation === body.name ? 'NEW ENTRY' : body.designation}`, this.width / 2, y + 42);
    ctx.fillStyle = INK;
    ctx.font = 'bold 27px system-ui, sans-serif';
    ctx.fillText(body.name, this.width / 2, y + 80);
    ctx.fillStyle = RARITY_COLOUR[body.rarity];
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`${body.rarity} · +${game.lastScore} points`, this.width / 2, y + 106);

    ctx.font = '13px system-ui, sans-serif';
    const facts = discoveryFacts(body);
    facts.forEach((fact, i) => {
      const colX = x + 46 + (i % 2) * (w / 2 - 30);
      const rowY = y + 140 + Math.floor(i / 2) * 24;
      ctx.textAlign = 'left';
      ctx.fillStyle = DIM;
      ctx.fillText(fact[0], colX, rowY);
      ctx.fillStyle = INK;
      ctx.fillText(fact[1], colX + 108, rowY);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = INK;
    ctx.font = '13.5px system-ui, sans-serif';
    wrapText(ctx, body.note, this.width / 2, y + 140 + Math.ceil(facts.length / 2) * 24 + 22, w - 84, 20);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('Press ENTER or click to continue the survey', this.width / 2, y + h - 24);
  }

  drawEnd(game) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(3, 6, 12, 0.66)';
    ctx.fillRect(0, 0, this.width, this.height);
    const summary = game.summary;
    const w = Math.min(600, this.width - 40);
    const h = 470;
    const x = (this.width - w) / 2;
    const y = (this.height - h) / 2;
    panel(ctx, x, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = DIM;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('SURVEY DOSSIER · KESTREL, VELA REACH', this.width / 2, y + 40);
    ctx.fillStyle = INK;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('The Survey Ends', this.width / 2, y + 78);
    ctx.fillStyle = '#ffb35c';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(game.endReason, this.width / 2, y + 104);

    ctx.font = '15px system-ui, sans-serif';
    const rows = [
      ['Discoveries', `${summary.discovered} of ${summary.totalBodies} signals`],
      ['Planets charted', String(summary.byKind.planet)],
      ['Wrecks marked', String(summary.byKind.wreck)],
      ['Anomalies logged', String(summary.byKind.anomaly)],
      ['Common / Uncommon', `${summary.byRarity.Common} / ${summary.byRarity.Uncommon}`],
      ['Rare / Exotic', `${summary.byRarity.Rare} / ${summary.byRarity.Exotic}`],
      ['Fuel remaining', `${Math.max(0, Math.round(game.fuel))}`],
      ['Hull remaining', `${Math.max(0, Math.round(game.hull))}`],
    ];
    rows.forEach((row, i) => {
      const rowY = y + 142 + i * 26;
      ctx.textAlign = 'left';
      ctx.fillStyle = DIM;
      ctx.fillText(row[0], x + 60, rowY);
      ctx.textAlign = 'right';
      ctx.fillStyle = INK;
      ctx.fillText(row[1], x + w - 60, rowY);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`FINAL SCORE  ${summary.score}`, this.width / 2, y + 142 + rows.length * 26 + 18);
    ctx.fillStyle = DIM;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(gradeFor(summary), this.width / 2, y + 142 + rows.length * 26 + 46);
    ctx.fillStyle = ACCENT;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('Press ENTER or click to fly a new seed', this.width / 2, y + h - 22);
  }
}

// The parameter rows on a discovery card, per kind.
function discoveryFacts(body) {
  if (body.kind === 'planet') {
    return [
      ['Class', body.sizeClass],
      ['Surface', body.surface],
      ['Atmosphere', body.atmosphere],
      ['Temperature', `${body.temperatureC}°C`],
      ['Magnetic field', body.magnetosphere],
      ['Radiation', `${body.radiationSv} mSv`],
    ];
  }
  if (body.kind === 'wreck') {
    return [
      ['Years adrift', String(body.ageYears)],
      ['Cause of loss', body.cause],
      ['Salvage value', body.salvage],
      ['Radiation', `${body.radiationSv} mSv`],
    ];
  }
  return [
    ['Radiation', `${body.radiationSv} mSv`],
    ['Signal period', `${body.periodSeconds}s`],
    ['Sensor conflicts', String(body.disagreement)],
    ['Advisory', 'Keep distance'],
  ];
}

function gradeFor(summary) {
  const ratio = summary.totalBodies === 0 ? 0 : summary.discovered / summary.totalBodies;
  if (ratio >= 0.85) return 'Survey grade: EXEMPLARY — the reach is mapped.';
  if (ratio >= 0.6) return 'Survey grade: THOROUGH — a chart worth sailing by.';
  if (ratio >= 0.35) return 'Survey grade: PARTIAL — the reach keeps some secrets.';
  return 'Survey grade: FRAGMENTARY — barely a sketch of the dark.';
}

// Word-wrap helper for the discovery prose.
function wrapText(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(trial).width > maxWidth && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line !== '') lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, cx, y + i * lineHeight));
  return lines.length;
}
