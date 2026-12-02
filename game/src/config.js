// Every tuning number, station name and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. The game is a midnight metro courier run: three lanes down a tunnel,
// parcels to grab, gates to dodge, stations to reach before dawn.

export const FIELD = { width: 1280, height: 720, hudHeight: 64 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The three lanes and the tunnel walls around them. */
export const LANES = {
  count: 3,
  centres: [410, 640, 870],
  width: 200,
  floorLeft: 300,
  floorRight: 980,
};

export const PLAYER = {
  width: 92,
  height: 70,
  /** Fixed vertical position of the courier's sled. */
  y: 596,
  /** How fast the sled slides sideways when changing lane. */
  switchSpeed: 1700,
  invulnerable: 1.5,
};

export const LIVES = 3;

/** Pixels of track travelled to reach the next station (one wave). */
export const STATION_LENGTH = 2400;

/** The line the courier rides, station by station, until the loop starts again. */
export const STATIONS = [
  'Harbor Gate',
  'Night Market',
  'Lantern Square',
  'Old Foundry',
  'Sky Garden',
  'Dawn Terminal',
];

/** Scroll speed: how fast the tunnel comes at the courier, per station. */
export const SCROLL = { base: 280, perStation: 22, max: 620 };

export const GATE = {
  width: 190,
  height: 44,
  /** Gap, in pixels of travel, between spawned rows; shrinks as stations pass. */
  gapBase: 440,
  gapPerStation: 22,
  gapMin: 240,
};

export const PARCEL = { size: 56, points: 10 };
export const EXPRESS = { size: 64, points: 25 };
export const BATTERY = { width: 46, height: 62 };

/** Combo: each parcel in a row raises the multiplier, a missed parcel resets it. */
export const COMBO = { maxMultiplier: 5, nearMissPoints: 5, smashPoints: 15 };

export const DASH = { time: 1.0, cooldown: 3.0, speedBoost: 1.35 };

/** How many falling things can exist at once; the pool is allocated once, at boot. */
export const POOL_SIZE = 72;

export const PALETTE = {
  backdrop: '#0b0e16',
  tunnel: '#141824',
  tunnelLine: '#232a3d',
  platform: '#1c2130',
  platformEdge: '#f2c94c',
  neonCyan: '#37e0d8',
  neonPink: '#ff5d8f',
  neonAmber: '#ffb02e',
  player: '#37e0d8',
  playerDark: '#0f7a75',
  gate: '#e5534b',
  gateStripe: '#f6f0e4',
  parcel: '#c98a4b',
  parcelTape: '#f2c94c',
  express: '#ffd94a',
  battery: '#4fc3f7',
  panel: '#171c2a',
  text: '#f2f4f8',
  muted: '#9aa3b5',
  hud: '#10141f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'metro-parcel-rush.best';
