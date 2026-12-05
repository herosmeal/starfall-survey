// Keyboard and mouse input: held keys are read every frame, and one-shot
// actions (confirm, pause, scan, collect, jump) are queued so a single press
// is never lost between frames. Mouse clicks are reported in canvas pixels
// so the game can turn them into world coordinates.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_COLLECT = 8;
export const ACTION_JUMP = 16;
export const ACTION_MUTE = 32;

/** Keys that thrust, turn and brake while flying. */
const KEYMAP = {
  ArrowUp: 'thrust',
  KeyW: 'thrust',
  ArrowDown: 'brake',
  KeyS: 'brake',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

export function createInput(canvas) {
  const held = { thrust: false, brake: false, left: false, right: false };
  let queued = 0;
  /** The most recent click in canvas pixels, or null once consumed. */
  let click = null;
  /** The most recent mouse position in canvas pixels. */
  let mouse = { x: 0, y: 0 };

  function onKeyDown(event) {
    const heldKey = KEYMAP[event.code];
    if (heldKey) {
      held[heldKey] = true;
      event.preventDefault();
      return;
    }
    if (event.code === 'Space' || event.code === 'Enter') {
      queued |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      queued |= ACTION_PAUSE;
    } else if (event.code === 'KeyE') {
      queued |= ACTION_SCAN;
    } else if (event.code === 'KeyF') {
      queued |= ACTION_COLLECT;
    } else if (event.code === 'KeyJ') {
      queued |= ACTION_JUMP;
    } else if (event.code === 'KeyM') {
      queued |= ACTION_MUTE;
    }
  }

  function onKeyUp(event) {
    const heldKey = KEYMAP[event.code];
    if (heldKey) held[heldKey] = false;
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function onMouseDown(event) {
    click = canvasPoint(event);
    mouse = click;
  }

  function onMouseMove(event) {
    mouse = canvasPoint(event);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('mousemove', onMouseMove);

  return {
    /** Current held-key state, read every frame. */
    get held() {
      return held;
    },
    /** Current mouse position in canvas pixels. */
    get mouse() {
      return mouse;
    },
    /** Take and clear the queued one-shot actions. */
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
    /** Take and clear the most recent click, or null. */
    takeClick() {
      const point = click;
      click = null;
      return point;
    },
  };
}
