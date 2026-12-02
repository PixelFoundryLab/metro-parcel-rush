// The game's rules and state, with no drawing and no browser in it: the courier's sled,
// the pool of gates, parcels, express parcels and batteries, spawning, collisions, the
// combo, the dash, score, lives and stations. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns.

import {
  BATTERY, COMBO, DASH, EXPRESS, FIELD, GATE, LANES, LIVES, PARCEL, PLAYER,
  SCROLL, STATION_LENGTH,
} from './config.js';
import { createRouteGuide } from './routeGuide.js';

export const KIND_GATE = 0;
export const KIND_PARCEL = 1;
export const KIND_EXPRESS = 2;
export const KIND_BATTERY = 3;

export const EVENT_PARCEL = 1;
export const EVENT_EXPRESS = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_STATION = 16;
export const EVENT_DASH = 32;
export const EVENT_SMASH = 64;
export const EVENT_NEAR_MISS = 128;
export const EVENT_BATTERY = 256;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function createWorld(random) {
  const route = createRouteGuide();
  const player = {
    lane: 1, x: LANES.centres[1], y: PLAYER.y, width: PLAYER.width, height: PLAYER.height,
    invulnerable: 0, dashTime: 0, dashCooldown: 0,
  };
  const items = [];
  for (let index = 0; index < 72; index += 1) {
    items.push({ active: false, kind: KIND_GATE, lane: 0, x: 0, y: 0, width: 0, height: 0, fall: 1, counted: false });
  }
  const floaters = [];
  for (let index = 0; index < 12; index += 1) {
    floaters.push({ active: false, x: 0, y: 0, text: '', color: '#fff', ttl: 0 });
  }
  const banner = { title: '', sub: '', ttl: 0 };
  const stats = { parcels: 0, express: 0, nearMiss: 0, smashed: 0, stationsReached: 0 };
  const state = {
    player, items, floaters, banner, stats, route: route.state,
    score: 0, lives: LIVES, distance: 0, elapsed: 0,
    streak: 0, multiplier: 1, speed: SCROLL.base, shake: 0,
  };
  let spawnIn = 420;

  function reset() {
    player.lane = 1;
    player.x = LANES.centres[1];
    player.invulnerable = 0;
    player.dashTime = 0;
    player.dashCooldown = 0;
    for (const item of items) item.active = false;
    for (const floater of floaters) floater.active = false;
    banner.title = '';
    banner.ttl = 0;
    stats.parcels = 0;
    stats.express = 0;
    stats.nearMiss = 0;
    stats.smashed = 0;
    stats.stationsReached = 0;
    state.score = 0;
    state.lives = LIVES;
    state.distance = 0;
    state.elapsed = 0;
    state.streak = 0;
    state.multiplier = 1;
    state.speed = SCROLL.base;
    state.shake = 0;
    spawnIn = 420;
    route.reset();
  }

  function freeItem() {
    for (let index = 0; index < items.length; index += 1) if (!items[index].active) return items[index];
    return null;
  }

  function freeFloater() {
    for (let index = 0; index < floaters.length; index += 1) if (!floaters[index].active) return floaters[index];
    return floaters[0];
  }

  function addFloater(x, y, text, color) {
    const floater = freeFloater();
    floater.active = true;
    floater.x = x;
    floater.y = y;
    floater.text = text;
    floater.color = color;
    floater.ttl = 1.1;
  }

  function spawn(kind, lane, y) {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = kind;
    item.lane = lane;
    item.counted = false;
    if (kind === KIND_GATE) {
      item.width = GATE.width;
      item.height = GATE.height;
      item.fall = 1;
    } else if (kind === KIND_PARCEL) {
      item.width = PARCEL.size;
      item.height = PARCEL.size;
      item.fall = 0.9 + random() * 0.2;
    } else if (kind === KIND_EXPRESS) {
      item.width = EXPRESS.size;
      item.height = EXPRESS.size;
      item.fall = 1;
    } else {
      item.width = BATTERY.width;
      item.height = BATTERY.height;
      item.fall = 0.9;
    }
    item.x = LANES.centres[lane] - item.width / 2;
    item.y = y;
  }

  function otherLane(lane) {
    let pick = Math.floor(random() * (LANES.count - 1));
    if (pick >= lane) pick += 1;
    return pick;
  }

  function thirdLane(a, b) {
    for (let lane = 0; lane < LANES.count; lane += 1) if (lane !== a && lane !== b) return lane;
    return 0;
  }

  /** One row of the tunnel: always leaves at least one lane free of gates. */
  function spawnRow() {
    const station = route.state.station;
    const roll = random();
    const y = -90;
    if (roll < 0.38) {
      spawn(KIND_PARCEL, Math.floor(random() * LANES.count), y);
      if (random() < 0.75) spawn(KIND_PARCEL, Math.floor(random() * LANES.count), y - 70);
    } else if (roll < 0.64) {
      const gateLane = Math.floor(random() * LANES.count);
      spawn(KIND_GATE, gateLane, y);
      spawn(KIND_PARCEL, otherLane(gateLane), y - 40);
    } else if (roll < 0.78 && station >= 2) {
      const free = Math.floor(random() * LANES.count);
      const a = (free + 1) % LANES.count;
      const b = (free + 2) % LANES.count;
      spawn(KIND_GATE, a, y);
      spawn(KIND_GATE, b, y);
      spawn(KIND_PARCEL, free, y - 120);
    } else if (roll < 0.9 && station >= 2) {
      const gateLane = Math.floor(random() * LANES.count);
      spawn(KIND_GATE, gateLane, y);
      spawn(KIND_EXPRESS, otherLane(gateLane), y + 10);
    } else if (roll < 0.96) {
      spawn(KIND_BATTERY, Math.floor(random() * LANES.count), y);
      spawn(KIND_PARCEL, Math.floor(random() * LANES.count), y - 80);
    } else if (station >= 3) {
      const free = Math.floor(random() * LANES.count);
      const a = (free + 1) % LANES.count;
      const b = (free + 2) % LANES.count;
      spawn(KIND_GATE, a, y);
      spawn(KIND_GATE, b, y);
      spawn(KIND_PARCEL, free, y - 60);
      spawn(KIND_EXPRESS, thirdLane(a, b), y - 140);
    } else {
      spawn(KIND_PARCEL, Math.floor(random() * LANES.count), y);
    }
  }

  function rowGap() {
    return Math.max(GATE.gapMin, GATE.gapBase - GATE.gapPerStation * (route.state.station - 1));
  }

  function collect(item, events) {
    if (item.kind === KIND_PARCEL) {
      const points = PARCEL.points * state.multiplier;
      state.score += points;
      state.streak += 1;
      state.multiplier = Math.min(COMBO.maxMultiplier, 1 + state.streak);
      stats.parcels += 1;
      addFloater(item.x + item.width / 2, item.y, `+${points}`, '#f2c94c');
      return events | EVENT_PARCEL;
    }
    if (item.kind === KIND_EXPRESS) {
      const points = EXPRESS.points * state.multiplier;
      state.score += points;
      state.streak += 1;
      state.multiplier = Math.min(COMBO.maxMultiplier, 1 + state.streak);
      stats.express += 1;
      addFloater(item.x + item.width / 2, item.y, `EXPRESS +${points}`, '#ffd94a');
      return events | EVENT_EXPRESS;
    }
    player.dashCooldown = 0;
    addFloater(item.x + item.width / 2, item.y, 'DASH READY', '#4fc3f7');
    return events | EVENT_BATTERY;
  }

  /**
   * One fixed step. `controls` is { laneMove, pointerLane, dash }. With `harmless` set
   * (the title screen's backdrop) things fall but nothing touches the courier and nothing
   * scores, so the title sits over a living tunnel.
   */
  function step(dt, controls, harmless) {
    let events = 0;
    state.elapsed += dt;
    const dashing = player.dashTime > 0;
    state.speed = Math.min(SCROLL.max, SCROLL.base + SCROLL.perStation * (route.state.station - 1))
      * (dashing ? DASH.speedBoost : 1);
    state.distance += state.speed * dt;
    route.update(state.distance);

    if (!harmless && route.state.arrived > 0) {
      const station = route.state.arrived;
      const bonus = 100 * station;
      state.score += bonus;
      stats.stationsReached += 1;
      banner.title = `STATION ${station} — ${route.nameOf(station).toUpperCase()}`;
      banner.sub = `+${bonus}  ·  LOOP ${route.state.loop}`;
      banner.ttl = 2.0;
      events |= EVENT_STATION;
    }

    if (controls.pointerLane >= 0) player.lane = controls.pointerLane;
    else if (controls.laneMove !== 0) {
      player.lane = Math.max(0, Math.min(LANES.count - 1, player.lane + controls.laneMove));
    }
    const targetX = LANES.centres[player.lane];
    const dx = targetX - player.x;
    const move = PLAYER.switchSpeed * dt;
    player.x += Math.abs(dx) <= move ? dx : Math.sign(dx) * move;

    if (!harmless && controls.dash && player.dashCooldown <= 0 && player.dashTime <= 0) {
      player.dashTime = DASH.time;
      player.dashCooldown = DASH.cooldown;
      events |= EVENT_DASH;
    }
    if (player.dashTime > 0) player.dashTime = Math.max(0, player.dashTime - dt);
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (banner.ttl > 0) banner.ttl = Math.max(0, banner.ttl - dt);
    for (const floater of floaters) if (floater.active) {
      floater.ttl -= dt;
      floater.y -= 34 * dt;
      if (floater.ttl <= 0) floater.active = false;
    }

    spawnIn -= state.speed * dt;
    if (spawnIn <= 0) {
      spawnRow();
      spawnIn += rowGap();
    }

    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      if (!item.active) continue;
      item.y += state.speed * item.fall * dt;
      if (item.y > FIELD.height + 90) {
        item.active = false;
        if (!harmless && (item.kind === KIND_PARCEL || item.kind === KIND_EXPRESS)) {
          if (state.streak >= 3) addFloater(player.x + player.width / 2, player.y - 60, 'COMBO LOST', '#9aa3b5');
          state.streak = 0;
          state.multiplier = 1;
        }
        continue;
      }
      if (harmless) continue;
      // A gate slipping past in the next lane is a near miss: paid for risk.
      if (item.kind === KIND_GATE && !item.counted && item.y > player.y + player.height) {
        item.counted = true;
        if (item.lane !== player.lane && Math.abs(item.x + item.width / 2 - (player.x + player.width / 2)) < 170) {
          state.score += COMBO.nearMissPoints;
          stats.nearMiss += 1;
          addFloater(player.x + player.width / 2, player.y - 60, `NEAR MISS +${COMBO.nearMissPoints}`, '#37e0d8');
          events |= EVENT_NEAR_MISS;
        }
      }
      if (!overlaps(item, player)) continue;
      if (item.kind === KIND_GATE) {
        if (player.dashTime > 0) {
          item.active = false;
          state.score += COMBO.smashPoints;
          stats.smashed += 1;
          addFloater(item.x + item.width / 2, item.y, `SMASH +${COMBO.smashPoints}`, '#ff5d8f');
          events |= EVENT_SMASH;
        } else if (player.invulnerable === 0) {
          item.active = false;
          state.lives -= 1;
          state.streak = 0;
          state.multiplier = 1;
          state.shake = 0.35;
          player.invulnerable = PLAYER.invulnerable;
          addFloater(player.x + player.width / 2, player.y - 60, 'HIT!', '#e5534b');
          events |= EVENT_HIT;
          if (state.lives === 0) {
            events |= EVENT_OVER;
            break;
          }
        }
      } else {
        item.active = false;
        events = collect(item, events);
      }
    }
    return events;
  }

  reset();
  return { state, reset, step, route };
}
