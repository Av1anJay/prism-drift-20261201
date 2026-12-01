// Screenshot scenes behind ?shot=cover|title|surge|over. Each scene plays the
// real rules forward from a fresh world for a fixed number of steps under a
// simple autopilot (keep distance from the nearest threat, aim at the closest
// enemy, dash when crowded, fetch pickups when safe), so every frame is what a
// real run looks like and the same seed always gives the same frame. The cover
// pilot is strong; the game-over pilot reacts late and never dashes, so it is
// caught as waves thicken, exactly as a hurried player is.

import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const COVER_SECONDS = 42;
const SURGE_SECONDS = 78;
const OVER_LIMIT_SECONDS = 900;

function nearestThreat(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y) - e.radius;
    if (d < bestD) { bestD = d; best = e; }
  }
  for (const o of state.orbs) {
    if (!o.active) continue;
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d < bestD) { bestD = d; best = o; }
  }
  return { thing: best, dist: bestD };
}

function nearestEnemy(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

function nearestPickup(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const pk of state.pickups) {
    if (!pk.active) continue;
    const d = Math.hypot(pk.x - p.x, pk.y - p.y);
    if (d < bestD) { bestD = d; best = pk; }
  }
  return best;
}

/** One autopilot decision. `skill` 1 = sharp, 0 = sluggish (for the over scene). */
function pilot(state, skill) {
  const p = state.player;
  const threat = nearestThreat(state);
  const target = nearestEnemy(state);
  const sharp = skill > 0.5;
  const keepAway = sharp ? 210 : 70;
  let moveX = 0;
  let moveY = 0;
  // Drift toward the centre so the pilot never pins itself in a corner.
  moveX += (FIELD.width / 2 - p.x) * 0.0022;
  moveY += (FIELD.height / 2 - p.y) * 0.0022;
  if (threat.thing && threat.dist < keepAway) {
    const dx = p.x - threat.thing.x;
    const dy = p.y - threat.thing.y;
    const d = Math.hypot(dx, dy) || 1;
    const w = (keepAway - threat.dist) / keepAway;
    moveX += (dx / d) * (0.6 + w);
    moveY += (dy / d) * (0.6 + w);
    // Strafe sideways around the threat instead of only backing away. The
    // sluggish pilot never strafes and moves at half commitment, so it is
    // cornered as waves thicken.
    if (sharp) {
      moveX += (-dy / d) * 0.45;
      moveY += (dx / d) * 0.45;
    }
  }
  if (!sharp) {
    moveX *= 0.5;
    moveY *= 0.5;
  }
  const pk = skill > 0.5 ? nearestPickup(state) : null;
  if (pk && (!threat.thing || threat.dist > 170)) {
    moveX += (pk.x - p.x) * 0.004;
    moveY += (pk.y - p.y) * 0.004;
  }
  // Lead the target a little, as a player does.
  let aimX = p.x + Math.cos(p.angle) * 200;
  let aimY = p.y + Math.sin(p.angle) * 200;
  if (target) {
    const d = Math.hypot(target.x - p.x, target.y - p.y);
    const lead = skill > 0.5 ? (d / 760) * 0.85 : 0;
    aimX = target.x + target.vx * lead;
    aimY = target.y + target.vy * lead;
  }
  return {
    moveX,
    moveY,
    aimX,
    aimY,
    firing: Boolean(target),
    dash: skill > 0.5 && threat.thing !== null && threat.dist < 95,
  };
}

const IDLE = { moveX: 0, moveY: 0, aimX: null, aimY: null, firing: false, dash: false };

/**
 * Set `world` to the named scene (cover, title, surge or over; anything else is
 * cover) and return the screen to draw and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'title') {
    for (let i = 0; i < 4 / STEP; i += 1) world.step(STEP, IDLE, true);
    return { screen: SCREEN_TITLE, best: 12500 };
  }
  if (name === 'over') {
    for (let i = 0; i < OVER_LIMIT_SECONDS / STEP; i += 1) {
      if (world.step(STEP, pilot(world.state, 0), false) & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  const seconds = name === 'surge' ? SURGE_SECONDS : COVER_SECONDS;
  for (let i = 0; i < seconds / STEP; i += 1) {
    if (world.step(STEP, pilot(world.state, 1), false) & EVENT_OVER) break;
  }
  // Land mid-action: if the fixed moment falls in a between-wave breather (or
  // the sharp pilot has cleared the arena), hold fire and keep dodging for a
  // few seconds while the next spawns gather, then fire again so the frame
  // holds enemies, bullets and particles together.
  const busy = () => world.state.enemies.reduce((n, e) => n + (e.active ? 1 : 0), 0) >= 7;
  for (let i = 0; i < 18 / STEP && world.state.lives > 0 && !busy(); i += 1) {
    const c = pilot(world.state, 1);
    c.firing = false;
    if (world.step(STEP, c, false) & EVENT_OVER) break;
  }
  for (let i = 0; i < 0.35 / STEP && world.state.lives > 0; i += 1) {
    if (world.step(STEP, pilot(world.state, 1), false) & EVENT_OVER) break;
  }
  const over = world.state.lives <= 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: Math.max(world.state.score, 12500) };
}
