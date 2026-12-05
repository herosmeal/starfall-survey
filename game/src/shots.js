// The screenshot scenes behind ?shot=title|flight|scan|end. Each one plays
// the real rules forward from a fresh mission for a fixed number of steps,
// steered by the same autopilot that flies the scripted playthrough, so the
// frame is what real play looks like and the same seed always gives the
// same frame.

import { STEP } from './config.js';
import { autopilotInput } from './autopilot.js';
import { nearestSite, sitePosition } from './planets.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Longest a flight or scan shot may fly before giving up, in seconds. */
const SCENE_LIMIT_SECONDS = 150;
/** Longest an end shot may play, in seconds (a full mission is 480 s). */
const END_LIMIT_SECONDS = 600;

/**
 * Set `world` to the named scene (title, flight, scan or end; any other name
 * is title) and return the screen to draw over it, plus the numbers the shot
 * is checked against and a camera hint that frames the ship with its target.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'flight' && name !== 'scan' && name !== 'end') {
    return { screen: SCREEN_TITLE, surveyed: 0, fuel: Math.round(state.ship.fuel) };
  }
  state.running = true;
  const limit = name === 'end' ? END_LIMIT_SECONDS : SCENE_LIMIT_SECONDS;
  let scanned = false;
  for (let index = 0; index < limit / STEP; index += 1) {
    const input = autopilotInput(state);
    world.step(STEP, input.held, input.actions, null);
    if (state.over) break;
    if (name === 'scan') {
      // Stop mid-scan so the scan ring and progress bar are in the frame.
      if (state.scanning && state.scanning.scanProgress > 0.45) break;
      if (state.sites.some((site) => site.scanned)) {
        scanned = true;
        break;
      }
    }
    if (name === 'flight') {
      // Stop once the ship is closing on a site with finds to show — or
      // just after its first survey, with the log already telling the story.
      const near = nearestSite(state.sites, state.ship.x, state.ship.y, state.time);
      const surveyed = state.sites.some((site) => site.surveyed);
      if (state.time > 5 && ((near.site && near.distance < 420) || surveyed)) break;
    }
  }
  // Frame the ship together with the site it is working on.
  const near = nearestSite(state.sites, state.ship.x, state.ship.y, state.time);
  let cam = null;
  if (near.site && !state.over) {
    const pos = sitePosition(near.site, state.time);
    cam = {
      x: (state.ship.x + pos.x) / 2,
      y: (state.ship.y + pos.y) / 2,
      zoom: 0.45,
    };
  }
  return {
    screen: state.over ? SCREEN_OVER : SCREEN_PLAY,
    surveyed: state.sites.filter((site) => site.surveyed).length,
    scanned,
    fuel: Math.round(state.ship.fuel),
    survey: state.survey,
    finished: state.over,
    won: state.won,
    cam,
  };
}
