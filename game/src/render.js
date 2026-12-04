// The renderer: one canvas, painted every frame. First it draws the chart
// (a parallax starfield, every revealed body, the ore belt, the ship with
// its thruster flame and navigation line), then the interface on top: the
// resource bar, the discovery log, the context hint, the minimap, and the
// title, pause and expedition-summary screens. No images are loaded; every
// planet, ring and nebula is drawn from its own geometry and colour.

import {
  DOCK_RANGE, FUEL_MAX, HULL_MAX, MISSION_SECONDS, SCAN_RANGE, TITLE_LINES,
} from './config.js';
import {
  LOG_SHOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
  contextAction, expeditionSummary, nearestBody,
} from './world.js';

const FONT = '14px "Segoe UI", system-ui, sans-serif';
const FONT_BIG = 'bold 15px "Segoe UI", system-ui, sans-serif';

/**
 * @param {HTMLCanvasElement} canvas
 */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let viewW = 0;
  let viewH = 0;
  let dpr = 1;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    canvas.style.width = `${viewW}px`;
    canvas.style.height = `${viewH}px`;
  }
  resize();
  window.addEventListener('resize', resize);

  /** The camera: centred on the ship, clamped to the chart's edges. */
  function camera(world) {
    const cx = Math.max(viewW / 2, Math.min(4200 - viewW / 2, world.ship.x));
    const cy = Math.max(viewH / 2, Math.min(3000 - viewH / 2, world.ship.y));
    return { x: cx - viewW / 2, y: cy - viewH / 2 };
  }

  function drawStars(world, cam, t) {
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, viewW, viewH);
    for (const star of world.stars) {
      const sx = (star.x - cam.x * star.layer) % 4200;
      const sy = (star.y - cam.y * star.layer) % 3000;
      const px = sx < 0 ? sx + 4200 : sx;
      const py = sy < 0 ? sy + 3000 : sy;
      if (px < -4 || px > viewW + 4 || py < -4 || py > viewH + 4) continue;
      const alpha = 0.45 + 0.45 * Math.sin(t * 1.4 + star.tw);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#cfe4ff';
      ctx.beginPath();
      ctx.arc(px, py, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawBody(world, body, cam, t) {
    const x = body.x - cam.x;
    const y = body.y - cam.y;
    if (x < -body.r - 80 || x > viewW + body.r + 80 || y < -body.r - 80 || y > viewH + body.r + 80) return;
    ctx.save();
    ctx.translate(x, y);
    if (body.kind === 'nebula') {
      const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, body.r);
      grad.addColorStop(0, 'rgba(166,120,232,0.34)');
      grad.addColorStop(0.7, 'rgba(166,120,232,0.12)');
      grad.addColorStop(1, 'rgba(166,120,232,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, body.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(220,200,255,0.8)';
      for (let i = 0; i < 5; i++) {
        const a = t * 0.3 + i * 1.3;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * body.r * 0.45, Math.sin(a * 1.7) * body.r * 0.4, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (body.kind === 'hole') {
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, body.r * 2.4);
      grad.addColorStop(0, '#000');
      grad.addColorStop(0.45, '#1a1030');
      grad.addColorStop(0.62, '#ff9a3d');
      grad.addColorStop(0.68, 'rgba(255,154,61,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, body.r * 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,180,90,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, body.r * 1.7, body.r * 0.5, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const grad = ctx.createRadialGradient(-body.r * 0.35, -body.r * 0.35, body.r * 0.1, 0, 0, body.r);
      grad.addColorStop(0, lighten(body.color));
      grad.addColorStop(0.55, body.color);
      grad.addColorStop(1, shade(body.color));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, body.r, 0, Math.PI * 2);
      ctx.fill();
      if (body.kind === 'giant') {
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 5;
        for (const off of [-body.r * 0.45, 0, body.r * 0.45]) {
          ctx.beginPath();
          ctx.ellipse(0, off, body.r * 0.96, body.r * 0.16, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(230,120,60,0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(body.r * 0.3, body.r * 0.25, body.r * 0.3, body.r * 0.14, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (body.kind === 'planet' || body.kind === 'moon') {
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        for (let i = 0; i < 4; i++) {
          const a = i * 1.9 + body.x * 0.01;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * body.r * 0.5, Math.sin(a * 2.3) * body.r * 0.45, body.r * 0.13, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (body.kind === 'station') {
        ctx.strokeStyle = '#e8f6ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, body.r * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#e8f6ff';
        ctx.fillRect(-4, -body.r - 8, 8, 16);
        ctx.fillRect(-body.r - 8, -4, 16, 8);
      }
      if (body.kind === 'wreck') {
        ctx.strokeStyle = '#dfe6ee';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-body.r * 0.8, 0);
        ctx.lineTo(body.r * 0.6, -body.r * 0.25);
        ctx.lineTo(body.r * 0.8, body.r * 0.2);
        ctx.lineTo(-body.r * 0.4, body.r * 0.4);
        ctx.closePath();
        ctx.stroke();
      }
      if (body.kind === 'beacon') {
        const pulse = 0.5 + 0.5 * Math.sin(t * 3);
        ctx.strokeStyle = `rgba(255,215,106,${0.35 + pulse * 0.5})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, body.r + 8 + pulse * 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffd76a';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // The name, and a check mark for a charted body.
    ctx.font = FONT_BIG;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(230,240,255,0.92)';
    ctx.fillText(body.name, 0, -body.r - 12);
    if (body.scanned) {
      ctx.fillStyle = '#7be0c3';
      ctx.fillText('✓ charted', 0, body.r + 20);
    } else if (body.kind !== 'station') {
      ctx.fillStyle = 'rgba(160,180,210,0.75)';
      ctx.font = FONT;
      ctx.fillText('unscanned', 0, body.r + 20);
    }
    ctx.restore();
  }

  function drawShip(world, cam, t) {
    const ship = world.ship;
    const x = ship.x - cam.x;
    const y = ship.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ship.angle);
    // Thruster flame, flickering while the engine burns.
    if (world.burning && world.fuel > 0) {
      const flicker = 14 + Math.sin(t * 42) * 5 + Math.random() * 4;
      const grad = ctx.createLinearGradient(-12, 0, -12 - flicker, 0);
      grad.addColorStop(0, 'rgba(255,200,90,0.95)');
      grad.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-12, -5);
      ctx.lineTo(-12 - flicker, 0);
      ctx.lineTo(-12, 5);
      ctx.closePath();
      ctx.fill();
    }
    // The Kestrel: a dart hull with twin wings, pale against the dark.
    ctx.fillStyle = '#dfe9f5';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, -11);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7fd4ff';
    ctx.beginPath();
    ctx.arc(4, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // The scan ring, shown while a scan is running.
    if (world.scan) {
      const p = world.scan.progress;
      ctx.strokeStyle = '#7be0c3';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, 34 + p * 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(123,224,195,0.5)';
      ctx.beginPath();
      ctx.arc(x, y, 34 + p * 40, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
      ctx.stroke();
    }
    // The navigation line out to the clicked target.
    if (world.nav) {
      ctx.setLineDash([6, 8]);
      ctx.strokeStyle = 'rgba(127,212,255,0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(world.nav.x - cam.x, world.nav.y - cam.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#7fd4ff';
      ctx.beginPath();
      ctx.arc(world.nav.x - cam.x, world.nav.y - cam.y, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawRocks(world, cam) {
    ctx.fillStyle = '#8b7d6b';
    for (const rock of world.rocks) {
      if (rock.ore <= 0) continue;
      const x = rock.x - cam.x;
      const y = rock.y - cam.y;
      if (x < -30 || x > viewW + 30 || y < -30 || y > viewH + 30) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rock.angle);
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const rr = rock.r * (0.75 + ((i * 37) % 10) / 40);
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8b7d6b';
      ctx.restore();
    }
  }

  function drawBar(label, value, max, x, y, width, color) {
    ctx.font = FONT_BIG;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(230,240,255,0.95)';
    ctx.fillText(label, x, y + 13);
    const barX = x + 64;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(barX, y, width, 12);
    ctx.fillStyle = color;
    ctx.fillRect(barX, y, Math.max(0, (value / max) * width), 12);
    ctx.fillStyle = '#fff';
    ctx.font = FONT;
    ctx.fillText(`${Math.ceil(value)}`, barX + width + 8, y + 11);
  }

  function drawHud(world) {
    ctx.fillStyle = 'rgba(4,8,18,0.72)';
    ctx.fillRect(0, 0, viewW, 46);
    drawBar('FUEL', world.fuel, FUEL_MAX, 14, 17, 150, world.fuel < 25 ? '#ff7a5c' : '#ffb84d');
    drawBar('HULL', world.hull, HULL_MAX, 260, 17, 120, world.hull < 30 ? '#ff7a5c' : '#7be0c3');
    ctx.font = FONT_BIG;
    ctx.fillStyle = 'rgba(230,240,255,0.95)';
    ctx.textAlign = 'left';
    ctx.fillText(`◈ ${world.credits} cr`, 480, 30);
    ctx.fillText(`✦ ${world.data} data`, 590, 30);
    ctx.fillText(`☄ ${world.discoveries} found`, 700, 30);
    const left = Math.max(0, world.clock);
    const mm = Math.floor(left / 60);
    const ss = Math.floor(left % 60).toString().padStart(2, '0');
    ctx.textAlign = 'right';
    ctx.fillStyle = left < 60 ? '#ff7a5c' : 'rgba(230,240,255,0.95)';
    ctx.fillText(`T-${mm}:${ss}`, viewW - 16, 30);
    ctx.textAlign = 'left';
  }

  function drawLog(world) {
    const lines = world.log.slice(-LOG_SHOWN);
    const lineHeight = 19;
    const boxH = lines.length * lineHeight + 30;
    // The log sits above the hint bar, never underneath it.
    const boxBottom = viewH - 44;
    ctx.fillStyle = 'rgba(4,8,18,0.66)';
    ctx.fillRect(12, boxBottom - boxH, 430, boxH);
    ctx.font = FONT_BIG;
    ctx.fillStyle = '#9fc6e8';
    ctx.textAlign = 'left';
    ctx.fillText('DISCOVERY LOG', 22, boxBottom - boxH + 20);
    ctx.font = FONT;
    lines.forEach((entry, i) => {
      ctx.fillStyle = i === lines.length - 1 ? '#ffffff' : 'rgba(215,230,245,0.78)';
      ctx.fillText(wrapLine(entry.text, 56), 22, boxBottom - boxH + 42 + i * lineHeight);
    });
  }

  function drawHint(world) {
    const action = contextAction(world);
    const near = nearestBody(world, SCAN_RANGE);
    let hint = 'WASD / arrows thrust · Space brake · Click chart to mark a target · P pause · M mute';
    if (world.scan) hint = `Scanning ${world.scan.body.name}… ${Math.round(world.scan.progress * 100)}% — hold position`;
    else if (action) hint = `Press E — ${action.verb}`;
    else if (near && near.body.scanned) hint = `${near.body.name} already charted — fly on, pilot.`;
    ctx.font = FONT;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(4,8,18,0.66)';
    const textW = ctx.measureText(hint).width;
    ctx.fillRect(viewW / 2 - textW / 2 - 12, viewH - 30, textW + 24, 22);
    ctx.fillStyle = '#cfe4ff';
    ctx.fillText(hint, viewW / 2, viewH - 15);
  }

  function drawMinimap(world) {
    const mapW = 190;
    const mapH = 128;
    const mapX = viewW - mapW - 14;
    const mapY = 56;
    ctx.fillStyle = 'rgba(4,8,18,0.66)';
    ctx.fillRect(mapX, mapY, mapW, mapH);
    ctx.strokeStyle = 'rgba(160,190,220,0.5)';
    ctx.strokeRect(mapX, mapY, mapW, mapH);
    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#9fc6e8';
    ctx.textAlign = 'left';
    ctx.fillText('VELA REACH', mapX + 6, mapY + 14);
    const scaleX = mapW / 4200;
    const scaleY = mapH / 3000;
    for (const body of world.bodies) {
      if (!body.revealed) continue;
      ctx.fillStyle = body.scanned ? '#7be0c3' : body.color;
      ctx.beginPath();
      ctx.arc(mapX + body.x * scaleX, mapY + body.y * scaleY, body.kind === 'giant' ? 5 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(mapX + world.ship.x * scaleX, mapY + world.ship.y * scaleY, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBanner(world) {
    if (!world.banner) return;
    const age = world.time - world.bannerAt;
    if (age > 6) return;
    // Fade in fast from a visible floor, fade out over the last second.
    const alpha = age < 0.4 ? 0.55 + (age / 0.4) * 0.45 : age > 5 ? 6 - age : 1;
    ctx.globalAlpha = alpha;
    const lines = wrapText(world.banner.text, 76);
    const boxH = 56 + lines.length * 20;
    ctx.fillStyle = 'rgba(4,10,22,0.85)';
    ctx.fillRect(viewW / 2 - 330, 70, 660, boxH);
    ctx.strokeStyle = '#7be0c3';
    ctx.lineWidth = 2;
    ctx.strokeRect(viewW / 2 - 330, 70, 660, boxH);
    ctx.textAlign = 'center';
    ctx.font = 'bold 19px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#7be0c3';
    ctx.fillText(world.banner.title, viewW / 2, 100);
    ctx.font = FONT;
    ctx.fillStyle = '#e6f0fb';
    lines.forEach((line, i) => ctx.fillText(line, viewW / 2, 126 + i * 20));
    ctx.globalAlpha = 1;
  }

  function drawPanel(x, y, pw, ph) {
    ctx.fillStyle = 'rgba(4,10,22,0.88)';
    ctx.fillRect(x, y, pw, ph);
    ctx.strokeStyle = 'rgba(127,212,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, pw, ph);
  }

  function drawTitle(world) {
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, viewW, viewH);
    drawStars(world, { x: 0, y: 0 }, world.time);
    drawPanel(viewW / 2 - 360, viewH / 2 - 190, 720, 380);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7fd4ff';
    ctx.font = 'bold 46px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('STARWARD', viewW / 2, viewH / 2 - 118);
    ctx.fillStyle = '#e6f0fb';
    ctx.font = '20px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('The Kestrel Survey', viewW / 2, viewH / 2 - 84);
    ctx.font = FONT;
    ctx.fillStyle = '#cfe4ff';
    TITLE_LINES.forEach((line, i) => ctx.fillText(line, viewW / 2, viewH / 2 - 44 + i * 22));
    ctx.font = FONT_BIG;
    ctx.fillStyle = '#ffd76a';
    const blink = 0.6 + 0.4 * Math.sin(world.time * 3);
    ctx.globalAlpha = blink;
    ctx.fillText('Press ENTER or click to launch the expedition', viewW / 2, viewH / 2 + 52);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#9fc6e8';
    ctx.font = FONT;
    ctx.fillText('WASD / arrows — thrust · Space — brake · E — scan / dock · Click — mark a target', viewW / 2, viewH / 2 + 84);
    ctx.fillText('10 minutes on the clock. Fuel is time. The far worlds pay best.', viewW / 2, viewH / 2 + 108);
    if (world.best > 0) {
      ctx.fillStyle = '#7be0c3';
      ctx.fillText(`Best expedition so far: ${world.best} points`, viewW / 2, viewH / 2 + 140);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(3,6,14,0.7)';
    ctx.fillRect(0, 0, viewW, viewH);
    drawPanel(viewW / 2 - 220, viewH / 2 - 80, 440, 160);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e6f0fb';
    ctx.font = 'bold 30px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('PAUSED', viewW / 2, viewH / 2 - 24);
    ctx.font = FONT;
    ctx.fillStyle = '#cfe4ff';
    ctx.fillText('Press P to resume · the clock is stopped', viewW / 2, viewH / 2 + 14);
  }

  function drawOver(world) {
    const summary = expeditionSummary(world);
    ctx.fillStyle = 'rgba(3,6,14,0.78)';
    ctx.fillRect(0, 0, viewW, viewH);
    drawPanel(viewW / 2 - 340, viewH / 2 - 210, 680, 420);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7fd4ff';
    ctx.font = 'bold 34px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('EXPEDITION COMPLETE', viewW / 2, viewH / 2 - 160);
    ctx.font = 'bold 52px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(`${summary.score} pts`, viewW / 2, viewH / 2 - 96);
    ctx.font = FONT;
    ctx.fillStyle = '#e6f0fb';
    const rows = [
      `Discoveries: ${summary.discoveries} of ${summary.totalBodies} charted places`,
      `Survey data found: ${summary.data} · Credits held: ${summary.credits}`,
      `Distance flown: ${summary.distance.toLocaleString('en-US')} chart units in ${Math.floor(summary.timeUsed / 60)}:${String(summary.timeUsed % 60).padStart(2, '0')}`,
      '',
      summary.reason,
    ];
    rows.forEach((row, i) => ctx.fillText(wrapLine(row, 78), viewW / 2, viewH / 2 - 48 + i * 22));
    ctx.font = FONT_BIG;
    const blink = 0.6 + 0.4 * Math.sin(world.time * 3);
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#7be0c3';
    ctx.fillText('Press ENTER to fly again', viewW / 2, viewH / 2 + 84);
    ctx.globalAlpha = 1;
    if (world.best > 0) {
      ctx.fillStyle = '#9fc6e8';
      ctx.font = FONT;
      ctx.fillText(`Best expedition: ${world.best} points`, viewW / 2, viewH / 2 + 118);
    }
  }

  /** Paint the world for the current screen, at wall-clock time `t`. */
  function draw(world, t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (world.screen === SCREEN_TITLE) {
      drawTitle(world);
      return;
    }
    const cam = camera(world);
    drawStars(world, cam, t);
    drawRocks(world, cam);
    for (const body of world.bodies) {
      if (body.revealed) drawBody(world, body, cam, t);
    }
    // A scan-range ring around the nearest unscanned body: a quiet invitation.
    const near = nearestBody(world, SCAN_RANGE);
    if (near && !near.body.scanned && near.body.kind !== 'station' && world.screen === SCREEN_PLAY) {
      ctx.strokeStyle = 'rgba(123,224,195,0.35)';
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(near.body.x - cam.x, near.body.y - cam.y, near.body.r + 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    drawShip(world, cam, t);
    drawHud(world);
    drawLog(world);
    drawHint(world);
    drawMinimap(world);
    drawBanner(world);
    if (world.screen === SCREEN_PAUSED) drawPaused();
    if (world.screen === SCREEN_OVER) drawOver(world);
  }

  return { draw, resize, size: () => ({ w: viewW, h: viewH }) };
}

/** Split text into lines of at most `max` characters, on word boundaries. */
function wrapText(text, max) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if (line.length + word.length + 1 > max && line.length > 0) {
      lines.push(line);
      line = word;
    } else {
      line = line.length === 0 ? word : `${line} ${word}`;
    }
  }
  if (line.length > 0) lines.push(line);
  return lines;
}

/** Shorten a line for one-line HUD text; the log keeps full sentences. */
function wrapLine(text, max) {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** Shift a hex colour toward white (for a lit edge) or black (for shade). */
function lighten(hex) {
  return mix(hex, '#ffffff', 0.45);
}
function shade(hex) {
  return mix(hex, '#000000', 0.45);
}
function mix(hex, other, amount) {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(other.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) * (1 - amount) + ((b >> 16) & 255) * amount);
  const g = Math.round(((a >> 8) & 255) * (1 - amount) + ((b >> 8) & 255) * amount);
  const blue = Math.round((a & 255) * (1 - amount) + (b & 255) * amount);
  return `rgb(${r},${g},${blue})`;
}
