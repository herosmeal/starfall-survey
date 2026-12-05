// The world: mission state, the clock, the solar flare, scanning, surveying
// and the discovery log. One fixed step advances everything; the renderer
// only reads this state, and the ship module owns the physics.

import {
  COLLECT_RANGE, FLARE_AT, FLARE_DAMAGE, FLARE_WARN, MISSION_TIME,
  SCAN_RANGE, SCAN_TIME, SURVEY_TARGET, WORLD_RADIUS,
} from './config.js';
import { createRandom } from './rng.js';
import { createShip, inShield, jumpShip, stepShip } from './ship.js';
import { ACTION_COLLECT, ACTION_JUMP, ACTION_SCAN } from './input.js';
import {
  distance, generateSites, kindLabel, nearestSite, resourceLine,
  siteAtPoint, sitePosition,
} from './planets.js';

export const EVENT_SCAN_DONE = 1;
export const EVENT_COLLECT = 2;
export const EVENT_OVER = 4;
export const EVENT_FLARE = 8;
export const EVENT_JUMP_UNLOCK = 16;
export const EVENT_HIT = 32;
export const EVENT_JUMP = 64;
export const EVENT_SCAN_TICK = 128;

/** Credits a unit of each resource is worth when surveyed. */
const CREDIT_VALUE = { iron: 2, bio: 4, crystal: 6, salvage: 5, data: 8, fuel: 1 };

