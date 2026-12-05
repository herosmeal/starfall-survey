// The renderer: starfield, nebulae, the sun, the sites, the ship and the
// screens. The camera follows the ship in play and frames the whole system
// on the title screen. All drawing is canvas 2D with gradients and shapes —
// no image assets, so the game needs no files beyond its code.

import { VIEW_H, VIEW_W } from './config.js';
import { clockText } from './world.js';
import { sitePosition } from './planets.js';
import {
  drawLog, drawMinimap, drawOverlay, drawSitePanel, drawStatusLine, drawTopBar,
} from './hud.js';
import { nearestSite } from './planets.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PLAY_ZOOM = 0.5;
const TITLE_ZOOM = 0.17;

/** A camera that follows a world point, in screen pixels. */
export function createCamera() {
  return { x: 0, y: 0, zoom: PLAY_ZOOM };
}

/** Ease the camera toward the ship each frame (title framing is separate). */
export function updateCamera(camera, ship, dt) {
  const k = Math.min(1, dt * 4);
  camera.x += (ship.x - camera.x) * k;
  camera.y += (ship.y - camera.y) * k;
  camera.zoom = PLAY_ZOOM;
}

/** World point -> canvas pixels through the camera. */
export function worldToScreen(camera, x, y) {
  return {
    x: (x - camera.x) * camera.zoom + VIEW_W / 2,
    y: (y - camera.y) * camera.zoom + VIEW_H / 2,
  };
}

