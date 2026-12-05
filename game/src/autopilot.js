// The autopilot: flies the ship by the same rules the player uses — turn
// toward the target, thrust when lined up, brake early enough to arrive
// slow, scan then survey, and detour to refuel before the tanks run dry.
// The screenshot stager and the scripted playthrough both drive it, so a
// shot frame is a frame of real play, never a posed mock-up.

import { ACTION_COLLECT, ACTION_JUMP, ACTION_SCAN } from './input.js';
import { BRAKE_ACCEL, COLLECT_RANGE, SCAN_RANGE } from './config.js';
import { nearestSite, sitePosition } from './planets.js';

/** Fly home to refuel below this fuel level. */
const REFUEL_BELOW = 55;
/** Leave the station only once the tanks are this full. */
const REFUEL_UNTIL = 90;

/** Normalise an angle to [-PI, PI]. */
function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

/**
 * Choose what the autopilot is flying at: the nearest unsurveyed site, the
 * station when fuel is low, or the gas giant when it is the nearer fuel.
 * Returns the site and its current position.
 */
export function pickTarget(state) {
  const ship = state.ship;
  const station = state.sites.find((site) => site.kind === 'station');
  const giant = state.sites.find((site) => site.kind === 'giant');
  const stationPos = sitePosition(station, state.time);
  const giantPos = sitePosition(giant, state.time);
  const dStation = Math.hypot(stationPos.x - ship.x, stationPos.y - ship.y);
  const dGiant = Math.hypot(giantPos.x - ship.x, giantPos.y - ship.y);
  // Stay docked until the tanks are nearly full once refuelling has begun.
  if (ship.fuel < REFUEL_UNTIL && dStation < 300) {
    return { site: station, pos: stationPos, refuel: true, scoop: false };
  }
  if (ship.fuel < REFUEL_BELOW) {
    // Skim the giant when it is far closer than home; otherwise dock.
    if (dGiant < dStation - 500) {
      return { site: giant, pos: giantPos, refuel: true, scoop: true };
    }
    return { site: station, pos: stationPos, refuel: true, scoop: false };
  }
  let best = null;
  let bestScore = Infinity;
  for (const site of state.sites) {
    if (site.surveyed || site.kind === 'station') continue;
    const pos = sitePosition(site, state.time);
    const d = Math.hypot(pos.x - ship.x, pos.y - ship.y);
    // Nearest first, with a small bonus for richer sites.
    const score = d - site.value * 4;
    if (score < bestScore) {
      bestScore = score;
      best = site;
    }
  }
  if (!best) {
    // Everything surveyed: top up fuel at the giant, then wait.
    return { site: giant, pos: giantPos, refuel: false, scoop: false };
  }
  return { site: best, pos: sitePosition(best, state.time), refuel: false, scoop: false };
}

/**
 * One step of autopilot input for the world. Returns { held, actions } in
 * the same shape the player input produces.
 */
export function autopilotInput(state) {
  const ship = state.ship;
  const held = { thrust: false, brake: false, left: false, right: false };
  let actions = 0;

  // While a scan runs, hold still and let it finish.
  if (state.scanning) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 40) held.brake = true;
    return { held, actions };
  }

  const target = pickTarget(state);
  const dx = target.pos.x - ship.x;
  const dy = target.pos.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);

  // At the station with low fuel: hover until the tanks are nearly full.
  // At the giant: skim its clouds until the tanks are nearly full.
  if (target.refuel && dist < 130) {
    if (speed > 30) held.brake = true;
    return { held, actions };
  }

  // The jump drive crosses the system in one hop: use it for far targets,
  // but keep enough fuel after the hop to stay out of the refuel loop.
  if (state.jumpUnlocked && !target.refuel && dist > 1200 && ship.fuel > 60) {
    state.waypoint = { x: target.pos.x, y: target.pos.y };
    actions |= ACTION_JUMP;
    return { held, actions };
  }

  // Close to a surveyable site: scan it, then survey it.
  const near = nearestSite(state.sites, ship.x, ship.y, state.time);
  if (near.site && near.site === target.site && !target.refuel) {
    if (near.distance < COLLECT_RANGE && near.site.scanned && !near.site.surveyed) {
      if (speed < 120) actions |= ACTION_COLLECT;
      else held.brake = true;
      return { held, actions };
    }
    if (near.distance < SCAN_RANGE && !near.site.scanned) {
      if (speed < 120) actions |= ACTION_SCAN;
      else held.brake = true;
      return { held, actions };
    }
  }

  // Fly at the target: turn toward it, thrust when lined up, and brake
  // early — the distance it takes to stop grows with the square of speed,
  // so a fast ship must start braking far out to arrive slow.
  const wantAngle = Math.atan2(dy, dx);
  const diff = wrapAngle(wantAngle - ship.angle);
  if (diff > 0.12) held.right = true;
  else if (diff < -0.12) held.left = true;
  const stopping = (speed * speed) / (2 * BRAKE_ACCEL) + 120;
  if (dist < stopping) {
    if (speed > 40) held.brake = true;
  } else if (Math.abs(diff) < 0.5) {
    held.thrust = true;
  }
  return { held, actions };
}
