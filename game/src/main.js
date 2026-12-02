// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over. Sound
// starts on the first gesture.
//
// ?seed=N fixes the run. ?shot=cover|dash|station|over (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, LANES, LIVES, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BATTERY, EVENT_EXPRESS, EVENT_HIT, EVENT_OVER, EVENT_PARCEL, EVENT_SMASH, EVENT_STATION } from './world.js';
import { ACTION_CONFIRM, ACTION_DASH, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

/** The lane column a logical x falls in, or -1 outside the tunnel floor. */
function laneAt(x) {
  for (let lane = 0; lane < LANES.count; lane += 1) {
    if (Math.abs(x - LANES.centres[lane]) <= LANES.width / 2) return lane;
  }
  return -1;
}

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
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, laneAt);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    input.takeLane();
    input.takePointerLane();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Riding. ${LIVES} parcels of life. Grab parcels, dodge the red gates.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.over();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Final score ${world.state.score}. Best ${best}.`);
  }

  function handleActions(actions) {
    if ((actions & (ACTION_CONFIRM | ACTION_DASH)) && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    } else if ((actions & ACTION_PAUSE) && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if ((actions & (ACTION_PAUSE | ACTION_CONFIRM)) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Riding.');
    }
  }

  function playEvents(events) {
    if (events & EVENT_PARCEL) audio.pickup();
    if (events & EVENT_EXPRESS) audio.express();
    if (events & EVENT_BATTERY) audio.battery();
    if (events & EVENT_SMASH) audio.smash();
    if (events & EVENT_STATION) audio.station();
    if (events & EVENT_HIT) {
      audio.hit();
      announce(world.state.lives === 1 ? 'Hit. 1 parcel of life left.' : `Hit. ${world.state.lives} left.`);
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { laneMove: 0, pointerLane: -1, dash: false }, true);
      return;
    }
    const controls = {
      laneMove: input.takeLane(),
      pointerLane: input.takePointerLane(),
      dash: Boolean(actions & ACTION_DASH),
    };
    const events = world.step(STEP, controls, false);
    playEvents(events);
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // One read of the one-shot presses per frame: the first fixed step spends them.
    const actions = input.takeActions();
    handleActions(actions);
    let first = true;
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(first ? actions : 0);
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting gates fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Metro Parcel Rush. Press Enter or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
