// Prism Drift rules and state, with no drawing and no browser in it: the player,
// bullets, four enemy kinds, enemy orbs, pickups, particles, score popups, waves,
// combo multiplier, lives and stats. step() advances one fixed step and returns
// what happened as bit flags, so main.js can play sounds and announce without the
// world knowing about screens. Pools are allocated once at boot; step() allocates
// nothing in steady play.

import { COMBO, ENEMY, FIELD, GRAZE, LIVES, MAX_LIVES, ORB, PICKUP, PLAYER, POOLS, WAVE } from './config.js';
import { intRange, range } from './random.js';

export const KIND_MOTE = 0;
export const KIND_WEAVER = 1;
export const KIND_HUSK = 2;
export const KIND_SENTINEL = 3;
export const KIND_LANCER = 4;
const KIND_NAMES = ['mote', 'weaver', 'husk', 'sentinel', 'lancer'];

export const PICK_RAPID = 0;
export const PICK_TRIAD = 1;
export const PICK_AEGIS = 2;
export const PICK_NOVA = 3;
export const PICK_HEART = 4;

export const EVENT_SHOT = 1;
export const EVENT_KILL = 2;
export const EVENT_HURT = 4;
export const EVENT_PICKUP = 8;
export const EVENT_WAVE = 16;
export const EVENT_OVER = 32;
export const EVENT_DASH = 64;
export const EVENT_NOVA = 128;
export const EVENT_GRAZE = 256;

