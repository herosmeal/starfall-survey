// The survey ship: thrust, rotation, drift and the fuel it burns. Physics
// is pure fixed-step math on the ship object — no rendering, no sound here,
// so the autopilot and the player drive the exact same ship.

import {
  BRAKE_ACCEL, COLLECT_RANGE, DRAG, FUEL_MAX, HULL_MAX, JUMP_FUEL, MAX_SPEED,
  REFUEL_RATE, SCAN_RANGE, SCOOP_RATE, SHIELD_RADIUS, THRUST_ACCEL,
  THRUST_FUEL, TURN_RATE,
} from './config.js';
import { distance, sitePosition } from './planets.js';

/** A fresh ship, parked beside Haven Station at mission start. */
export function createShip() {
  return {
    x: 560, y: 0,
    vx: 0, vy: 0,
    angle: -Math.PI / 2,
    thrusting: false,
    fuel: FUEL_MAX,
    hull: HULL_MAX,
  };
}

/**
 * Step the ship one fixed step. `held` is the input's held-key state; `sites`
 * and `time` come from the world so refuel and scooping can be resolved.
 * Returns flags the world turns into sounds and log lines.
 */
export function stepShip(ship, held, dt, sites, time) {
  const events = { refueled: false, scooped: false, collided: false };
  if (held.left) ship.angle -= TURN_RATE * dt;
  if (held.right) ship.angle += TURN_RATE * dt;

  ship.thrusting = false;
  if (held.thrust && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * THRUST_ACCEL * dt;
    ship.vy += Math.sin(ship.angle) * THRUST_ACCEL * dt;
    ship.fuel = Math.max(0, ship.fuel - THRUST_FUEL * dt);
    ship.thrusting = true;
  }
  if (held.brake) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 1) {
      const cut = Math.min(speed, BRAKE_ACCEL * dt);
      ship.vx -= (ship.vx / speed) * cut;
      ship.vy -= (ship.vy / speed) * cut;
    }
  }

  // Drag is tiny: the ship keeps most of its drift, as a ship should.
  const damp = 1 - DRAG * dt;
  ship.vx *= damp;
  ship.vy *= damp;
  // Cap the speed so a long burn stays flyable instead of uncontrollable.
  const capped = Math.hypot(ship.vx, ship.vy);
  if (capped > MAX_SPEED) {
    ship.vx *= MAX_SPEED / capped;
    ship.vy *= MAX_SPEED / capped;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Keep the ship inside the surveyed system.
  const fromStar = Math.hypot(ship.x, ship.y);
  if (fromStar > 3400) {
    ship.x *= 3400 / fromStar;
    ship.y *= 3400 / fromStar;
    ship.vx *= -0.4;
    ship.vy *= -0.4;
  }

  // Docking services: the station refuels, the gas giant can be scooped.
  for (const site of sites) {
    const pos = sitePosition(site, time);
    const d = distance(ship.x, ship.y, pos.x, pos.y);
    if (site.kind === 'station' && d < site.radius + 90 && ship.fuel < FUEL_MAX) {
      ship.fuel = Math.min(FUEL_MAX, ship.fuel + REFUEL_RATE * dt);
      events.refueled = true;
    }
    if (site.kind === 'giant' && d < site.radius + 70 && ship.fuel < FUEL_MAX) {
      ship.fuel = Math.min(FUEL_MAX, ship.fuel + SCOOP_RATE * dt);
      events.scooped = true;
    }
  }

  // A hard impact on a solid body dents the hull; the station and the gas
  // giant's clouds are forgiving, the rest are not.
  for (const site of sites) {
    if (site.kind === 'station' || site.kind === 'giant') continue;
    const pos = sitePosition(site, time);
    const d = distance(ship.x, ship.y, pos.x, pos.y);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (d < site.radius + 10 && speed > 120) {
      ship.hull = Math.max(0, ship.hull - 8);
      // Bounce off instead of sticking to the surface.
      const nx = (ship.x - pos.x) / (d || 1);
      const ny = (ship.y - pos.y) / (d || 1);
      ship.vx = nx * 60;
      ship.vy = ny * 60;
      ship.x = pos.x + nx * (site.radius + 12);
      ship.y = pos.y + ny * (site.radius + 12);
      events.collided = true;
      break;
    }
  }
  return events;
}

/** Ship speed in world units per second, for the HUD. */
export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

/** True when the ship sits inside the station's flare shield. */
export function inShield(ship, sites, time) {
  for (const site of sites) {
    if (site.kind !== 'station') continue;
    const pos = sitePosition(site, time);
    if (distance(ship.x, ship.y, pos.x, pos.y) < SHIELD_RADIUS) return true;
  }
  return false;
}

/**
 * Jump-drive hop: spend fuel to blink toward a target point, keeping the
 * ship's heading. Returns true when the jump fired.
 */
export function jumpShip(ship, targetX, targetY) {
  if (ship.fuel < JUMP_FUEL) return false;
  const dx = targetX - ship.x;
  const dy = targetY - ship.y;
  const d = Math.hypot(dx, dy);
  if (d < 50) return false;
  const hop = Math.min(d - 120, 900);
  ship.x += (dx / d) * hop;
  ship.y += (dy / d) * hop;
  ship.vx *= 0.3;
  ship.vy *= 0.3;
  ship.fuel -= JUMP_FUEL;
  return true;
}

/** Exported ranges so the world and autopilot share the same numbers. */
export { COLLECT_RANGE, SCAN_RANGE };
