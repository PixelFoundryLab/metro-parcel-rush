// The screenshot scenes behind ?shot=cover|dash|station|over. Each one plays the real
// rules forward from a fresh world, steered by a simple autopilot (look ahead in each lane,
// keep clear of gates, chase the lowest parcel when that is safe, dash when every lane is
// blocked), so the frame is what a real game looks like and the same seed always gives the
// same frame. No scene is faked: the cover is a dense mid-run, the dash frame stops right
// after a real gate smash, the station frame stops inside a real arrival banner, and the
// over frame is a real game over.
import { FIELD, LANES, PLAYER, STEP } from './config.js';
import { EVENT_OVER, EVENT_STATION, KIND_GATE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const COVER_MIN_SECONDS = 10;
const COVER_LIMIT_SECONDS = 60;
const COVER_MIN_ITEMS = 7;
const DASH_LIMIT_SECONDS = 90;
const STATION_TARGET = 3;
const END_LIMIT_SECONDS = 600;
const SAMPLE = 1 / 30;
const DIRECTIONS = [0, -1, 1];
/** Extra room, each side, it keeps between the sled and a gate. */
const MARGIN = 12;

/** Seconds until moving to `lane` runs the sled into a gate; Infinity when it never does. */
function timeToHit(state, lane, horizon) {
  const x = LANES.centres[lane] - PLAYER.width / 2;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    for (let index = 0; index < state.items.length; index += 1) {
      const item = state.items[index];
      if (!item.active || item.kind !== KIND_GATE) continue;
      const y = item.y + state.speed * item.fall * t;
      if (y + item.height > PLAYER.y && y < PLAYER.y + PLAYER.height
        && item.x < x + PLAYER.width + MARGIN && item.x + item.width > x - MARGIN) return t;
    }
  }
  return Infinity;
}

/** Of the safe lanes, the one toward the lowest parcel (or the centre); else the lane hit last. */
function autopilot(state, horizon) {
  const player = state.player;
  let parcel = null;
  for (let index = 0; index < state.items.length; index += 1) {
    const item = state.items[index];
    if (item.active && item.kind !== KIND_GATE && (parcel === null || item.y > parcel.y)) parcel = item;
  }
  const target = parcel === null ? FIELD.width / 2 : parcel.x + parcel.width / 2;
  const centre = player.x + player.width / 2;
  const wanted = target > centre + 8 ? 1 : target < centre - 8 ? -1 : 0;
  const wantedLane = Math.max(0, Math.min(LANES.count - 1, player.lane + wanted));
  let bestLane = wantedLane;
  let bestTime = timeToHit(state, wantedLane, horizon);
  for (let lane = 0; lane < LANES.count; lane += 1) {
    if (lane === wantedLane) continue;
    const time = timeToHit(state, lane, horizon);
    if (time > bestTime) {
      bestTime = time;
      bestLane = lane;
    }
  }
  const laneMove = bestLane > player.lane ? 1 : bestLane < player.lane ? -1 : 0;
  // Dash only when every lane is about to be hit and the dash is ready.
  let dash = false;
  if (bestTime < 0.25 && player.dashCooldown <= 0) {
    let allBad = true;
    for (let lane = 0; lane < LANES.count; lane += 1) {
      if (timeToHit(state, lane, 0.5) === Infinity) allBad = false;
    }
    dash = allBad;
  }
  return { laneMove, pointerLane: -1, dash };
}

/** A daredevil pilot for the dash scene: if a gate is about to hit this lane and the
 * dash is ready, it smashes through instead of dodging; otherwise it plays safe. */
function daredevilPilot(state, horizon) {
  const player = state.player;
  if (player.dashCooldown <= 0 && timeToHit(state, player.lane, 0.6) < 0.6) {
    return { laneMove: 0, pointerLane: -1, dash: true };
  }
  return autopilot(state, horizon);
}

function stepWorld(world, pilot, horizon) {
  const controls = pilot(world.state, horizon);
  return world.step(STEP, controls, false);
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best score
 * to show. Names: cover, dash, station, over; anything else is the title backdrop.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'cover' && name !== 'dash' && name !== 'station' && name !== 'over') {
    for (let index = 0; index < 5 / STEP; index += 1) world.step(STEP, { laneMove: 0, pointerLane: -1, dash: false }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'cover') {
    // A dense mid-run: wait until the tunnel is full, not just until a clock says so.
    for (let index = 0; index < COVER_LIMIT_SECONDS / STEP; index += 1) {
      stepWorld(world, (state) => autopilot(state, 0.9), 0.9);
      const busy = world.state.items.reduce((n, item) => n + (item.active ? 1 : 0), 0);
      if (world.state.elapsed > COVER_MIN_SECONDS && busy >= COVER_MIN_ITEMS) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'dash') {
    // Stop the moment a dash has just begun with a gate ahead: speed lines, pink glow
    // and the gate the courier is about to smash through, all in one frame.
    for (let index = 0; index < DASH_LIMIT_SECONDS / STEP; index += 1) {
      stepWorld(world, (state) => daredevilPilot(state, 0.9), 0.9);
      const player = world.state.player;
      if (player.dashTime <= 0.7) continue;
      let gateAhead = false;
      for (const item of world.state.items) {
        if (item.active && item.kind === KIND_GATE
          && item.y + item.height > player.y - 300 && item.y < player.y) gateAhead = true;
      }
      if (gateAhead) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'station') {
    for (let index = 0; index < 240 / STEP; index += 1) {
      const events = stepWorld(world, (state) => autopilot(state, 0.9), 0.9);
      if ((events & EVENT_STATION) && world.state.route.station >= STATION_TARGET) {
        for (let extra = 0; extra < 0.6 / STEP; extra += 1) stepWorld(world, (state) => autopilot(state, 0.9), 0.9);
        break;
      }
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // over: a hurried pilot with a short horizon, caught out once the tunnel speeds up.
  for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
    if (stepWorld(world, (state) => autopilot(state, 0.22), 0.22) & EVENT_OVER) break;
  }
  return { screen: SCREEN_OVER, best: world.state.score };
}