/** Format mission time as MM:SS. */
export function clockText(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createWorld(seed) {
  const rng = createRandom(seed);
  const sites = generateSites(rng);
  const stars = [];
  for (let i = 0; i < 260; i++) {
    const angle = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * WORLD_RADIUS;
    stars.push({
      x: Math.cos(angle) * r, y: Math.sin(angle) * r,
      size: rng.range(0.6, 2.2), twinkle: rng.range(0, Math.PI * 2),
      bright: rng.range(0.35, 1),
    });
  }
  const nebulae = [];
  const nebulaColors = ['#1c2f5e', '#3a1c4e', '#123f3a', '#4e2c1c', '#241c4e'];
  for (let i = 0; i < 5; i++) {
    const angle = rng.range(0, Math.PI * 2);
    const r = rng.range(700, 2800);
    nebulae.push({
      x: Math.cos(angle) * r, y: Math.sin(angle) * r,
      radius: rng.range(500, 1100), color: nebulaColors[i % nebulaColors.length],
    });
  }

  const state = {
    seed,
    time: 0,
    running: false,
    over: false,
    won: false,
    endReason: '',
    ship: createShip(),
    sites,
    stars,
    nebulae,
    cargo: { iron: 0, bio: 0, crystal: 0, salvage: 0, data: 0, fuel: 0 },
    credits: 0,
    survey: 0,
    log: [],
    scanning: null,
    waypoint: null,
    flareWarned: false,
    flareHit: false,
    jumpUnlocked: false,
    stranded: 0,
    dockedNote: false,
    scoopNote: false,
  };

  function addLog(text) {
    state.log.unshift({ t: clockText(state.time), text });
    if (state.log.length > 9) state.log.length = 9;
  }

  function reset() {
    const fresh = createWorld(seed);
    Object.assign(state, fresh);
    state.log.length = 0;
    addLog('Survey launched from Haven Station. Find the system’s riches.');
    addLog('Scan sites up close (E), survey them (F), mind the fuel.');
  }

  function startScan(site) {
    if (site.scanned || site.surveyed) return false;
    if (site.kind === 'station') return false;
    state.scanning = site;
    return true;
  }

  function completeScan(site) {
    site.scanned = true;
    state.scanning = null;
    addLog(`Scan: ${site.name} — ${resourceLine(site)}`);
    return EVENT_SCAN_DONE;
  }

  function surveySite(site) {
    if (site.surveyed) return 0;
    if (!site.scanned) {
      addLog(`${site.name} is unscanned — hold E nearby to scan it first.`);
      return 0;
    }
    site.surveyed = true;
    state.survey += site.value;
    let events = EVENT_COLLECT;
    if (site.resource) {
      state.cargo[site.resource.kind] += site.resource.amount;
      state.credits += site.resource.amount * CREDIT_VALUE[site.resource.kind];
      addLog(
        `Surveyed ${site.name}: +${site.resource.amount} ${site.resource.kind}, ` +
        `+${site.value} survey, ${state.credits} cr total.`,
      );
    } else {
      addLog(`Surveyed ${site.name}: +${site.value} survey.`);
    }
    if (site.id === 'relay' && !state.jumpUnlocked) {
      state.jumpUnlocked = true;
      addLog('PRECURSOR RELAY answered — jump drive online! Press J to hop.');
      events |= EVENT_JUMP_UNLOCK;
    }
    if (state.survey >= SURVEY_TARGET) {
      state.won = true;
      state.over = true;
      state.endReason = 'complete';
      addLog(`Survey target ${SURVEY_TARGET} reached — mission complete!`);
      events |= EVENT_OVER;
    }
    return events;
  }

  /**
   * Advance the mission one fixed step. `held` is the held-key state,
   * `actions` the one-shot action bitmask, `click` a world-space click or
   * null. Returns an event bitmask for sounds and announcements.
   */
  function step(dt, held, actions, click) {
    let events = 0;
    if (!state.running || state.over) return events;
    state.time += dt;

    // The solar flare: a warning, then the hit — the station shield saves you.
    if (!state.flareWarned && state.time >= FLARE_AT - FLARE_WARN) {
      state.flareWarned = true;
      addLog('WARNING: solar flare in 30 s — shelter at Haven Station!');
      events |= EVENT_FLARE;
    }
    if (!state.flareHit && state.time >= FLARE_AT) {
      state.flareHit = true;
      if (inShield(state.ship, state.sites, state.time)) {
        addLog('Solar flare washed over the station shield. Hull safe.');
      } else {
        state.ship.hull = Math.max(0, state.ship.hull - FLARE_DAMAGE);
        addLog(`Solar flare hit the hull: -${FLARE_DAMAGE} hull.`);
        events |= EVENT_FLARE;
      }
    }

    const shipEvents = stepShip(state.ship, held, dt, state.sites, state.time);
    if (shipEvents.collided) {
      addLog('Hull scrape on a solid body: -8 hull. Fly gentler.');
      events |= EVENT_HIT;
    }
    if (shipEvents.refueled && !state.dockedNote) {
      state.dockedNote = true;
      addLog('Docked at Haven Station — tanks refilling.');
    }
    if (!shipEvents.refueled) state.dockedNote = false;
    if (shipEvents.scooped && state.ship.fuel >= 99.5 && !state.scoopNote) {
      state.scoopNote = true;
      addLog('Tanks full from Brumal’s clouds.');
    }
    if (!shipEvents.scooped) state.scoopNote = false;

    // Mouse: click a site to scan or survey it, empty space to set a waypoint.
    if (click) {
      const site = siteAtPoint(state.sites, click.x, click.y, state.time);
      if (site) {
        const pos = sitePosition(site, state.time);
        const d = distance(state.ship.x, state.ship.y, pos.x, pos.y);
        if (!site.surveyed && d < COLLECT_RANGE && site.scanned) surveySite(site);
        else if (d < SCAN_RANGE) startScan(site);
        else {
          state.waypoint = { x: pos.x, y: pos.y };
          addLog(`Waypoint set: ${site.name} (${Math.round(d)} u out).`);
        }
      } else {
        state.waypoint = { x: click.x, y: click.y };
      }
    }

    // Keyboard scan / survey: E scans the nearest site in range, F surveys it.
    const near = nearestSite(state.sites, state.ship.x, state.ship.y, state.time);
    if (actions & ACTION_SCAN) { // E scans the nearest site in range
      if (near.site && near.distance < SCAN_RANGE) startScan(near.site);
    }
    if (actions & ACTION_COLLECT) { // F surveys it
      if (near.site && near.distance < COLLECT_RANGE) events |= surveySite(near.site);
    }
    if (actions & ACTION_JUMP) { // J fires the jump drive
      if (state.jumpUnlocked) {
        const target = state.waypoint ?? { x: 0, y: 0 };
        if (jumpShip(state.ship, target.x, target.y)) {
          addLog('Jump drive fired — 15 fuel.');
          events |= EVENT_JUMP;
        } else {
          addLog('Jump needs 15 fuel and a waypoint further out.');
        }
      } else {
        addLog('No jump drive yet — survey the Precursor Relay first.');
      }
    }

    // A scan in progress advances only while the ship stays in range.
    if (state.scanning) {
      const pos = sitePosition(state.scanning, state.time);
      const d = distance(state.ship.x, state.ship.y, pos.x, pos.y);
      if (d < SCAN_RANGE) {
        state.scanning.scanProgress += dt / SCAN_TIME;
        if (Math.floor(state.scanning.scanProgress * 4) !== Math.floor((state.scanning.scanProgress - dt / SCAN_TIME) * 4)) {
          events |= EVENT_SCAN_TICK;
        }
        if (state.scanning.scanProgress >= 1) events |= completeScan(state.scanning);
      } else {
        state.scanning.scanProgress = Math.max(0, state.scanning.scanProgress - dt / SCAN_TIME);
        if (state.scanning.scanProgress === 0) state.scanning = null;
      }
    }

    // Stranded: no fuel, barely moving, and no refuel in reach.
    const speed = Math.hypot(state.ship.vx, state.ship.vy);
    const nearFuel = state.sites.some((site) => {
      if (site.kind !== 'station' && site.kind !== 'giant') return false;
      const pos = sitePosition(site, state.time);
      return distance(state.ship.x, state.ship.y, pos.x, pos.y) < site.radius + 90;
    });
    if (state.ship.fuel <= 0 && speed < 8 && !nearFuel) {
      state.stranded += dt;
      if (state.stranded > 2) {
        state.over = true;
        state.endReason = 'fuel';
        addLog('Out of fuel, adrift in the dark. Mission failed.');
        events |= EVENT_OVER;
      }
    } else {
      state.stranded = 0;
    }

    // Mission clock.
    if (state.time >= MISSION_TIME && !state.over) {
      state.over = true;
      state.endReason = 'time';
      addLog(`Mission window closed at ${state.survey}/${SURVEY_TARGET} survey.`);
      events |= EVENT_OVER;
    }
    if (state.ship.hull <= 0 && !state.over) {
      state.over = true;
      state.endReason = 'hull';
      addLog('Hull breached. The survey ends here.');
      events |= EVENT_OVER;
    }
    return events;
  }

  return { state, reset, step, addLog, surveySite, startScan };
}

export { kindLabel };
