// Keyboard and mouse, read fresh every frame. Thrust keys are held; the
// action keys (scan, brake, pause, mute) fire once per press. A mouse click
// sets a navigation target on the chart: the ship does not steer itself, the
// line is a pilot's aid, and the target marker is drawn by the renderer.

export const ACTION_SCAN = 'scan';
export const ACTION_BRAKE = 'brake';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';
export const ACTION_CONFIRM = 'confirm';

/** Key codes that count as thrust in each direction. */
const THRUST_KEYS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
};

/**
 * @param {HTMLCanvasElement} canvas the game canvas, for mouse coordinates.
 */
export function createInput(canvas) {
  const held = new Set();
  /** Actions pressed since the last frame read, each at most once. */
  const pressed = new Set();
  /** The last chart point the pilot clicked, in world units, or null. */
  let navTarget = null;

  const onKeyDown = (event) => {
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'KeyE' || event.code === 'Enter') pressed.add(ACTION_SCAN);
    if (event.code === 'Space') { pressed.add(ACTION_BRAKE); event.preventDefault(); }
    if (event.code === 'KeyP' || event.code === 'Escape') pressed.add(ACTION_PAUSE);
    if (event.code === 'KeyM') pressed.add(ACTION_MUTE);
    if (event.code === 'Enter' || event.code === 'Space') pressed.add(ACTION_CONFIRM);
    if (THRUST_KEYS.up.includes(event.code) || THRUST_KEYS.down.includes(event.code)) {
      event.preventDefault();
    }
  };
  const onKeyUp = (event) => held.delete(event.code);
  const onBlur = () => held.clear();

  // A click is a chart position, not a screen pixel: main.js converts it
  // with the camera before storing it here.
  const onClick = (event) => {
    const rect = canvas.getBoundingClientRect();
    navTarget = { x: event.clientX - rect.left, y: event.clientY - rect.top, screen: true };
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('click', onClick);

  return {
    /** The four thrust directions currently held, as booleans. */
    thrust() {
      return {
        up: THRUST_KEYS.up.some((k) => held.has(k)),
        down: THRUST_KEYS.down.some((k) => held.has(k)),
        left: THRUST_KEYS.left.some((k) => held.has(k)),
        right: THRUST_KEYS.right.some((k) => held.has(k)),
      };
    },
    /** True once for each press of `action` since the last call. */
    consume(action) {
      if (pressed.has(action)) {
        pressed.delete(action);
        return true;
      }
      return false;
    },
    /** The navigation target in screen pixels (converted by main.js), or null. */
    takeNavTarget() {
      const t = navTarget;
      navTarget = null;
      return t;
    },
    /** Forget every held key, used when the game changes screen. */
    reset() {
      held.clear();
      pressed.clear();
    },
  };
}
