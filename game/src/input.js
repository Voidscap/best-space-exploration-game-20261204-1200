// Input for STARWARD: keyboard, mouse and touch behind one small interface.
//
// The game reads three things from here each frame: a thrust vector (from
// the held keys, or from holding a pointer down — the ship flies toward the
// pointer), whether the scan key is being held, and one-shot action flags
// (confirm / scan pressed) that the state machine consumes.

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = { up: false, down: false, left: false, right: false };
    this.scanHeld = false;
    this.pointerDown = false;
    this.pointerX = 0;
    this.pointerY = 0;
    // One-shot flags: set by events, cleared by whoever consumes them.
    this.pressed = { scan: false, confirm: false, any: false };
    this.onFirstGesture = null;
    this.bind();
  }

  bind() {
    window.addEventListener('keydown', (event) => {
      this.gesture();
      if (event.code === 'Space' || event.code === 'KeyE') {
        if (!this.scanHeld) this.pressed.scan = true;
        this.scanHeld = true;
        event.preventDefault();
      }
      if (event.code === 'Enter') this.pressed.confirm = true;
      const dir = KEYMAP[event.code];
      if (dir) {
        this.held[dir] = true;
        event.preventDefault();
      }
      this.pressed.any = true;
    });
    window.addEventListener('keyup', (event) => {
      if (event.code === 'Space' || event.code === 'KeyE') this.scanHeld = false;
      const dir = KEYMAP[event.code];
      if (dir) this.held[dir] = false;
    });
    window.addEventListener('blur', () => {
      this.held = { up: false, down: false, left: false, right: false };
      this.scanHeld = false;
      this.pointerDown = false;
    });

    const setPointer = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointerX = event.clientX - rect.left;
      this.pointerY = event.clientY - rect.top;
    };
    this.canvas.addEventListener('pointerdown', (event) => {
      this.gesture();
      this.pointerDown = true;
      this.pressed.any = true;
      this.pressed.confirm = true;
      setPointer(event);
      this.canvas.setPointerCapture?.(event.pointerId);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (this.pointerDown) setPointer(event);
    });
    const release = () => { this.pointerDown = false; };
    this.canvas.addEventListener('pointerup', release);
    this.canvas.addEventListener('pointercancel', release);
    // A dedicated on-screen scan button zone is handled by the game loop
    // through `touchScan` below; touch thrust comes through pointer events.
  }

  gesture() {
    if (this.onFirstGesture) {
      const fn = this.onFirstGesture;
      this.onFirstGesture = null;
      fn();
    }
  }

  // Keyboard thrust as a unit-ish vector (not normalised on diagonals by
  // design — the ship's speed cap in the physics step handles the rest).
  keyVector() {
    return {
      x: (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0),
      y: (this.held.down ? 1 : 0) - (this.held.up ? 1 : 0),
    };
  }

  // Consume a one-shot flag: true exactly once per press.
  take(name) {
    const value = this.pressed[name];
    this.pressed[name] = false;
    return value;
  }

  clearPressed() {
    this.pressed.scan = false;
    this.pressed.confirm = false;
    this.pressed.any = false;
  }
}
