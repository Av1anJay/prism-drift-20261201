// Prism Drift tuning: every number and colour in one place. The playfield is a fixed
// 1280x720 logical arena; the renderer scales it to the window, so no rule depends
// on the screen size. The arena wall is inset from the field edge by WALL.

export const FIELD = { width: 1280, height: 720, wall: 28 };

/** Fixed simulation step: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 14,
  accel: 2600,
  damping: 6.2,
  maxSpeed: 345,
  invulnerable: 2.0,
  dashSpeed: 980,
  dashTime: 0.16,
  dashCooldown: 1.6,
  fireInterval: 0.145,
  bulletSpeed: 760,
  bulletRadius: 4,
  bulletLife: 0.9,
};

export const LIVES = 3;
export const MAX_LIVES = 5;

/** Enemy kinds. hp grows a little each wave (see world.js). */
export const ENEMY = {
  mote: { radius: 13, hp: 1, speed: 128, score: 50 },
  weaver: { radius: 14, hp: 2, speed: 112, score: 80 },
  husk: { radius: 22, hp: 4, speed: 74, score: 120 },
  sentinel: { radius: 20, hp: 6, speed: 0, score: 200, fireInterval: 1.9, orbSpeed: 215 },
  lancer: { radius: 15, hp: 3, speed: 96, score: 150, dashSpeed: 520, telegraph: 0.55, dashTime: 0.5, restTime: 1.1 },
};

export const ORB = { radius: 7, life: 5 };

/** Graze: a threat that passes this close without touching pays out and
 * refreshes the combo — the scoring system rewards flying close. */
export const GRAZE = { radius: 30, points: 10, cooldown: 0.9 };

/** Wave shape: budget of spawn points spent over the wave; costs per kind. */
export const WAVE = {
  budgetBase: 10,
  budgetPerWave: 5,
  spawnInterval: 0.85,
  breather: 2.6,
  cost: { mote: 1, weaver: 2, husk: 3, sentinel: 4, lancer: 3 },
  clearBonus: 250,
};

export const PICKUP = {
  radius: 13,
  life: 11,
  dropChance: 0.11,
  rapidTime: 12,
  triadTime: 12,
  shieldTime: 14,
};

export const COMBO = { window: 2.5, maxMultiplier: 8 };

export const POOLS = { bullets: 220, enemies: 90, orbs: 120, particles: 420, pickups: 24, popups: 40 };

export const PALETTE = {
  backdrop: '#070812',
  deep: '#0b0e22',
  nebulaA: '#16204d',
  nebulaB: '#2a1050',
  grid: '#1c2450',
  wall: '#3d4a9e',
  player: '#5ef2ff',
  playerCore: '#eaffff',
  bullet: '#aef7ff',
  mote: '#ff5d8f',
  weaver: '#ffb347',
  husk: '#b98cff',
  sentinel: '#ff4d4d',
  lancer: '#4dd8ff',
  orb: '#ff8a5c',
  rapid: '#ffe45e',
  triad: '#7dff9a',
  aegis: '#5ef2ff',
  nova: '#ff5df2',
  heart: '#ff6b81',
  text: '#f2f5ff',
  muted: '#9aa5c7',
  panel: 'rgba(13, 17, 40, 0.88)',
  panelEdge: '#4d5fc4',
  danger: '#ff4d6d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'prism-drift.best';
