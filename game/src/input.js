// Keyboard and pointer input. Held keys give a steering direction; lane changes are edge
// events (one per press, so holding a key does not zip across all three lanes), and one-shot
// presses (start, restart, pause, dash) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice. A pointer tap on a
// lane column steers the sled straight to that lane.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_DASH = 4;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Enter']);
const DASH = new Set(['Space']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target, laneAt) {
  let left = false;
  let right = false;
  let actions = 0;
  let laneMoves = 0;
  let pointerLane = -1;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) {
      if (!event.repeat) laneMoves -= 1;
      left = true;
    } else if (RIGHT.has(event.code)) {
      if (!event.repeat) laneMoves += 1;
      right = true;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (DASH.has(event.code)) {
      if (!event.repeat) actions |= ACTION_DASH;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (target.width / rect.width);
    const lane = laneAt(x);
    if (lane >= 0) pointerLane = lane;
    actions |= ACTION_CONFIRM;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    direction() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** Lane changes queued since the last call, clamped to one step either way. */
    takeLane() {
      const taken = Math.max(-1, Math.min(1, laneMoves));
      laneMoves = 0;
      return taken;
    },
    /** The lane a pointer tap picked since the last call, or -1. */
    takePointerLane() {
      const taken = pointerLane;
      pointerLane = -1;
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
