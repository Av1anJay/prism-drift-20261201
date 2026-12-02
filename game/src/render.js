// Drawing only: world state and the current screen in, pixels out. The 1280x720
// arena is scaled to fit the window and centred; the margin takes the backdrop
// colour. Everything is canvas vector art — starfield, nebula wash, grid, glow
// shapes for the ship and enemies, particles, HUD and panels. Text holding a
// number is rebuilt only when the number changes, so a frame allocates nothing
// in steady play.

import { FIELD, FONT, LIVES, MAX_LIVES, PALETTE, PLAYER, PICKUP, COMBO } from './config.js';
import { KIND_HUSK, KIND_LANCER, KIND_MOTE, KIND_SENTINEL, KIND_WEAVER, PICK_AEGIS, PICK_HEART, PICK_NOVA, PICK_RAPID, PICK_TRIAD } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const ENEMY_COLORS = [PALETTE.mote, PALETTE.weaver, PALETTE.husk, PALETTE.sentinel, PALETTE.lancer];
const PICK_COLORS = [PALETTE.rapid, PALETTE.triad, PALETTE.aegis, PALETTE.nova, PALETTE.heart];
const PICK_LABELS = ['R', 'T', 'A', 'N', '+'];
const PARTICLE_COLORS = {
  0: PALETTE.mote, 1: PALETTE.weaver, 2: PALETTE.husk, 3: PALETTE.sentinel, 4: PALETTE.lancer,
  8: PALETTE.player, 9: '#ffffff', 10: PALETTE.rapid, 11: PALETTE.triad,
  12: PALETTE.aegis, 13: PALETTE.nova, 14: PALETTE.heart,
  15: PALETTE.mote, 16: PALETTE.weaver, 17: PALETTE.husk, 18: PALETTE.sentinel, 19: PALETTE.lancer,
};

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
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const bestLabel = cachedLabel('BEST ');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const multLabel = cachedLabel('x');
  const fonts = new Map();

  // Fixed starfield (visual only; positions are constants so every run matches).
  const stars = [];
  {
    let s = 1234567;
    const rnd = () => {
      s = (Math.imul(s, 1103515245) + 12345) | 0;
      return ((s >>> 8) & 0xffff) / 65535;
    };
    for (let i = 0; i < 150; i += 1) {
      stars.push({ x: rnd() * FIELD.width, y: rnd() * FIELD.height, r: 0.6 + rnd() * 1.7, tw: rnd() * 6.28, layer: i % 3 });
    }
  }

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

  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || 600}|${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || 600} ${size}px ${FONT}`);
    ctx.font = fonts.get(key);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
  }

  function drawBackdrop(elapsed) {
    const grad = ctx.createLinearGradient(0, 0, FIELD.width, FIELD.height);
    grad.addColorStop(0, PALETTE.nebulaA);
    grad.addColorStop(0.55, PALETTE.deep);
    grad.addColorStop(1, PALETTE.nebulaB);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Nebula blobs drifting slowly behind the grid
    const blobs = [
      { x: 300, y: 180, r: 330, c: 'rgba(64, 90, 220, 0.16)', p: 0 },
      { x: 980, y: 520, r: 380, c: 'rgba(150, 50, 200, 0.14)', p: 2.1 },
      { x: 1080, y: 130, r: 240, c: 'rgba(30, 160, 200, 0.12)', p: 4.2 },
      { x: 180, y: 580, r: 260, c: 'rgba(220, 60, 140, 0.10)', p: 1.3 },
    ];
    for (const b of blobs) {
      const bx = b.x + Math.sin(elapsed * 0.05 + b.p) * 36;
      const by = b.y + Math.cos(elapsed * 0.04 + b.p) * 26;
      const rg = ctx.createRadialGradient(bx, by, 0, bx, by, b.r);
      rg.addColorStop(0, b.c);
      rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(bx - b.r, by - b.r, b.r * 2, b.r * 2);
    }
    // Grid
    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = FIELD.wall; x <= FIELD.width - FIELD.wall; x += 64) {
      ctx.moveTo(x, FIELD.wall);
      ctx.lineTo(x, FIELD.height - FIELD.wall);
    }
    for (let y = FIELD.wall; y <= FIELD.height - FIELD.wall; y += 64) {
      ctx.moveTo(FIELD.wall, y);
      ctx.lineTo(FIELD.width - FIELD.wall, y);
    }
    ctx.stroke();
    // Stars with a gentle twinkle
    for (const star of stars) {
      const a = 0.35 + 0.3 * Math.sin(elapsed * (0.6 + star.layer * 0.4) + star.tw);
      ctx.globalAlpha = Math.max(0.12, a);
      ctx.fillStyle = '#dfe8ff';
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Arena wall
    ctx.strokeStyle = PALETTE.wall;
    ctx.lineWidth = 3;
    ctx.strokeRect(FIELD.wall, FIELD.wall, FIELD.width - FIELD.wall * 2, FIELD.height - FIELD.wall * 2);
  }

  function drawPlayer(state) {
    const p = state.player;
    if (p.invulnerable > 0 && Math.floor(p.invulnerable * 12) % 2 === 0 && p.dashTimer <= 0) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.shadowColor = PALETTE.player;
    ctx.shadowBlur = 16;
    ctx.fillStyle = PALETTE.player;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, 11);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-12, -11);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.playerCore;
    ctx.beginPath();
    ctx.arc(2, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (p.shield > 0) {
      ctx.strokeStyle = PALETTE.aegis;
      ctx.globalAlpha = 0.55 + 0.25 * Math.sin(state.elapsed * 6);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // Aim reticle
    const rx = p.x + Math.cos(p.angle) * 46;
    const ry = p.y + Math.sin(p.angle) * 46;
    ctx.strokeStyle = PALETTE.player;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.moveTo(rx - 11, ry); ctx.lineTo(rx - 4, ry);
    ctx.moveTo(rx + 4, ry); ctx.lineTo(rx + 11, ry);
    ctx.moveTo(rx, ry - 11); ctx.lineTo(rx, ry - 4);
    ctx.moveTo(rx, ry + 4); ctx.lineTo(rx, ry + 11);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawEnemy(e, elapsed) {
    const color = e.flash > 0 ? '#ffffff' : ENEMY_COLORS[e.kind];
    // Spawn-in telegraph: a shrinking ring warns where a hostile is arriving.
    if (e.born < 0.4) {
      const t = e.born / 0.4;
      ctx.strokeStyle = ENEMY_COLORS[e.kind];
      ctx.globalAlpha = 0.85 * (1 - t) + 0.15;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius + 26 * (1 - t), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = color;
    if (e.kind === KIND_MOTE) {
      const a = elapsed * 2 + e.phase;
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(13, 0); ctx.lineTo(0, 9); ctx.lineTo(-13, 0); ctx.lineTo(0, -9);
      ctx.closePath(); ctx.fill();
    } else if (e.kind === KIND_WEAVER) {
      ctx.rotate(elapsed * 3 + e.phase);
      ctx.beginPath();
      ctx.moveTo(0, -15); ctx.lineTo(12, 10); ctx.lineTo(-12, 10);
      ctx.closePath(); ctx.fill();
    } else if (e.kind === KIND_HUSK) {
      ctx.rotate(elapsed * 0.8 + e.phase);
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * 21;
        const py = Math.sin(a) * 21;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = PALETTE.deep;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === KIND_LANCER) {
      // Arrowhead pointing along its velocity; it flashes white while telegraphing.
      const heading = Math.atan2(e.vy, e.vx);
      ctx.rotate(heading);
      ctx.beginPath();
      ctx.moveTo(20, 0); ctx.lineTo(-10, 10); ctx.lineTo(-5, 0); ctx.lineTo(-10, -10);
      ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(6, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === KIND_SENTINEL) {
      ctx.rotate(Math.PI / 4 + Math.sin(elapsed + e.phase) * 0.2);
      ctx.fillRect(-14, -14, 28, 28);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (e.maxHp > 1 && e.hp < e.maxHp) {
      const w = e.radius * 2;
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(e.x - w / 2, e.y - e.radius - 10, w, 4);
      ctx.fillStyle = color;
      ctx.fillRect(e.x - w / 2, e.y - e.radius - 10, w * (e.hp / e.maxHp), 4);
    }
  }

  function drawHeart(x, y, size, filled) {
    ctx.fillStyle = filled ? PALETTE.heart : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(x, y + size * 0.35);
    ctx.bezierCurveTo(x, y, x - size * 0.55, y - size * 0.1, x - size * 0.55, y + size * 0.25);
    ctx.bezierCurveTo(x - size * 0.55, y + size * 0.6, x, y + size * 0.8, x, y + size);
    ctx.bezierCurveTo(x, y + size * 0.8, x + size * 0.55, y + size * 0.6, x + size * 0.55, y + size * 0.25);
    ctx.bezierCurveTo(x + size * 0.55, y - size * 0.1, x, y, x, y + size * 0.35);
    ctx.fill();
  }

  function drawHud(state, best) {
    ctx.textBaseline = 'top';
    // Score at the top centre, wave at the top left, lives in the top-right corner.
    text(scoreLabel(state.score), FIELD.width / 2, 42, 34, PALETTE.text, 'center', 800);
    text(bestLabel(best), FIELD.width / 2, 84, 16, PALETTE.muted, 'center', 600);
    text(waveLabel(Math.max(1, state.wave)), 52, 42, 28, PALETTE.text, 'left', 800);
    const enemiesLeft = state.enemies.reduce((n, e) => n + (e.active ? 1 : 0), 0);
    text(state.waveActive ? `HOSTILES ${enemiesLeft}` : 'NEXT WAVE…', 52, 80, 15, PALETTE.muted, 'left', 600);
    text('LIVES', FIELD.width - 52, 42, 18, PALETTE.muted, 'right', 700);
    for (let i = 0; i < MAX_LIVES; i += 1) {
      if (i < LIVES || i < state.lives) {
        drawHeart(FIELD.width - 72 - i * 34, 70, 22, i < state.lives);
      }
    }
    // Combo multiplier under the score, hotter colours as it climbs
    if (state.multiplier > 1) {
      const tier = state.multiplier >= 6 ? PALETTE.nova : state.multiplier >= 4 ? PALETTE.orb : PALETTE.rapid;
      text(multLabel(state.multiplier), FIELD.width / 2, 104, 30, tier, 'center', 900);
      const w = 160;
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillRect(FIELD.width / 2 - w / 2, 142, w, 6);
      ctx.fillStyle = tier;
      ctx.fillRect(FIELD.width / 2 - w / 2, 142, w * Math.max(0, state.comboTimer / COMBO.window), 6);
    }
    if (state.lives === 1) {
      text('LAST STAND — SCORE x2', FIELD.width / 2, 158, 17, PALETTE.danger, 'center', 800);
    }
    // Wave banner across the middle as each wave begins
    if (state.bannerTimer > 0) {
      const a = Math.min(1, state.bannerTimer / 0.5, (2.2 - state.bannerTimer) / 0.25 + 0.2);
      ctx.globalAlpha = Math.max(0, a);
      text(state.bannerSurge ? `WAVE ${state.bannerWave} — SURGE` : `WAVE ${state.bannerWave}`, FIELD.width / 2, FIELD.height / 2 - 90, 52, state.bannerSurge ? PALETTE.danger : PALETTE.text, 'center', 900);
      ctx.globalAlpha = 1;
    }
    // Weapon timers + dash, bottom left
    let by = FIELD.height - 78;
    function bar(label, frac, color) {
      text(label, 52, by, 14, color, 'left', 700);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(130, by + 2, 110, 8);
      ctx.fillStyle = color;
      ctx.fillRect(130, by + 2, 110 * Math.max(0, Math.min(1, frac)), 8);
      by += 22;
    }
    if (state.rapidTimer > 0) bar('RAPID', state.rapidTimer / PICKUP.rapidTime, PALETTE.rapid);
    if (state.triadTimer > 0) bar('TRIAD', state.triadTimer / PICKUP.triadTime, PALETTE.triad);
    if (state.player.shield > 0) bar('AEGIS', state.player.shield / PICKUP.shieldTime, PALETTE.aegis);
    const dashFrac = state.player.dashCooldown <= 0 ? 1 : 1 - state.player.dashCooldown / PLAYER.dashCooldown;
    bar('DASH', dashFrac, PALETTE.player);
    text('WASD move · Mouse aim · Hold fire · Shift dash · P pause · M mute', FIELD.width - 52, FIELD.height - 56, 14, PALETTE.muted, 'right', 500);
  }

  function panel(width, height) {
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, width, height);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, width, height);
    return { x, y };
  }

  function drawTitle(best) {
    const { y } = panel(700, 430);
    ctx.textBaseline = 'alphabetic';
    text('PRISM DRIFT', FIELD.width / 2, y + 96, 64, PALETTE.player, 'center', 900);
    text('A neon twin-stick arena shooter', FIELD.width / 2, y + 132, 22, PALETTE.muted, 'center', 600);
    const lines = [
      'WASD / Arrows — move        Mouse — aim',
      'Hold mouse or Space — fire        Shift — dash',
      'Chain kills to raise the multiplier. Brush past danger to GRAZE for points.',
      'Motes chase, Weavers swerve, Husks split, Sentinels shoot, Lancers lunge.',
    ];
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 186 + i * 34, 20, PALETTE.text, 'center', 500);
    }
    text(bestLabel(best), FIELD.width / 2, y + 340, 22, PALETTE.rapid, 'center', 700);
    text('Press Enter or click to launch', FIELD.width / 2, y + 386, 24, PALETTE.player, 'center', 800);
  }

  function drawOver(state, best) {
    const { y } = panel(640, 440);
    ctx.textBaseline = 'alphabetic';
    text('GAME OVER', FIELD.width / 2, y + 88, 56, PALETTE.danger, 'center', 900);
    text(finalLabel(state.score), FIELD.width / 2, y + 150, 34, PALETTE.text, 'center', 800);
    text(bestLabel(best), FIELD.width / 2, y + 192, 22, PALETTE.rapid, 'center', 700);
    const acc = state.shots > 0 ? Math.round((state.hits / state.shots) * 100) : 0;
    const mins = Math.floor(state.elapsed / 60);
    const secs = Math.floor(state.elapsed % 60);
    const rows = [
      `Wave reached   ${Math.max(1, state.wave)}`,
      `Kills   ${state.kills}`,
      `Grazes   ${state.grazes}`,
      `Accuracy   ${acc}%`,
      `Time   ${mins}:${String(secs).padStart(2, '0')}`,
    ];
    for (let i = 0; i < rows.length; i += 1) {
      text(rows[i], FIELD.width / 2, y + 238 + i * 32, 22, PALETTE.text, 'center', 600);
    }
    text('Press Enter or click to fly again', FIELD.width / 2, y + 402, 22, PALETTE.player, 'center', 800);
  }

  function drawPaused() {
    const { y } = panel(520, 240);
    ctx.textBaseline = 'alphabetic';
    text('PAUSED', FIELD.width / 2, y + 100, 48, PALETTE.text, 'center', 900);
    text('Press P to resume', FIELD.width / 2, y + 160, 22, PALETTE.muted, 'center', 600);
  }

  /** Paint one frame: backdrop, entities, HUD, then the screen's panel. */
  function draw(state, screen, best) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = state.shake > 0 ? (Math.sin(state.elapsed * 71) * state.shake) : 0;
    const shakeY = state.shake > 0 ? (Math.cos(state.elapsed * 83) * state.shake) : 0;
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawBackdrop(state.elapsed);

    // Pickups (pulsing diamonds with a letter)
    for (const p of state.pickups) {
      if (!p.active) continue;
      const pulse = 1 + Math.sin(state.elapsed * 5 + p.x) * 0.12;
      const blink = p.life < 3 && Math.floor(p.life * 6) % 2 === 0;
      if (blink) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.PI / 4);
      ctx.shadowColor = PICK_COLORS[p.kind];
      ctx.shadowBlur = 14;
      ctx.fillStyle = PICK_COLORS[p.kind];
      const s = PICKUP.radius * pulse;
      ctx.fillRect(-s * 0.72, -s * 0.72, s * 1.44, s * 1.44);
      ctx.restore();
      ctx.textBaseline = 'middle';
      text(PICK_LABELS[p.kind], p.x, p.y + 1, 16, '#10142e', 'center', 900);
    }

    // Bullets (streaks along their velocity) and orbs
    ctx.shadowColor = PALETTE.bullet;
    ctx.shadowBlur = 8;
    ctx.fillStyle = PALETTE.bullet;
    ctx.strokeStyle = PALETTE.bullet;
    ctx.lineWidth = 3;
    for (const b of state.bullets) {
      if (!b.active) continue;
      ctx.beginPath();
      ctx.moveTo(b.x - b.vx * 0.022, b.y - b.vy * 0.022);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(b.x, b.y, PLAYER.bulletRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowColor = PALETTE.orb;
    ctx.fillStyle = PALETTE.orb;
    for (const o of state.orbs) {
      if (!o.active) continue;
      ctx.beginPath();
      ctx.arc(o.x, o.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    for (const e of state.enemies) if (e.active) drawEnemy(e, state.elapsed);
    drawPlayer(state);

    // Particles (kind 15+ are expanding shockwave rings)
    for (const p of state.particles) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      if (p.kind >= 15) {
        const t = 1 - p.life / p.maxLife;
        ctx.strokeStyle = PARTICLE_COLORS[p.kind] || '#ffffff';
        ctx.lineWidth = 2.5 * (1 - t) + 0.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6 + t * 52, 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }
      ctx.fillStyle = PARTICLE_COLORS[p.kind] || '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Score popups
    ctx.textBaseline = 'middle';
    for (const p of state.popups) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.min(1, p.life / 0.5);
      if (p.graze) {
        text(`GRAZE +${p.value}`, p.x, p.y, 15, PALETTE.player, 'center', 800);
      } else {
        text(`+${p.value}`, p.x, p.y, p.mult > 1 ? 20 : 16, p.mult > 1 ? PALETTE.rapid : PALETTE.text, 'center', 800);
      }
    }
    ctx.globalAlpha = 1;

    if (state.flashRed > 0) {
      ctx.fillStyle = `rgba(255, 40, 80, ${Math.min(0.28, state.flashRed * 0.5)})`;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }

    if (screen === SCREEN_TITLE) {
      drawTitle(best);
      return;
    }
    drawHud(state, best);
    if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
