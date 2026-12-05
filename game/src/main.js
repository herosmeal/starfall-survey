// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and mission over.
//
// ?seed=N fixes the star system. ?shot=title|flight|scan|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. window.__starfall exposes the live
// state for scripted playtesting.

import { BEST_KEY, DEFAULT_SEED, STEP } from './config.js';
import { createWorld, EVENT_COLLECT, EVENT_FLARE, EVENT_HIT, EVENT_JUMP, EVENT_JUMP_UNLOCK, EVENT_OVER, EVENT_SCAN_DONE, EVENT_SCAN_TICK } from './world.js';
import {
  ACTION_COLLECT, ACTION_CONFIRM, ACTION_JUMP, ACTION_MUTE, ACTION_PAUSE, ACTION_SCAN, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  createCamera, createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, screenToWorld, updateCamera,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : DEFAULT_SEED;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const camera = createCamera();
const audio = createAudio();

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
    // Storage can be off: the best score then lasts this visit only.
  }
}

/** Play the sounds for a world's event bitmask. */
function playEvents(events) {
  if (events & EVENT_SCAN_TICK) audio.scanTick();
  if (events & EVENT_SCAN_DONE) audio.scanDone();
  if (events & EVENT_COLLECT) audio.collect();
  if (events & EVENT_HIT) audio.thud();
  if (events & EVENT_FLARE) audio.flareAlarm();
  if (events & EVENT_JUMP_UNLOCK) audio.jumpUnlock();
  if (events & EVENT_JUMP) audio.jump();
}

function runShot(name) {
  const scene = stageShot(name, world);
  if (scene.cam) {
    camera.x = scene.cam.x;
    camera.y = scene.cam.y;
    camera.zoom = scene.cam.zoom;
  }
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, camera, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      window.__shotInfo = scene;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    world.state.running = true;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Survey launched. Scan the sites before the window closes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.survey > best) {
      best = world.state.survey;
      saveBest(best);
    }
    announce(
      world.state.won
        ? `Mission complete. Survey ${world.state.survey}, ${world.state.credits} credits.`
        : `Mission failed. Survey ${world.state.survey}. Best ${best}.`,
    );
  }

  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.stopThrust();
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Survey resumed.');
    }
    if (screen === SCREEN_TITLE && input.takeClick()) startGame();
  }

  function step(actions) {
    if (screen !== SCREEN_PLAY) return;
    const click = input.takeClick();
    const worldClick = click ? screenToWorld(camera, click.x, click.y) : null;
    const events = world.step(STEP, input.held, actions, worldClick);
    if (world.state.ship.thrusting) audio.startThrust();
    else audio.stopThrust();
    playEvents(events);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_SCAN_DONE) announce('Scan complete. Survey the site with F.');
    else if (events & EVENT_COLLECT) announce(`Surveyed. ${world.state.survey} of 100.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE) {
      // The title's system map drifts slowly behind the overlay.
      world.state.time += STEP;
    }
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    updateCamera(camera, world.state.ship, STEP);
    renderer.draw(world.state, screen, camera, best);
  }

  // Leaving the tab pauses a running game rather than letting the clock run.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.stopThrust();
      announce('Paused.');
    }
  });

  // The live state, for scripted playtesting through the console or CDP.
  window.__starfall = {
    get state() {
      return world.state;
    },
    get screen() {
      return screen;
    },
    startGame,
  };

  announce('Starfall Survey. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