/** Canvas pixels -> world point through the camera. */
export function screenToWorld(camera, x, y) {
  return {
    x: (x - VIEW_W / 2) / camera.zoom + camera.x,
    y: (y - VIEW_H / 2) / camera.zoom + camera.y,
  };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function drawBackground(state, camera, time) {
    const gradient = ctx.createRadialGradient(
      VIEW_W / 2, VIEW_H / 2, 100, VIEW_W / 2, VIEW_H / 2, 900,
    );
    gradient.addColorStop(0, '#0b1526');
    gradient.addColorStop(1, '#04070f');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Nebula clouds, drawn as soft screen-space glows at their world spots.
    for (const nebula of state.nebulae) {
      const p = worldToScreen(camera, nebula.x, nebula.y);
      const r = nebula.radius * camera.zoom;
      if (r < 4) continue;
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      glow.addColorStop(0, nebula.color + '55');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    }

    // Stars twinkle on a fixed cycle so the frame is deterministic per time.
    for (const star of state.stars) {
      const p = worldToScreen(camera, star.x, star.y);
      if (p.x < -4 || p.x > VIEW_W + 4 || p.y < -4 || p.y > VIEW_H + 4) continue;
      const twinkle = 0.7 + 0.3 * Math.sin(time * 2 + star.twinkle);
      ctx.fillStyle = `rgba(255, 255, 255, ${(star.bright * twinkle).toFixed(3)})`;
      ctx.fillRect(p.x, p.y, star.size, star.size);
    }

    // The sun at the system's heart, with a warm glow.
    const sun = worldToScreen(camera, 0, 0);
    const sunR = 70 * camera.zoom;
    const glow = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, sunR * 4);
    glow.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
    glow.addColorStop(0.4, 'rgba(255, 140, 60, 0.18)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - sunR * 4, sun.y - sunR * 4, sunR * 8, sunR * 8);
    const core = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, sunR);
    core.addColorStop(0, '#fff3c4');
    core.addColorStop(0.6, '#ffb347');
    core.addColorStop(1, '#e07b2a');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, Math.max(6, sunR), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KESTREL', sun.x, sun.y + Math.max(6, sunR) + 16);
  }

  function drawOrbitRings(state, camera) {
    ctx.strokeStyle = 'rgba(127, 212, 255, 0.10)';
    ctx.lineWidth = 1;
    for (const site of state.sites) {
      const centre = worldToScreen(camera, 0, 0);
      ctx.beginPath();
      ctx.arc(centre.x, centre.y, site.orbit * camera.zoom, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawSite(state, site, time, camera) {
    const pos = sitePosition(site, time);
    const p = worldToScreen(camera, pos.x, pos.y);
    const r = Math.max(3, site.radius * camera.zoom);
    if (p.x < -r - 80 || p.x > VIEW_W + r + 80 || p.y < -r - 80 || p.y > VIEW_H + r + 80) return;

    if (site.kind === 'station') {
      drawStation(p, r, time);
    } else if (site.kind === 'derelict') {
      drawDerelict(p, r, site, time);
    } else if (site.kind === 'anomaly') {
      drawAnomaly(p, r, site, time);
    } else if (site.kind === 'asteroid') {
      drawAsteroidField(p, r, site, time);
    } else {
      drawPlanetBody(p, r, site, time);
    }

    // Scan ring while a scan runs; a green tick once surveyed.
    if (state.scanning === site) {
      ctx.strokeStyle = '#7fd4ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 10, -Math.PI / 2, -Math.PI / 2 + site.scanProgress * Math.PI * 2);
      ctx.stroke();
    }
    if (site.surveyed) {
      ctx.fillStyle = '#7fe0a8';
      ctx.font = `bold ${Math.max(12, r * 0.7)}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('✓', p.x, p.y - r - 22);
    } else if (site.scanned) {
      ctx.fillStyle = '#7fd4ff';
      ctx.font = `bold ${Math.max(11, r * 0.5)}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('◉ scanned', p.x, p.y - r - 22);
    }

    // Name label, always legible.
    ctx.fillStyle = '#dceaf5';
    ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(site.name.toUpperCase(), p.x, p.y + r + 18);
  }

  function drawPlanetBody(p, r, site, time) {
    const body = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.1, p.x, p.y, r);
    body.addColorStop(0, site.accent);
    body.addColorStop(0.55, site.color);
    body.addColorStop(1, '#0a0f18');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    // Bands on the gas giant, craters on the rocky worlds.
    if (site.ring) {
      ctx.strokeStyle = 'rgba(232, 210, 122, 0.7)';
      ctx.lineWidth = Math.max(1, r * 0.08);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 1.7, r * 0.45, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(138, 111, 184, 0.5)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 1.25, r * 0.32, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      const spots = site.id === 'verdant' ? 3 : 5;
      for (let i = 0; i < spots; i += 1) {
        const a = (i / spots) * Math.PI * 2 + site.angle;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * r * 0.5, p.y + Math.sin(a) * r * 0.45, r * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Atmosphere rim.
    ctx.strokeStyle = site.accent + '66';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawStation(p, r, time) {
    ctx.strokeStyle = '#c8d2e0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#1b2636';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
    // Spokes and docking arms, slowly rotating.
    ctx.strokeStyle = '#7fd4ff';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i += 1) {
      const a = time * 0.15 + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * r * 0.4, p.y + Math.sin(a) * r * 0.4);
      ctx.lineTo(p.x + Math.cos(a) * r * 1.25, p.y + Math.sin(a) * r * 1.25);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawDerelict(p, r, site, time) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.sin(time * 0.2) * 0.08 - 0.5);
    ctx.fillStyle = '#8a8f98';
    ctx.fillRect(-r * 1.2, -r * 0.32, r * 2.4, r * 0.64);
    ctx.fillStyle = '#5a6068';
    ctx.fillRect(-r * 0.5, -r * 0.55, r * 0.9, r * 0.35);
    ctx.fillStyle = '#ffb347';
    ctx.fillRect(r * 0.55, -r * 0.12, r * 0.2, r * 0.24);
    ctx.strokeStyle = 'rgba(255,179,71,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-r * 1.2, -r * 0.32, r * 2.4, r * 0.64);
    ctx.restore();
  }

  function drawAnomaly(p, r, site, time) {
    const pulse = 1 + 0.15 * Math.sin(time * 3);
    const core = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 1.6 * pulse);
    core.addColorStop(0, '#e8c8ff');
    core.addColorStop(0.4, '#b06fd8');
    core.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 1.6 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7ff0d4';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 2; i += 1) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * (1.3 + i * 0.5) * pulse, time * 0.8 + i, time * 0.8 + i + Math.PI * 1.2);
      ctx.stroke();
    }
  }

  function drawAsteroidField(p, r, site, time) {
    ctx.fillStyle = '#a89a80';
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2 + site.angle * 0.5;
      const rr = r * (0.35 + ((i * 37) % 10) / 14);
      const ax = p.x + Math.cos(a) * rr;
      const ay = p.y + Math.sin(a) * rr * 0.7;
      const size = r * (0.12 + ((i * 13) % 5) / 40);
      ctx.beginPath();
      ctx.arc(ax, ay, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(232, 210, 122, 0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawShip(state, camera, time) {
    const ship = state.ship;
    const p = worldToScreen(camera, ship.x, ship.y);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ship.angle);
    // Engine flame, flickering with time.
    if (ship.thrusting) {
      const flicker = 14 + 6 * Math.sin(time * 40);
      const flame = ctx.createLinearGradient(-10, 0, -10 - flicker - 14, 0);
      flame.addColorStop(0, '#ffd76a');
      flame.addColorStop(0.5, '#ff8c42');
      flame.addColorStop(1, 'rgba(255, 80, 40, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-10, -5);
      ctx.lineTo(-10 - flicker - 12, 0);
      ctx.lineTo(-10, 5);
      ctx.closePath();
      ctx.fill();
    }
    // A dark halo so the white hull reads against the sun and bright sites.
    ctx.fillStyle = 'rgba(2, 6, 12, 0.55)';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    // Hull: a dart silhouette with a gold stripe and a glass cockpit.
    ctx.fillStyle = '#e8eef5';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, -9);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 9);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#7fd4ff';
    ctx.beginPath();
    ctx.arc(6, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(14, -3);
    ctx.lineTo(4, -3);
    ctx.moveTo(14, 3);
    ctx.lineTo(4, 3);
    ctx.stroke();
    ctx.restore();

    // Waypoint line and marker.
    if (state.waypoint) {
      const w = worldToScreen(camera, state.waypoint.x, state.waypoint.y);
      ctx.strokeStyle = 'rgba(255, 179, 71, 0.6)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(w.x, w.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(w.x, w.y, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w.x - 12, w.y);
      ctx.lineTo(w.x + 12, w.y);
      ctx.moveTo(w.x, w.y - 12);
      ctx.lineTo(w.x, w.y + 12);
      ctx.stroke();
    }
  }

  function drawTitle(state, best) {
    const camera = { x: 0, y: 0, zoom: TITLE_ZOOM };
    drawBackground(state, camera, state.time);
    drawOrbitRings(state, camera);
    for (const site of state.sites) drawSite(state, site, state.time, camera);
    // A solid panel behind the text so the system map never collides with it.
    ctx.fillStyle = 'rgba(4, 8, 16, 0.82)';
    ctx.fillRect(170, 190, 940, 400);
    ctx.strokeStyle = 'rgba(127, 212, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(170.5, 190.5, 940, 400);
    drawOverlay(ctx, 'STARFALL SURVEY', [
      'Pilot a survey ship across the Kestrel Reach — scan the sites,',
      'survey them before the mission window closes, and mind the fuel:',
      'the richest finds lie far out, past the gas giant and the derelict.',
      '',
      'W / ↑ thrust · A D turn · S brake · E scan · F survey · J jump (after the Relay)',
      'Click a site to scan or survey it · click empty space to set a waypoint',
      'Refuel at Haven Station · scoop fuel skimming Brumal · shelter from the flare',
      '',
      best > 0 ? `Best survey: ${best} / 100` : 'Your first survey awaits.',
      '',
      'Press SPACE or click to launch',
    ]);
  }

  function drawPlay(state, camera) {
    drawBackground(state, camera, state.time);
    drawOrbitRings(state, camera);
    for (const site of state.sites) drawSite(state, site, state.time, camera);
    drawShip(state, camera, state.time);
    drawTopBar(ctx, state);
    drawSitePanel(ctx, state, nearestSite(state.sites, state.ship.x, state.ship.y, state.time));
    drawLog(ctx, state);
    drawMinimap(ctx, state);
    drawStatusLine(ctx, state);
  }

  function drawOver(state, best) {
    drawPlay(state, { x: state.ship.x, y: state.ship.y, zoom: PLAY_ZOOM });
    const title = state.won ? 'MISSION COMPLETE' : 'MISSION FAILED';
    const reason =
      state.endReason === 'complete'
        ? `Every key site surveyed — the Reach is mapped, Captain.`
        : state.endReason === 'fuel'
          ? 'Out of fuel, adrift in the dark.'
          : state.endReason === 'hull'
            ? 'The hull gave out under the strain.'
            : 'The mission window closed with sites still unmapped.';
    drawOverlay(
      ctx,
      title,
      [
        reason,
        '',
        `Survey: ${state.survey} / 100   ·   Credits earned: ${state.credits} cr`,
        `Cargo — Iron ${state.cargo.iron} · Bio ${state.cargo.bio} · Crystal ${state.cargo.crystal} · Salvage ${state.cargo.salvage} · Data ${state.cargo.data}`,
        `Mission time: ${clockText(state.time)}   ·   Best survey: ${Math.max(best, state.survey)} / 100`,
        '',
        'Press SPACE or click to fly again',
      ],
      state.won ? '#7fe0a8' : '#ff6b6b',
    );
  }

  return {
    /** Paint the current screen. `best` is the stored best survey score. */
    draw(state, screen, camera, best) {
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);
      if (screen === SCREEN_TITLE) drawTitle(state, best);
      else if (screen === SCREEN_OVER) drawOver(state, best);
      else if (screen === SCREEN_PAUSED) {
        drawPlay(state, camera);
        drawOverlay(ctx, 'PAUSED', [
          'The survey waits. The clock does not — well, right now it does.',
          '',
          'Press P or SPACE to resume · M to mute',
        ]);
      } else {
        drawPlay(state, camera);
      }
    },
  };
}