const ARENA = {
  left: FIELD.wall,
  top: FIELD.wall,
  right: FIELD.width - FIELD.wall,
  bottom: FIELD.height - FIELD.wall,
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0,
    angle: -Math.PI / 2, invulnerable: 0, dashTimer: 0, dashCooldown: 0,
    fireTimer: 0, shield: 0,
  };
  const bullets = [];
  for (let i = 0; i < POOLS.bullets; i += 1) bullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  const enemies = [];
  for (let i = 0; i < POOLS.enemies; i += 1) {
    enemies.push({ active: false, kind: 0, x: 0, y: 0, vx: 0, vy: 0, hp: 1, maxHp: 1, radius: 10, phase: 0, fireTimer: 0, flash: 0, born: 0, mode: 0, timer: 0, grazeCd: 0 });
  }
  const orbs = [];
  for (let i = 0; i < POOLS.orbs; i += 1) orbs.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, grazeCd: 0 });
  const particles = [];
  for (let i = 0; i < POOLS.particles; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, kind: 0 });
  }
  const pickups = [];
  for (let i = 0; i < POOLS.pickups; i += 1) pickups.push({ active: false, kind: 0, x: 0, y: 0, life: 0 });
  const popups = [];
  for (let i = 0; i < POOLS.popups; i += 1) popups.push({ active: false, x: 0, y: 0, life: 0, value: 0, mult: 1, graze: false });

  const state = {
    player, bullets, enemies, orbs, particles, pickups, popups,
    score: 0, lives: LIVES, wave: 0, elapsed: 0,
    combo: 0, comboTimer: 0, multiplier: 1,
    rapidTimer: 0, triadTimer: 0,
    spawnBudget: 0, spawnTimer: 0, breatherTimer: 0, waveActive: false,
    kills: 0, shots: 0, hits: 0, shake: 0, flashRed: 0,
    grazes: 0, bannerTimer: 0, bannerWave: 0, bannerSurge: false,
  };

  function free(pool) {
    for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
    return null;
  }

  function burst(x, y, count, kind, speed, life, size) {
    for (let n = 0; n < count; n += 1) {
      const p = free(particles);
      if (!p) return;
      const a = random() * Math.PI * 2;
      const s = speed * (0.25 + random() * 0.75);
      p.active = true;
      p.x = x; p.y = y;
      p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s;
      p.maxLife = life * (0.5 + random() * 0.8);
      p.life = p.maxLife;
      p.size = size * (0.6 + random() * 0.9);
      p.kind = kind;
    }
  }

  function popup(x, y, value, mult, graze) {
    const p = free(popups);
    if (!p) return;
    p.active = true;
    p.x = x; p.y = y; p.life = 0.9; p.value = value; p.mult = mult; p.graze = Boolean(graze);
  }

  /** One expanding shockwave ring (particle kind 15, drawn as a circle). */
  function ring(x, y, kind) {
    const p = free(particles);
    if (!p) return;
    p.active = true;
    p.x = x; p.y = y; p.vx = 0; p.vy = 0;
    p.maxLife = 0.38; p.life = p.maxLife; p.size = 6; p.kind = 15 + kind;
  }

  function edgePoint() {
    const side = intRange(random, 0, 3);
    const m = 46;
    if (side === 0) return { x: range(random, ARENA.left + m, ARENA.right - m), y: ARENA.top + 8 };
    if (side === 1) return { x: range(random, ARENA.left + m, ARENA.right - m), y: ARENA.bottom - 8 };
    if (side === 2) return { x: ARENA.left + 8, y: range(random, ARENA.top + m, ARENA.bottom - m) };
    return { x: ARENA.right - 8, y: range(random, ARENA.top + m, ARENA.bottom - m) };
  }

  function spawnEnemy(kind, x, y) {
    const e = free(enemies);
    if (!e) return;
    const spec = ENEMY[KIND_NAMES[kind]];
    e.active = true;
    e.kind = kind;
    e.x = x; e.y = y; e.vx = 0; e.vy = 0;
    e.maxHp = spec.hp + (kind === KIND_MOTE ? 0 : Math.floor((state.wave - 1) / 3));
    e.hp = e.maxHp;
    e.radius = spec.radius;
    e.phase = random() * Math.PI * 2;
    e.fireTimer = range(random, 1.2, 2.2);
    e.flash = 0;
    e.born = 0;
    e.mode = 0;
    e.timer = range(random, 0.9, 1.6);
    e.grazeCd = 0;
  }

  function pickKind() {
    // Later waves unlock heavier kinds; every fifth wave leans on sentinels.
    const w = state.wave;
    const surge = w % 5 === 0;
    const roll = random();
    if (w >= 3 && roll < (surge ? 0.3 : 0.12)) return KIND_SENTINEL;
    if (w >= 4 && roll < 0.5) return KIND_LANCER;
    if (w >= 2 && roll < 0.38) return KIND_HUSK;
    if (roll < 0.62) return KIND_WEAVER;
    return KIND_MOTE;
  }

  function startWave() {
    state.wave += 1;
    state.spawnBudget = WAVE.budgetBase + WAVE.budgetPerWave * (state.wave - 1);
    state.spawnTimer = 0.4;
    state.waveActive = true;
    state.bannerTimer = 2.2;
    state.bannerWave = state.wave;
    state.bannerSurge = state.wave % 5 === 0;
  }

  function dropPickup(x, y) {
    if (random() > PICKUP.dropChance) return;
    const p = free(pickups);
    if (!p) return;
    let kind = intRange(random, 0, 3);
    if (state.lives < MAX_LIVES && random() < 0.14) kind = PICK_HEART;
    p.active = true;
    p.kind = kind;
    p.x = clamp(x, ARENA.left + 20, ARENA.right - 20);
    p.y = clamp(y, ARENA.top + 20, ARENA.bottom - 20);
    p.life = PICKUP.life;
  }

  function killEnemy(e, events) {
    e.active = false;
    state.kills += 1;
    state.combo += 1;
    state.comboTimer = COMBO.window;
    state.multiplier = Math.min(COMBO.maxMultiplier, 1 + Math.floor(state.combo / 4));
    const base = ENEMY[KIND_NAMES[e.kind]].score;
    // Last stand: on your final life every kill pays double. Risk pays.
    const gained = base * state.multiplier * (state.lives === 1 ? 2 : 1);
    state.score += gained;
    popup(e.x, e.y - e.radius - 6, gained, state.multiplier);
    burst(e.x, e.y, e.kind === KIND_HUSK || e.kind === KIND_SENTINEL ? 26 : 14, e.kind, 240, 0.55, 3.2);
    ring(e.x, e.y, e.kind);
    state.shake = Math.min(9, state.shake + (e.kind === KIND_SENTINEL ? 5 : 2));
    if (e.kind === KIND_HUSK) {
      for (let i = 0; i < 2; i += 1) spawnEnemy(KIND_MOTE, e.x + range(random, -16, 16), e.y + range(random, -16, 16));
    }
    dropPickup(e.x, e.y);
    return events | EVENT_KILL;
  }

  /** A threat brushed past without touching: pay out and refresh the combo. */
  function graze(x, y, events) {
    state.grazes += 1;
    const gained = GRAZE.points * state.multiplier * (state.lives === 1 ? 2 : 1);
    state.score += gained;
    state.comboTimer = COMBO.window;
    popup(x, y - 18, gained, state.multiplier, true);
    burst(x, y, 5, 8, 130, 0.3, 2);
    return events | EVENT_GRAZE;
  }

  function hurtPlayer(events) {
    if (state.lives <= 0) return events | EVENT_OVER;
    if (player.invulnerable > 0 || player.dashTimer > 0) return events;
    if (player.shield > 0) {
      player.shield = 0;
      player.invulnerable = 1.2;
      burst(player.x, player.y, 18, 9, 200, 0.4, 3);
      return events | EVENT_HURT;
    }
    state.lives -= 1;
    player.invulnerable = PLAYER.invulnerable;
    state.combo = 0;
    state.multiplier = 1;
    state.shake = 14;
    state.flashRed = 0.5;
    burst(player.x, player.y, 30, 9, 300, 0.7, 3.6);
    events |= EVENT_HURT;
    if (state.lives <= 0) events |= EVENT_OVER;
    return events;
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.vx = 0; player.vy = 0;
    player.angle = -Math.PI / 2;
    player.invulnerable = 0;
    player.dashTimer = 0;
    player.dashCooldown = 0;
    player.fireTimer = 0;
    player.shield = 0;
    for (const b of bullets) b.active = false;
    for (const e of enemies) e.active = false;
    for (const o of orbs) o.active = false;
    for (const p of particles) p.active = false;
    for (const p of pickups) p.active = false;
    for (const p of popups) p.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 0;
    state.elapsed = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.multiplier = 1;
    state.rapidTimer = 0;
    state.triadTimer = 0;
    state.spawnBudget = 0;
    state.breatherTimer = 0.8;
    state.waveActive = false;
    state.kills = 0;
    state.shots = 0;
    state.hits = 0;
    state.shake = 0;
    state.flashRed = 0;
    state.grazes = 0;
    state.bannerTimer = 0;
    state.bannerWave = 0;
    state.bannerSurge = false;
  }

  /**
   * One fixed step. `control` is { moveX, moveY, aimX, aimY, firing, dash } in
   * arena coordinates. With `harmless` set (title backdrop) enemies drift but
   * nothing can hurt or score.
   */
  function step(dt, control, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.bannerTimer > 0) state.bannerTimer -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
    if (state.flashRed > 0) state.flashRed = Math.max(0, state.flashRed - dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.multiplier = 1;
      }
    }
    if (state.rapidTimer > 0) state.rapidTimer -= dt;
    if (state.triadTimer > 0) state.triadTimer -= dt;
    if (player.invulnerable > 0) player.invulnerable -= dt;
    if (player.dashCooldown > 0) player.dashCooldown -= dt;
    if (player.shield > 0) player.shield -= dt;

    // --- waves -------------------------------------------------------------
    if (!harmless) {
      if (!state.waveActive) {
        state.breatherTimer -= dt;
        if (state.breatherTimer <= 0) {
          startWave();
          events |= EVENT_WAVE;
        }
      } else if (state.spawnBudget > 0) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          const kind = pickKind();
          const cost = WAVE.cost[KIND_NAMES[kind]];
          if (cost <= state.spawnBudget || state.spawnBudget === WAVE.budgetBase + WAVE.budgetPerWave * (state.wave - 1)) {
            state.spawnBudget -= cost;
            const pt = edgePoint();
            spawnEnemy(kind, pt.x, pt.y);
          } else {
            state.spawnBudget -= 1;
            const pt = edgePoint();
            spawnEnemy(KIND_MOTE, pt.x, pt.y);
          }
          state.spawnTimer = WAVE.spawnInterval * Math.max(0.45, 1 - state.wave * 0.04);
        }
      } else {
        let anyAlive = false;
        for (const e of enemies) if (e.active) { anyAlive = true; break; }
        if (!anyAlive) {
          state.waveActive = false;
          state.breatherTimer = WAVE.breather;
          state.score += WAVE.clearBonus * state.wave;
          events |= EVENT_WAVE;
        }
      }
    }

    // --- player movement ----------------------------------------------------
    let mx = control.moveX;
    let my = control.moveY;
    const mLen = Math.hypot(mx, my);
    if (mLen > 1) { mx /= mLen; my /= mLen; }
    if (control.dash && player.dashCooldown <= 0 && player.dashTimer <= 0 && !harmless) {
      const dx = mLen > 0.1 ? mx : Math.cos(player.angle);
      const dy = mLen > 0.1 ? my : Math.sin(player.angle);
      player.vx = dx * PLAYER.dashSpeed;
      player.vy = dy * PLAYER.dashSpeed;
      player.dashTimer = PLAYER.dashTime;
      player.dashCooldown = PLAYER.dashCooldown;
      burst(player.x, player.y, 10, 8, 120, 0.3, 2.6);
      events |= EVENT_DASH;
    }
    if (player.dashTimer > 0) {
      player.dashTimer -= dt;
    } else {
      player.vx += mx * PLAYER.accel * dt;
      player.vy += my * PLAYER.accel * dt;
      const damp = Math.exp(-PLAYER.damping * dt);
      player.vx *= damp;
      player.vy *= damp;
      const sp = Math.hypot(player.vx, player.vy);
      if (sp > PLAYER.maxSpeed) {
        player.vx = (player.vx / sp) * PLAYER.maxSpeed;
        player.vy = (player.vy / sp) * PLAYER.maxSpeed;
      }
    }
    player.x = clamp(player.x + player.vx * dt, ARENA.left + PLAYER.radius, ARENA.right - PLAYER.radius);
    player.y = clamp(player.y + player.vy * dt, ARENA.top + PLAYER.radius, ARENA.bottom - PLAYER.radius);
    if (control.aimX !== null) {
      const dx = control.aimX - player.x;
      const dy = control.aimY - player.y;
      if (dx * dx + dy * dy > 16) player.angle = Math.atan2(dy, dx);
    } else if (mLen > 0.1) {
      player.angle = Math.atan2(my, mx);
    }
    if (Math.hypot(player.vx, player.vy) > 60 && random() < 0.6) {
      const p = free(particles);
      if (p) {
        p.active = true;
        p.x = player.x - Math.cos(player.angle) * 12;
        p.y = player.y - Math.sin(player.angle) * 12;
        p.vx = -player.vx * 0.25; p.vy = -player.vy * 0.25;
        p.maxLife = 0.3; p.life = 0.3; p.size = 2.4; p.kind = 8;
      }
    }

    // --- firing ---------------------------------------------------------------
    player.fireTimer -= dt;
    if (control.firing && !harmless && player.fireTimer <= 0) {
      const interval = (state.rapidTimer > 0 ? PLAYER.fireInterval * 0.55 : PLAYER.fireInterval) * (state.lives === 1 ? 0.8 : 1);
      player.fireTimer = interval;
      const spread = state.triadTimer > 0 ? [-0.13, 0, 0.13] : [0];
      for (const off of spread) {
        const b = free(bullets);
        if (!b) break;
        const a = player.angle + off;
        b.active = true;
        b.x = player.x + Math.cos(player.angle) * (PLAYER.radius + 6);
        b.y = player.y + Math.sin(player.angle) * (PLAYER.radius + 6);
        b.vx = Math.cos(a) * PLAYER.bulletSpeed + player.vx * 0.25;
        b.vy = Math.sin(a) * PLAYER.bulletSpeed + player.vy * 0.25;
        b.life = PLAYER.bulletLife;
        state.shots += 1;
      }
      events |= EVENT_SHOT;
    }

    // --- bullets ---------------------------------------------------------------
    for (const b of bullets) {
      if (!b.active) continue;
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.life <= 0 || b.x < ARENA.left || b.x > ARENA.right || b.y < ARENA.top || b.y > ARENA.bottom) {
        b.active = false;
        continue;
      }
      for (const e of enemies) {
        if (!e.active) continue;
        const dx = e.x - b.x;
        const dy = e.y - b.y;
        const rr = e.radius + PLAYER.bulletRadius;
        if (dx * dx + dy * dy < rr * rr) {
          b.active = false;
          state.hits += 1;
          e.hp -= 1;
          e.flash = 0.08;
          burst(b.x, b.y, 4, e.kind, 160, 0.25, 2.2);
          if (e.hp <= 0) events = killEnemy(e, events);
          break;
        }
      }
    }

    // --- enemies -----------------------------------------------------------------
    const speedScale = 1 + Math.min(0.5, (state.wave - 1) * 0.05);
    for (const e of enemies) {
      if (!e.active) continue;
      e.born += dt;
      if (e.flash > 0) e.flash -= dt;
      const spec = ENEMY[KIND_NAMES[e.kind]];
      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;
      if (e.kind === KIND_SENTINEL) {
        e.vx = 0; e.vy = 0;
        if (!harmless) {
          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && dist < 560) {
            e.fireTimer = spec.fireInterval * range(random, 0.85, 1.2);
            const o = free(orbs);
            if (o) {
              o.active = true;
              o.x = e.x; o.y = e.y;
              o.vx = ux * spec.orbSpeed;
              o.vy = uy * spec.orbSpeed;
              o.life = ORB.life;
            }
          }
        }
      } else if (e.kind === KIND_LANCER) {
        // Approach, pause and flash (the tell), then lunge in a straight line.
        e.timer -= dt;
        if (e.mode === 0) {
          e.vx = ux * spec.speed * speedScale;
          e.vy = uy * spec.speed * speedScale;
          if (e.timer <= 0 && dist < 460) { e.mode = 1; e.timer = spec.telegraph; }
        } else if (e.mode === 1) {
          e.vx = 0; e.vy = 0;
          e.flash = 0.05;
          if (e.timer <= 0) {
            e.mode = 2;
            e.timer = spec.dashTime;
            e.vx = ux * spec.dashSpeed;
            e.vy = uy * spec.dashSpeed;
          }
        } else {
          if (e.timer <= 0) { e.mode = 0; e.timer = spec.restTime; }
        }
      } else if (e.kind === KIND_WEAVER) {
        const wob = Math.sin(e.born * 3.2 + e.phase) * 0.85;
        const px = -uy;
        const py = ux;
        e.vx = (ux + px * wob) * spec.speed * speedScale;
        e.vy = (uy + py * wob) * spec.speed * speedScale;
      } else {
        e.vx = ux * spec.speed * speedScale;
        e.vy = uy * spec.speed * speedScale;
      }
      e.x = clamp(e.x + e.vx * dt, ARENA.left + e.radius, ARENA.right - e.radius);
      e.y = clamp(e.y + e.vy * dt, ARENA.top + e.radius, ARENA.bottom - e.radius);
      if (!harmless && e.born > 0.4 && dist < e.radius + PLAYER.radius) {
        events = hurtPlayer(events);
        if (events & EVENT_OVER) return events;
        // Bounce the attacker away so one touch is one hit, not a grind.
        e.x -= ux * 26;
        e.y -= uy * 26;
      } else if (!harmless && e.born > 0.4 && dist < e.radius + GRAZE.radius) {
        if (e.grazeCd > 0) e.grazeCd -= dt;
        else {
          e.grazeCd = GRAZE.cooldown;
          events = graze(player.x, player.y, events);
        }
      }
    }

    // --- orbs ----------------------------------------------------------------------
    for (const o of orbs) {
      if (!o.active) continue;
      o.life -= dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      if (o.life <= 0 || o.x < ARENA.left || o.x > ARENA.right || o.y < ARENA.top || o.y > ARENA.bottom) {
        o.active = false;
        continue;
      }
      if (!harmless) {
        const dx = player.x - o.x;
        const dy = player.y - o.y;
        const rr = ORB.radius + PLAYER.radius;
        if (dx * dx + dy * dy < rr * rr) {
          o.active = false;
          events = hurtPlayer(events);
          if (events & EVENT_OVER) return events;
        } else if (dx * dx + dy * dy < (ORB.radius + GRAZE.radius) ** 2) {
          if (o.grazeCd > 0) o.grazeCd -= dt;
          else {
            o.grazeCd = GRAZE.cooldown;
            events = graze(player.x, player.y, events);
          }
        }
      }
    }

    // --- pickups ---------------------------------------------------------------------
    for (const p of pickups) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      if (harmless) continue;
      const dx = player.x - p.x;
      const dy = player.y - p.y;
      const rr = PICKUP.radius + PLAYER.radius + 4;
      if (dx * dx + dy * dy < rr * rr) {
        p.active = false;
        events |= EVENT_PICKUP;
        burst(p.x, p.y, 16, 10 + p.kind, 180, 0.45, 2.8);
        if (p.kind === PICK_RAPID) state.rapidTimer = PICKUP.rapidTime;
        else if (p.kind === PICK_TRIAD) state.triadTimer = PICKUP.triadTime;
        else if (p.kind === PICK_AEGIS) player.shield = PICKUP.shieldTime;
        else if (p.kind === PICK_HEART) state.lives = Math.min(MAX_LIVES, state.lives + 1);
        else if (p.kind === PICK_NOVA) {
          events |= EVENT_NOVA;
          state.shake = 16;
          for (const e of enemies) {
            if (e.active) events = killEnemy(e, events);
          }
          for (const o of orbs) o.active = false;
        }
      }
    }

    // --- particles & popups -------------------------------------------------------------
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-2.4 * dt);
      p.vy *= Math.exp(-2.4 * dt);
    }
    for (const p of popups) {
      if (!p.active) continue;
      p.life -= dt;
      p.y -= 34 * dt;
      if (p.life <= 0) p.active = false;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
