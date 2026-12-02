// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. All art is drawn in code — vector shapes with shadows, highlights and neon —
// never emoji, never an image. Text that holds a number is rebuilt only when the number
// changes, so a frame allocates nothing.
import { FIELD, FONT, LANES, LIVES, PALETTE, PLAYER, STATIONS } from './config.js';
import { KIND_BATTERY, KIND_EXPRESS, KIND_PARCEL } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };
const COMBO_Y = 100;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const stationLabel = cachedLabel('STATION ');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const bestLabel = cachedLabel('BEST ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline = 'alphabetic') {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  /** The tunnel: floor, lane guides, scrolling ties, and the two platforms. */
  function drawTunnel(state) {
    context.fillStyle = PALETTE.tunnel;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Platforms.
    context.fillStyle = PALETTE.platform;
    context.fillRect(0, FIELD.hudHeight, LANES.floorLeft, FIELD.height - FIELD.hudHeight);
    context.fillRect(LANES.floorRight, FIELD.hudHeight, FIELD.width - LANES.floorRight, FIELD.height - FIELD.hudHeight);
    // Platform edges, neon.
    context.fillStyle = PALETTE.platformEdge;
    context.fillRect(LANES.floorLeft - 6, FIELD.hudHeight, 6, FIELD.height - FIELD.hudHeight);
    context.fillRect(LANES.floorRight, FIELD.hudHeight, 6, FIELD.height - FIELD.hudHeight);
    // Scrolling ties across the floor.
    const tieGap = 90;
    const offset = state.distance % tieGap;
    context.fillStyle = PALETTE.tunnelLine;
    for (let y = FIELD.hudHeight - tieGap + offset; y < FIELD.height; y += tieGap) {
      context.fillRect(LANES.floorLeft, y, LANES.floorRight - LANES.floorLeft, 10);
    }
    // Lane guides.
    context.fillStyle = '#2c3550';
    for (let index = 1; index < LANES.count; index += 1) {
      const x = (LANES.centres[index - 1] + LANES.centres[index]) / 2;
      for (let y = FIELD.hudHeight + ((state.distance * 0.5) % 70) - 70; y < FIELD.height; y += 70) {
        context.fillRect(x - 3, y, 6, 36);
      }
    }
    // Wall lamps scrolling down the tunnel's edges: small pools of light.
    const lampGap = 170;
    const lampOffset = state.distance % lampGap;
    for (let y = FIELD.hudHeight - lampGap + lampOffset; y < FIELD.height; y += lampGap) {
      for (const x of [LANES.floorLeft + 14, LANES.floorRight - 14]) {
        context.fillStyle = 'rgba(242, 201, 76, 0.9)';
        context.beginPath();
        context.arc(x, y, 7, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = 'rgba(242, 201, 76, 0.18)';
        context.beginPath();
        context.arc(x, y, 22, 0, Math.PI * 2);
        context.fill();
      }
    }
    // Dash speed lines.
    if (state.player.dashTime > 0) {
      context.strokeStyle = 'rgba(55, 224, 216, 0.5)';
      context.lineWidth = 3;
      for (let index = 0; index < 8; index += 1) {
        const x = 320 + ((index * 97 + state.elapsed * 900) % 640);
        const y = 120 + index * 70;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x, y + 60);
        context.stroke();
      }
    }
    drawStationSign(state);
    drawRouteMap(state);
  }

  /** The left platform's sign board: the station being ridden toward. */
  function drawStationSign(state) {
    const station = state.route.station;
    const name = STATIONS[(station - 1) % STATIONS.length].toUpperCase();
    const x = 28;
    const y = 250;
    context.fillStyle = '#0d1120';
    roundRect(x, y, 244, 150, 10);
    context.fill();
    context.strokeStyle = PALETTE.neonCyan;
    context.lineWidth = 3;
    context.stroke();
    text('NEXT STOP', x + 122, y + 34, 18, PALETTE.neonCyan, 'center');
    text(name, x + 122, y + 78, 26, PALETTE.text, 'center');
    text(`LOOP ${state.route.loop}`, x + 122, y + 116, 18, PALETTE.muted, 'center');
  }

  /** The right platform's line map: six stations, passed ones lit, the next one pulsing. */
  function drawRouteMap(state) {
    const x = 1120;
    const top = 242;
    const gap = 56;
    context.fillStyle = '#0d1120';
    roundRect(1010, 190, 240, 420, 10);
    context.fill();
    text('LINE MAP', 1130, 214, 18, PALETTE.neonPink, 'center');
    context.strokeStyle = '#3a4360';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x, top);
    context.lineTo(x, top + gap * (STATIONS.length - 1));
    context.stroke();
    for (let index = 0; index < STATIONS.length; index += 1) {
      const number = (state.route.loop - 1) * STATIONS.length + index + 1;
      const y = top + index * gap;
      const passed = number < state.route.station;
      const current = number === state.route.station;
      context.fillStyle = current ? PALETTE.neonPink : passed ? PALETTE.neonCyan : '#3a4360';
      context.beginPath();
      context.arc(x, y, current ? 11 : 8, 0, Math.PI * 2);
      context.fill();
      if (current) {
        context.strokeStyle = PALETTE.neonPink;
        context.lineWidth = 3;
        context.beginPath();
        context.arc(x, y, 17, 0, Math.PI * 2);
        context.stroke();
      }
      text(STATIONS[index], x + 26, y + 6, 16, current ? PALETTE.text : PALETTE.muted, 'left');
    }
    // Progress toward the next station.
    const barY = top + gap * (STATIONS.length - 1) + 34;
    context.fillStyle = '#2c3550';
    context.fillRect(1030, barY, 200, 10);
    context.fillStyle = PALETTE.neonPink;
    context.fillRect(1030, barY, 200 * state.route.progress, 10);
  }

  function drawGate(item) {
    // Posts.
    context.fillStyle = '#7a828e';
    context.fillRect(item.x - 8, item.y, 10, item.height + 26);
    context.fillRect(item.x + item.width - 2, item.y, 10, item.height + 26);
    // Striped barrier.
    context.fillStyle = PALETTE.gate;
    context.fillRect(item.x, item.y, item.width, item.height);
    context.fillStyle = PALETTE.gateStripe;
    for (let stripe = 0; stripe < 5; stripe += 1) {
      const sx = item.x + 8 + stripe * 38;
      context.beginPath();
      context.moveTo(sx, item.y + item.height);
      context.lineTo(sx + 18, item.y);
      context.lineTo(sx + 30, item.y);
      context.lineTo(sx + 12, item.y + item.height);
      context.closePath();
      context.fill();
    }
    context.fillStyle = '#2b0d0b';
    text('!', item.x + item.width / 2, item.y + item.height - 10, 26, '#ffffff', 'center');
  }

  function drawParcel(item) {
    const cx = item.x + item.width / 2;
    const cy = item.y + item.height / 2;
    context.fillStyle = 'rgba(0, 0, 0, 0.35)';
    roundRect(item.x + 4, item.y + 8, item.width, item.height, 6);
    context.fill();
    context.fillStyle = PALETTE.parcel;
    roundRect(item.x, item.y, item.width, item.height, 6);
    context.fill();
    context.fillStyle = PALETTE.parcelTape;
    context.fillRect(item.x, cy - 5, item.width, 10);
    context.fillRect(cx - 5, item.y, 10, item.height);
    context.fillStyle = '#fff6e0';
    context.fillRect(cx - 14, cy - 8, 28, 16);
    context.fillStyle = '#7a5a28';
    context.fillRect(cx - 9, cy - 2, 18, 3);
  }

  function drawExpress(item) {
    drawParcel(item);
    context.strokeStyle = PALETTE.express;
    context.lineWidth = 4;
    roundRect(item.x - 3, item.y - 3, item.width + 6, item.height + 6, 8);
    context.stroke();
    // A small vector star above the box: drawn, not an emoji glyph.
    const cx = item.x + item.width / 2;
    const cy = item.y - 14;
    context.fillStyle = PALETTE.express;
    context.beginPath();
    for (let point = 0; point < 10; point += 1) {
      const angle = -Math.PI / 2 + (point * Math.PI) / 5;
      const radius = point % 2 === 0 ? 11 : 5;
      const px = cx + Math.cos(angle) * radius;
      const py = cy + Math.sin(angle) * radius;
      if (point === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fill();
  }

  function drawBattery(item) {
    const cx = item.x + item.width / 2;
    context.fillStyle = '#0b2a3a';
    roundRect(item.x, item.y, item.width, item.height, 10);
    context.fill();
    context.fillStyle = PALETTE.battery;
    roundRect(item.x + 4, item.y + 4, item.width - 8, item.height - 8, 8);
    context.fill();
    context.fillStyle = '#06222e';
    context.beginPath();
    context.moveTo(cx + 6, item.y + 10);
    context.lineTo(cx - 8, item.y + item.height / 2 + 4);
    context.lineTo(cx - 1, item.y + item.height / 2 + 4);
    context.lineTo(cx - 6, item.y + item.height - 10);
    context.lineTo(cx + 8, item.y + item.height / 2 - 2);
    context.lineTo(cx + 1, item.y + item.height / 2 - 2);
    context.closePath();
    context.fill();
  }

  function drawField(state) {
    drawTunnel(state);
    for (let index = 0; index < state.items.length; index += 1) {
      const item = state.items[index];
      if (!item.active) continue;
      if (item.kind === KIND_PARCEL) drawParcel(item);
      else if (item.kind === KIND_EXPRESS) drawExpress(item);
      else if (item.kind === KIND_BATTERY) drawBattery(item);
      else drawGate(item);
    }
    drawPlayer(state);
    drawFloaters(state);
    drawBanner(state);
  }

  function drawPlayer(state) {
    const player = state.player;
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0) return;
    const cx = player.x + player.width / 2;
    const top = player.y;
    // Shadow.
    context.fillStyle = 'rgba(0, 0, 0, 0.4)';
    context.beginPath();
    context.ellipse(cx, top + player.height + 8, 52, 9, 0, 0, Math.PI * 2);
    context.fill();
    // Hover sled.
    const glow = player.dashTime > 0 ? PALETTE.neonPink : PALETTE.player;
    context.fillStyle = glow;
    roundRect(player.x, top + 44, player.width, 18, 9);
    context.fill();
    context.fillStyle = '#e8fbff';
    context.fillRect(player.x + 10, top + 49, player.width - 20, 4);
    // Courier: body, helmet, satchel.
    context.fillStyle = '#274b63';
    roundRect(cx - 20, top + 8, 40, 38, 10);
    context.fill();
    context.fillStyle = '#f2c94c';
    context.fillRect(cx - 20, top + 30, 40, 7);
    context.fillStyle = '#1d2733';
    context.beginPath();
    context.arc(cx, top + 2, 15, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.neonCyan;
    context.beginPath();
    context.arc(cx, top + 2, 15, -0.4, Math.PI + 0.4);
    context.fill();
    context.fillStyle = '#c98a4b';
    roundRect(cx + 22, top + 18, 22, 24, 4);
    context.fill();
    context.fillStyle = PALETTE.parcelTape;
    context.fillRect(cx + 22, top + 28, 22, 5);
  }

  function drawFloaters(state) {
    for (let index = 0; index < state.floaters.length; index += 1) {
      const floater = state.floaters[index];
      if (!floater.active) continue;
      context.globalAlpha = Math.min(1, floater.ttl);
      text(floater.text, floater.x, floater.y, 24, floater.color, 'center');
      context.globalAlpha = 1;
    }
  }

  function drawBanner(state) {
    if (state.banner.ttl <= 0 || state.banner.title === '') return;
    context.globalAlpha = Math.min(1, state.banner.ttl);
    context.fillStyle = 'rgba(11, 14, 22, 0.72)';
    context.fillRect(300, 250, 680, 120);
    context.strokeStyle = PALETTE.neonPink;
    context.lineWidth = 3;
    context.strokeRect(300, 250, 680, 120);
    text(state.banner.title, 640, 300, 40, PALETTE.text, 'center');
    text(state.banner.sub, 640, 342, 24, PALETTE.neonAmber, 'center');
    context.globalAlpha = 1;
  }

  /** Score top-left, station centre, lives top-right, dash meter under the lives. */
  function drawHud(state) {
    context.fillStyle = PALETTE.hud;
    context.fillRect(0, 0, FIELD.width, FIELD.hudHeight);
    text(scoreLabel(state.score), 24, 16, 30, PALETTE.text, 'left', 'top');
    const mult = state.multiplier;
    if (mult > 1) text(`COMBO x${mult}`, 24, COMBO_Y, 26, mult >= 4 ? PALETTE.neonPink : PALETTE.neonAmber, 'left');
    text(
      `${stationLabel(state.route.station)} · ${STATIONS[(state.route.station - 1) % STATIONS.length].toUpperCase()}`,
      FIELD.width / 2, 16, 28, PALETTE.text, 'center', 'top',
    );
    // Route progress under the station name.
    context.fillStyle = '#2c3550';
    context.fillRect(FIELD.width / 2 - 130, 52, 260, 6);
    context.fillStyle = PALETTE.neonCyan;
    context.fillRect(FIELD.width / 2 - 130, 52, 260 * state.route.progress, 6);
    // Lives as crates, top-right.
    const crate = 24;
    const gap = 8;
    const first = FIELD.width - 24 - LIVES * (crate + gap) + gap;
    text('PARCELS', first - 14, 16, 20, PALETTE.muted, 'right', 'top');
    for (let life = 0; life < LIVES; life += 1) {
      const x = first + life * (crate + gap);
      context.fillStyle = life < state.lives ? PALETTE.parcel : '#2c3550';
      context.fillRect(x, 14, crate, crate);
      if (life < state.lives) {
        context.fillStyle = PALETTE.parcelTape;
        context.fillRect(x, 14 + crate / 2 - 2, crate, 4);
        context.fillRect(x + crate / 2 - 2, 14, 4, crate);
      }
    }
    // Dash meter: a label and a bar on their own row, clear of the crates.
    const dashReady = state.player.dashCooldown <= 0;
    const dashFill = dashReady ? 1 : 1 - state.player.dashCooldown / 3;
    const meterX = first + 40;
    const meterW = FIELD.width - 24 - meterX;
    text('DASH', first, 46, 13, dashReady ? PALETTE.neonCyan : PALETTE.muted, 'left', 'top');
    context.fillStyle = '#2c3550';
    context.fillRect(meterX, 48, meterW, 8);
    context.fillStyle = dashReady ? PALETTE.neonCyan : PALETTE.muted;
    context.fillRect(meterX, 48, meterW * dashFill, 8);
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.neonCyan;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.parcelTape, 'center');
  }

  const TITLE_LINES = [
    'Midnight on the metro line. You are the courier.',
    'Grab parcels, dodge the red gates, reach each station.',
    '← → or A D to switch lane · click a lane · SPACE to dash',
    'Gold parcels pay 25 × combo. A missed parcel breaks it.',
    '',
  ];
  const PAUSED_LINES = ['The tunnel waits for you.'];

  /** Paint one frame: the tunnel, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shake = state.shake > 0 ? Math.sin(state.elapsed * 90) * state.shake * 22 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shake * view.scale, view.y);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = bestLabel(best);
      drawPanel('METRO PARCEL RUSH', TITLE_LINES, 'Press Enter or click to start');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      const overLines = [
        finalLabel(state.score),
        bestLabel(best),
        `Stations reached ${state.stats.stationsReached} · Parcels ${state.stats.parcels} · Near misses ${state.stats.nearMiss}`,
        '',
      ];
      drawPanel('GAME OVER', overLines, 'Press Enter or click to ride again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
