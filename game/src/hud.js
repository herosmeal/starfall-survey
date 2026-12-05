// The heads-up display: top resource bar, discovery log, minimap and the
// contextual site panel. Everything here reads the world state and paints
// flat panels on the same canvas the world draws on — no DOM, no images.

import { FLARE_AT, FUEL_MAX, HULL_MAX, MISSION_TIME, SURVEY_TARGET, VIEW_H, VIEW_W } from './config.js';
import { clockText } from './world.js';
import { kindLabel, resourceLine, sitePosition } from './planets.js';
import { shipSpeed } from './ship.js';

const PANEL = 'rgba(8, 14, 26, 0.78)';
const PANEL_EDGE = 'rgba(127, 212, 255, 0.35)';
const TEXT = '#dceaf5';
const DIM = '#8fa8bd';
const ACCENT = '#7fd4ff';
const GOOD = '#7fe0a8';
const WARN = '#ffb347';
const BAD = '#ff6b6b';

function bar(ctx, x, y, w, h, fraction, color, label, valueText) {
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, fraction)), h);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = TEXT;
  ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y - 9);
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w, y - 9);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

/** The top bar: fuel, hull, credits, cargo, survey progress, clock, flare. */
export function drawTopBar(ctx, state) {
  const ship = state.ship;
  panel(ctx, 0, 0, VIEW_W, 64);
  const fuelColor = ship.fuel < 20 ? BAD : ship.fuel < 45 ? WARN : GOOD;
  const hullColor = ship.hull < 30 ? BAD : ship.hull < 60 ? WARN : GOOD;
  bar(ctx, 16, 30, 170, 12, ship.fuel / FUEL_MAX, fuelColor, 'FUEL', `${Math.round(ship.fuel)}`);
  bar(ctx, 206, 30, 170, 12, ship.hull / HULL_MAX, hullColor, 'HULL', `${Math.round(ship.hull)}`);

  ctx.fillStyle = TEXT;
  ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`⛁ ${state.credits} cr`, 396, 24);
  ctx.font = '12px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = DIM;
  const cargo = state.cargo;
  ctx.fillText(
    `Iron ${cargo.iron} · Bio ${cargo.bio} · Crystal ${cargo.crystal} · Salvage ${cargo.salvage} · Data ${cargo.data}`,
    396, 46,
  );

  // Survey progress.
  const sx = 700;
  ctx.fillStyle = DIM;
  ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('SURVEY', sx, 21);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(sx, 30, 170, 12);
  ctx.fillStyle = ACCENT;
  ctx.fillRect(sx, 30, 170 * Math.min(1, state.survey / SURVEY_TARGET), 12);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.strokeRect(sx + 0.5, 30.5, 170, 12);
  ctx.fillStyle = TEXT;
  ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${state.survey} / ${SURVEY_TARGET}`, sx, 52);

  // Mission clock and flare countdown, right aligned.
  const remaining = MISSION_TIME - state.time;
  ctx.textAlign = 'right';
  ctx.fillStyle = remaining < 60 ? BAD : TEXT;
  ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`◷ ${clockText(remaining)}`, VIEW_W - 16, 24);
  const flareIn = FLARE_AT - state.time;
  ctx.font = '12px "Segoe UI", system-ui, sans-serif';
  if (!state.flareHit) {
    ctx.fillStyle = flareIn <= 30 ? BAD : WARN;
    ctx.fillText(flareIn <= 30 ? `⚠ SOLAR FLARE IN ${clockText(flareIn)}` : `Solar flare in ${clockText(flareIn)}`, VIEW_W - 16, 46);
  } else {
    ctx.fillStyle = DIM;
    ctx.fillText('Flare passed', VIEW_W - 16, 46);
  }
  ctx.textAlign = 'left';
}

/** The discovery log: the newest finds first, newest highlighted. */
export function drawLog(ctx, state) {
  const w = 330;
  const x = VIEW_W - w - 12;
  const y = 76;
  const rowH = 34;
  const h = 28 + rowH * Math.max(1, state.log.length);
  panel(ctx, x, y, w, h);
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('✦ DISCOVERY LOG', x + 12, y + 15);
  ctx.font = '12px "Segoe UI", system-ui, sans-serif';
  state.log.forEach((entry, i) => {
    const rowY = y + 28 + i * rowH;
    ctx.fillStyle = i === 0 ? TEXT : DIM;
    ctx.fillText(entry.t, x + 12, rowY + 7);
    wrapText(ctx, entry.text, x + 52, rowY + 7, w - 64);
  });
}

/** Wrap a log line into at most two lines of 13 px, inside the log panel. */
function wrapText(ctx, text, x, y, maxWidth) {
  const words = text.split(' ');
  const lines = [''];
  for (const word of words) {
    const test = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && lines[lines.length - 1]) {
      if (lines.length >= 2) break;
      lines.push(word);
    } else {
      lines[lines.length - 1] = test;
    }
  }
  lines.forEach((line, i) => {
    ctx.fillText(line, x, y + i * 13);
  });
}

/** The whole-system minimap, bottom left, with the ship and site dots. */
export function drawMinimap(ctx, state) {
  const size = 190;
  const x = 12;
  const y = VIEW_H - size - 12;
  panel(ctx, x, y, size, size);
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('STAR MAP — KESTREL REACH', x + 10, y + 13);
  const cx = x + size / 2;
  const cy = y + size / 2 + 6;
  const scale = (size / 2 - 16) / 3400;
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  for (const site of state.sites) {
    const pos = sitePosition(site, state.time);
    const px = cx + pos.x * scale;
    const py = cy + pos.y * scale;
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.arc(cx, cy, site.orbit * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = site.surveyed ? GOOD : site.color;
    ctx.beginPath();
    ctx.arc(px, py, site.surveyed ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
    if (site.scanned && !site.surveyed) {
      ctx.strokeStyle = ACCENT;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // The ship.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx + state.ship.x * scale, cy + state.ship.y * scale, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx + state.ship.x * scale, cy + state.ship.y * scale, 7, 0, Math.PI * 2);
  ctx.stroke();
  // Waypoint.
  if (state.waypoint) {
    ctx.strokeStyle = WARN;
    ctx.beginPath();
    ctx.arc(cx + state.waypoint.x * scale, cy + state.waypoint.y * scale, 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = DIM;
  ctx.font = '11px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('● surveyed   ○ scanned', x + 10, y + size - 10);
}

/** The nearest-site panel: what is here, what it holds, what to press. */
export function drawSitePanel(ctx, state, nearest) {
  if (!nearest.site) return;
  const site = nearest.site;
  const w = 300;
  const x = 12;
  const y = 76;
  panel(ctx, x, y, w, 118);
  ctx.fillStyle = site.accent;
  ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${site.name}  ·  ${kindLabel(site.kind)}`, x + 12, y + 18);
  ctx.fillStyle = DIM;
  ctx.font = '12px "Segoe UI", system-ui, sans-serif';
  const dist = Math.round(nearest.distance);
  ctx.fillText(`${dist} u away`, x + 12, y + 38);
  ctx.fillStyle = TEXT;
  ctx.fillText(resourceLine(site), x + 12, y + 58);
  ctx.fillStyle = site.surveyed ? GOOD : ACCENT;
  ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
  let action = '';
  if (site.surveyed) action = '✓ Surveyed';
  else if (site.kind === 'station') action = 'Dock close to refuel · flare shield';
  else if (!site.scanned) action = 'Press E to scan  ·  hold position in range';
  else action = 'Press F to survey  ·  get within 170 u';
  ctx.fillText(action, x + 12, y + 80);
  if (state.scanning === site) {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x + 12, y + 94, w - 24, 8);
    ctx.fillStyle = ACCENT;
    ctx.fillRect(x + 12, y + 94, (w - 24) * Math.min(1, site.scanProgress), 8);
  }
  ctx.fillStyle = DIM;
  ctx.font = '11px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('W thrust · A/D turn · S brake · E scan · F survey · J jump · P pause', x + 12, y + 110);
}

/** The bottom hint line: speed, jump status and the current objective. */
export function drawStatusLine(ctx, state) {
  const speed = Math.round(shipSpeed(state.ship));
  ctx.fillStyle = DIM;
  ctx.font = '12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const jump = state.jumpUnlocked ? 'Jump drive ready (J)' : 'Jump drive locked — survey the Precursor Relay';
  ctx.fillText(`Speed ${speed} u/s  ·  ${jump}`, VIEW_W / 2, VIEW_H - 16);
  ctx.textAlign = 'left';
}

/** Big centred overlay used by the title, pause and end screens. */
export function drawOverlay(ctx, title, lines, accent = ACCENT) {
  ctx.fillStyle = 'rgba(4, 8, 16, 0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = accent;
  ctx.font = 'bold 54px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, VIEW_W / 2, VIEW_H / 2 - 120);
  ctx.fillStyle = TEXT;
  ctx.font = '16px "Segoe UI", system-ui, sans-serif';
  lines.forEach((line, i) => {
    ctx.fillText(line, VIEW_W / 2, VIEW_H / 2 - 62 + i * 26);
  });
  ctx.textAlign = 'left';
}
