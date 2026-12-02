// Rendering: the starfield, the glowing core, the three-colour prism shield, shards with
// trails, particles, the arcade HUD (score top-centre, lives in the corner, wave number)
// and the title / pause / game-over screens. Everything is drawn from world state and
// world.time only, so a staged frame renders identically every time.

import {
  FIELD, CORE_RADIUS, SHIELD_RADIUS, SEGMENT_SPAN, SEGMENT_PITCH, GAP_HALF,
  COLORS, SHARDS, COMBO_WINDOW, FONT_STACK,
} from './config.js';
import { Rng } from './random.js';
import { segmentCenterAngle } from './world.js';

const TAU = Math.PI * 2;
const CX = FIELD.cx;
const CY = FIELD.cy;

function fmt(n) {
  return n.toLocaleString('en-US');
}

function text(ctx, str, x, y, { size = 20, weight = 700, color = '#ffffff', align = 'center', alpha = 1, spacing = 0, shadow = 0 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${weight} ${size}px ${FONT_STACK}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (spacing) {
    try { ctx.letterSpacing = `${spacing}px`; } catch { /* older canvas: spacing is a nicety */ }
  }
  if (shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = shadow;
    ctx.shadowOffsetY = 2;
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

function outlinedText(ctx, str, x, y, { size = 20, weight = 800, color = '#ffffff', alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${weight} ${size}px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 6);
  ctx.strokeStyle = 'rgba(2,4,12,0.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

/** The static backdrop, painted once: deep-space gradient, nebula wash, stars, guide rings. */
export function makeBackground() {
  const bg = document.createElement('canvas');
  bg.width = FIELD.width;
  bg.height = FIELD.height;
  const ctx = bg.getContext('2d');
  const rng = new Rng(20261201);

  const grad = ctx.createLinearGradient(0, 0, FIELD.width, FIELD.height);
  grad.addColorStop(0, '#05070f');
  grad.addColorStop(0.45, '#0a0f2e');
  grad.addColorStop(1, '#12082b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  const nebulae = [
    [300, 190, 330, 'rgba(34,211,238,0.10)'],
    [1020, 620, 380, 'rgba(255,79,216,0.08)'],
    [950, 150, 260, 'rgba(251,191,36,0.06)'],
    [240, 650, 300, 'rgba(99,102,241,0.10)'],
  ];
  for (const [x, y, r, colour] of nebulae) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, colour);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  for (let i = 0; i < 260; i += 1) {
    const x = rng.range(0, FIELD.width);
    const y = rng.range(0, FIELD.height);
    const r = rng.range(0.6, 2.1);
    ctx.globalAlpha = rng.range(0.25, 0.95);
    ctx.fillStyle = rng.next() < 0.12 ? '#fde68a' : '#e0e7ff';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Faint range rings so shard distances read at a glance.
  ctx.strokeStyle = 'rgba(148,163,255,0.10)';
  ctx.lineWidth = 1;
  for (const r of [170, 250, 340, 440]) {
    ctx.beginPath();
    ctx.arc(CX, CY, r, 0, TAU);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(148,163,255,0.16)';
  ctx.setLineDash([3, 9]);
  ctx.beginPath();
  ctx.arc(CX, CY, SHIELD_RADIUS, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);

  const vig = ctx.createRadialGradient(CX, CY, 320, CX, CY, 820);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  return bg;
}

/** A sparse second star layer that drifts slowly around the core for depth. */
function drawDriftStars(ctx, time) {
  ctx.save();
  ctx.translate(CX, CY);
  ctx.rotate(time * 0.006);
  ctx.fillStyle = '#c7d2fe';
  const rng = new Rng(777);
  for (let i = 0; i < 80; i += 1) {
    const angle = rng.range(0, TAU);
    const r = rng.range(190, 760);
    ctx.globalAlpha = 0.1 + 0.2 * (0.5 + 0.5 * Math.sin(time * 1.3 + i * 1.7));
    ctx.beginPath();
    ctx.arc(Math.cos(angle) * r, Math.sin(angle) * r, rng.range(0.8, 1.9), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawCore(ctx, world) {
  const time = world.time;
  const pulse = 1 + world.corePulse * 0.16 + Math.sin(time * 2.3) * 0.02;
  const r = CORE_RADIUS * pulse;
  const dead = world.over;
  ctx.save();
  ctx.translate(CX, CY);
  if (world.invuln > 0 && !dead) ctx.globalAlpha = Math.sin(time * 34) > 0 ? 0.55 : 1;

  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 3.1);
  glow.addColorStop(0, dead ? 'rgba(120,120,140,0.30)' : 'rgba(253,230,138,0.5)');
  glow.addColorStop(0.4, dead ? 'rgba(90,90,110,0.12)' : 'rgba(251,191,36,0.18)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 3.1, 0, TAU);
  ctx.fill();

  const body = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  if (dead) {
    body.addColorStop(0, '#6b7280');
    body.addColorStop(1, '#1f2430');
  } else {
    body.addColorStop(0, '#fffbeb');
    body.addColorStop(0.45, '#fde68a');
    body.addColorStop(1, '#d97706');
  }
  ctx.fillStyle = body;
  ctx.shadowColor = dead ? 'transparent' : 'rgba(251,191,36,0.8)';
  ctx.shadowBlur = dead ? 0 : 26;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;

  // Rotating prism heart.
  ctx.rotate(time * 0.7);
  ctx.strokeStyle = dead ? 'rgba(200,200,210,0.35)' : 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * TAU - Math.PI / 2;
    const px = Math.cos(a) * r * 0.52;
    const py = Math.sin(a) * r * 0.52;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = dead ? '#9ca3af' : '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.16, 0, TAU);
  ctx.fill();

  // Damage cracks as lives fall.
  const cracks = dead ? 5 : world.lives <= 1 ? 4 : world.lives === 2 ? 2 : 0;
  if (cracks > 0) {
    ctx.rotate(-time * 0.7);
    ctx.strokeStyle = 'rgba(30,20,8,0.75)';
    ctx.lineWidth = 2;
    const rng = new Rng(4242);
    for (let i = 0; i < cracks; i += 1) {
      const a = rng.range(0, TAU);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25);
      ctx.lineTo(Math.cos(a + 0.35) * r * 0.6, Math.sin(a + 0.35) * r * 0.6);
      ctx.lineTo(Math.cos(a + 0.15) * r * 0.95, Math.sin(a + 0.15) * r * 0.95);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawShield(ctx, world) {
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i += 1) {
    const col = COLORS[i];
    const centre = segmentCenterAngle(world.rot, i);
    const a0 = centre - SEGMENT_SPAN / 2;
    const a1 = centre + SEGMENT_SPAN / 2;
    // Halo pass, body pass, hot core line.
    ctx.strokeStyle = col.main;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 44;
    ctx.beginPath(); ctx.arc(CX, CY, SHIELD_RADIUS, a0, a1); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 26;
    ctx.shadowColor = col.main;
    ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.arc(CX, CY, SHIELD_RADIUS, a0, a1); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = col.bright;
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(CX, CY, SHIELD_RADIUS, a0 + 0.03, a1 - 0.03); ctx.stroke();
    const flash = world.segmentFlash[i];
    if (flash > 0) {
      ctx.globalAlpha = flash * 0.8;
      ctx.strokeStyle = world.segmentFlashKind[i] === 'deflect' ? '#fecaca' : '#ffffff';
      ctx.lineWidth = 30;
      ctx.beginPath(); ctx.arc(CX, CY, SHIELD_RADIUS, a0, a1); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  // Gap markers: small hollow diamonds so the danger lanes read instantly.
  for (let i = 0; i < 3; i += 1) {
    const gapAngle = world.rot + i * SEGMENT_PITCH + SEGMENT_PITCH - GAP_HALF;
    const x = CX + Math.cos(gapAngle) * SHIELD_RADIUS;
    const y = CY + Math.sin(gapAngle) * SHIELD_RADIUS;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(gapAngle + Math.PI / 4);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-4.5, -4.5, 9, 9);
    ctx.restore();
  }
  ctx.restore();
}

function shardPath(ctx, kind, r) {
  ctx.beginPath();
  if (kind === 'heavy') {
    ctx.arc(0, 0, r, 0, TAU);
    return;
  }
  if (kind === 'splitter') {
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * TAU;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    return;
  }
  const len = kind === 'speeder' ? 1.5 : kind === 'mini' ? 1.25 : 1.35;
  const wid = kind === 'speeder' ? 0.42 : 0.55;
  ctx.moveTo(r * len, 0);
  ctx.lineTo(-r * 0.75, r * wid);
  ctx.lineTo(-r * 0.35, 0);
  ctx.lineTo(-r * 0.75, -r * wid);
  ctx.closePath();
}

function drawShard(ctx, world, shard) {
  const col = COLORS[shard.color];
  const spec = SHARDS[shard.kind];
  const r = spec.radius;
  // Trail.
  if (shard.trail.length > 1) {
    ctx.save();
    ctx.strokeStyle = col.main;
    ctx.lineCap = 'round';
    for (let i = 1; i < shard.trail.length; i += 1) {
      ctx.globalAlpha = 0.3 * (1 - i / shard.trail.length);
      ctx.lineWidth = Math.max(1, r * 0.55 * (1 - i / shard.trail.length));
      ctx.beginPath();
      ctx.moveTo(shard.trail[i - 1].x, shard.trail[i - 1].y);
      ctx.lineTo(shard.trail[i].x, shard.trail[i].y);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.save();
  ctx.translate(shard.x, shard.y);
  ctx.rotate(shard.effAngle + Math.PI); // nose toward the core
  ctx.shadowColor = col.main;
  ctx.shadowBlur = 15;
  shardPath(ctx, shard.kind, r);
  const fill = ctx.createLinearGradient(-r, 0, r * 1.4, 0);
  fill.addColorStop(0, col.deep);
  fill.addColorStop(0.55, col.main);
  fill.addColorStop(1, col.bright);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = col.bright;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  if (shard.kind === 'heavy') {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, TAU); ctx.fill();
    // Hit-point pips.
    for (let i = 0; i < shard.hp; i += 1) {
      ctx.fillStyle = col.bright;
      ctx.beginPath();
      ctx.arc((i - (shard.hp - 1) / 2) * 11, -r - 9, 3.4, 0, TAU);
      ctx.fill();
    }
    if (shard.hp === 1) {
      ctx.strokeStyle = 'rgba(20,10,4,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.4);
      ctx.lineTo(0, 0);
      ctx.lineTo(r * 0.45, r * 0.5);
      ctx.stroke();
    }
  } else if (shard.kind === 'splitter') {
    ctx.fillStyle = col.bright;
    ctx.beginPath(); ctx.arc(-3, -3, 2.6, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(-3, 3.4, 2.6, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(20,10,4,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(r * 0.7, 0); ctx.lineTo(-r * 0.5, 0); ctx.stroke();
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(r * 0.25, 0, Math.max(2, r * 0.17), 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/** Edge warning triangles for shards still outside the field. */
function drawTelegraphs(ctx, world) {
  for (const shard of world.shards) {
    if (shard.x >= -10 && shard.x <= FIELD.width + 10 && shard.y >= -10 && shard.y <= FIELD.height + 10) continue;
    const col = COLORS[shard.color];
    const x = Math.max(16, Math.min(FIELD.width - 16, shard.x));
    const y = Math.max(16, Math.min(FIELD.height - 16, shard.y));
    const pulse = 0.55 + 0.45 * Math.sin(world.time * 9 + shard.phase);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(shard.effAngle + Math.PI);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = col.main;
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-7, 7);
    ctx.lineTo(-7, -7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawParticles(ctx, world) {
  const p = world.particles;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of p.sparks) {
    const k = 1 - s.life / s.ttl;
    ctx.globalAlpha = k * 0.9;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size * (0.4 + 0.6 * k), 0, TAU);
    ctx.fill();
  }
  for (const ring of p.rings) {
    const k = ring.life / ring.ttl;
    const ease = 1 - Math.pow(1 - k, 3);
    ctx.globalAlpha = (1 - k) * 0.85;
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = Math.max(1, ring.width * (1 - k * 0.6));
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, Math.max(1, ring.maxRadius * ease), 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
  for (const popup of p.popups) {
    const k = popup.life / popup.ttl;
    const alpha = k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;
    outlinedText(ctx, popup.text, popup.x, popup.y, { size: popup.size, color: popup.color, alpha });
  }
}

function drawNovaWave(ctx, world) {
  if (!world.nova.active) return;
  const r = world.nova.r;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(CX, CY, r, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(34,211,238,0.55)';
  ctx.lineWidth = 16;
  ctx.beginPath(); ctx.arc(CX, CY, Math.max(1, r - 10), 0, TAU); ctx.stroke();
  ctx.fillStyle = 'rgba(165,243,252,0.07)';
  ctx.beginPath(); ctx.arc(CX, CY, r, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawLifePips(ctx, world) {
  const x0 = FIELD.width - 36;
  const y = 58;
  text(ctx, 'LIVES', x0, 30, { size: 14, weight: 800, color: '#a5b4fc', align: 'right', spacing: 3 });
  for (let i = 0; i < 5; i += 1) {
    const x = x0 - i * 30;
    const alive = i < world.lives;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    if (alive) {
      ctx.shadowColor = 'rgba(251,191,36,0.85)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-8, -8, 16, 16);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-3.5, -3.5, 7, 7);
    } else {
      ctx.strokeStyle = 'rgba(165,180,252,0.4)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-8, -8, 16, 16);
    }
    ctx.restore();
  }
}

function drawHud(ctx, world, view) {
  // Score, top-centre.
  text(ctx, 'SCORE', CX, 26, { size: 14, weight: 800, color: '#a5b4fc', spacing: 4 });
  text(ctx, fmt(world.score), CX, 58, { size: 44, weight: 900, color: '#ffffff', shadow: 6 });
  // Combo multiplier + timer bar under the score.
  if (world.combo > 0) {
    const mult = world.multiplier;
    text(ctx, `×${mult}`, CX - 74, 94, { size: 24, weight: 900, color: mult >= 4 ? '#fbbf24' : '#67e8f9', shadow: 4 });
    text(ctx, `COMBO ${world.combo}`, CX + 16, 94, { size: 16, weight: 800, color: '#e0e7ff', align: 'left', spacing: 1 });
    const w = 190;
    const frac = Math.max(0, Math.min(1, world.comboTimer / COMBO_WINDOW));
    ctx.fillStyle = 'rgba(148,163,255,0.25)';
    ctx.fillRect(CX - w / 2, 108, w, 5);
    ctx.fillStyle = mult >= 4 ? '#fbbf24' : '#22d3ee';
    ctx.fillRect(CX - w / 2, 108, w * frac, 5);
  }
  // Wave + best, top-left.
  text(ctx, `WAVE ${world.wave}`, 30, 40, { size: 32, weight: 900, color: '#ffffff', align: 'left', shadow: 5 });
  text(ctx, `BEST ${fmt(Math.max(view.best, world.score))}`, 30, 70, { size: 15, weight: 700, color: '#a5b4fc', align: 'left', spacing: 1 });
  drawLifePips(ctx, world);

  // Nova charge, bottom-centre.
  const bw = 340;
  const bx = CX - bw / 2;
  const by = FIELD.height - 46;
  const ready = world.charge >= 1;
  const pulse = ready ? 0.6 + 0.4 * Math.sin(world.time * 8) : 1;
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.fillStyle = 'rgba(10,14,34,0.78)';
  ctx.strokeStyle = ready ? '#ffffff' : 'rgba(148,163,255,0.5)';
  ctx.lineWidth = ready ? 2.4 : 1.4;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, 22, 11);
  ctx.fill();
  ctx.stroke();
  if (world.charge > 0) {
    const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    g.addColorStop(0, '#22d3ee');
    g.addColorStop(0.6, '#a5f3fc');
    g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(bx + 3, by + 3, Math.max(8, (bw - 6) * world.charge), 16, 8);
    ctx.fill();
  }
  ctx.restore();
  outlinedText(ctx, ready ? 'NOVA READY — SPACE / CLICK' : 'NOVA CHARGING', CX, by + 11, {
    size: 13, color: ready ? '#ffffff' : '#e0e7ff',
  });

  text(ctx, 'MOUSE / ←→ ROTATE · SPACE NOVA · P PAUSE · R RESTART', 30, FIELD.height - 24, {
    size: 13, weight: 600, color: '#94a3c8', align: 'left', alpha: 0.75,
  });
  text(ctx, view.muted ? 'M SOUND OFF' : 'M SOUND ON', FIELD.width - 30, FIELD.height - 24, {
    size: 13, weight: 600, color: '#94a3c8', align: 'right', alpha: 0.75,
  });
}

function drawBanner(ctx, world) {
  const b = world.banner;
  if (!b || !b.title || b.ttl <= 0) return;
  const k = b.t / b.ttl;
  if (k >= 1) return;
  const alpha = Math.max(0, Math.min(1, k < 0.18 ? k / 0.18 : k > 0.78 ? (1 - k) / 0.22 : 1));
  const scale = 0.92 + 0.08 * Math.min(1, k / 0.18);
  ctx.save();
  ctx.translate(CX, 210);
  ctx.scale(scale, scale);
  outlinedText(ctx, b.title, 0, 0, { size: 62, weight: 900, color: '#ffffff', alpha });
  if (b.sub) {
    text(ctx, b.sub, 0, 48, { size: 19, weight: 800, color: '#fde68a', alpha, spacing: 3, shadow: 4 });
  }
  ctx.restore();
}

function drawBreachBanner(ctx, world) {
  const b = world.breachBanner;
  if (!b) return;
  const k = b.t / b.ttl;
  if (k >= 1) return;
  const alpha = Math.max(0, Math.min(1, k < 0.12 ? k / 0.12 : k > 0.75 ? (1 - k) / 0.25 : 1));
  outlinedText(ctx, b.title, CX, 168, { size: 40, weight: 900, color: '#f87171', alpha });
  text(ctx, b.sub, CX, 200, { size: 16, weight: 800, color: '#fecaca', alpha, spacing: 2, shadow: 4 });
}

function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,9,24,0.82)';
  ctx.strokeStyle = 'rgba(148,163,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function legendShard(ctx, x, y, colorIndex, kind = 'dart') {
  const col = COLORS[colorIndex];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI);
  ctx.shadowColor = col.main;
  ctx.shadowBlur = 10;
  shardPath(ctx, kind, 13);
  ctx.fillStyle = col.main;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(3, 0, 2.4, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawTitle(ctx, world, view) {
  ctx.fillStyle = 'rgba(4,6,16,0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  const grad = ctx.createLinearGradient(CX - 330, 0, CX + 330, 0);
  grad.addColorStop(0, '#22d3ee');
  grad.addColorStop(0.5, '#ff4fd8');
  grad.addColorStop(1, '#fbbf24');
  ctx.save();
  ctx.font = `900 92px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(255,79,216,0.55)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = grad;
  ctx.fillText('PRISM AEGIS', CX, 128);
  ctx.restore();
  text(ctx, 'SHIELD THE CORE · MATCH THE COLOURS', CX, 186, { size: 19, weight: 800, color: '#e0e7ff', spacing: 4, shadow: 4 });

  const px = CX - 350;
  const py = 224;
  panel(ctx, px, py, 700, 252);
  const rows = [
    [0, 'Rotate the shield so the matching colour meets each shard.'],
    [1, 'Wrong colour deflects it — your combo dies, the core survives.'],
    [2, 'A shard through a gap breaches the core. Three breaches end the run.'],
  ];
  rows.forEach(([ci, line], i) => {
    legendShard(ctx, px + 52, py + 46 + i * 52, ci);
    text(ctx, line, px + 92, py + 46 + i * 52, { size: 18.5, weight: 600, color: '#eef2ff', align: 'left' });
  });
  text(ctx, 'Absorbs charge the NOVA. Absorb at a segment edge for a CLOSE CALL ×3.', px + 52, py + 208, {
    size: 17, weight: 700, color: '#fde68a', align: 'left',
  });
  text(ctx, 'MOUSE or ←/→ rotate · SPACE / CLICK nova · P pause · R restart · M mute', px + 52, py + 238, {
    size: 14.5, weight: 600, color: '#a5b4fc', align: 'left',
  });

  if (view.best > 0) {
    text(ctx, `BEST ${fmt(view.best)}`, CX, 512, { size: 19, weight: 800, color: '#fde68a', spacing: 2, shadow: 4 });
  }
  const blink = Math.sin(world.time * 3.4) > -0.25;
  if (blink) {
    outlinedText(ctx, 'PRESS ENTER OR CLICK TO START', CX, 556, { size: 27, weight: 900, color: '#ffffff' });
  }
  text(ctx, 'Survive the waves. Every 5,000 points earns a life.', CX, 596, { size: 15, weight: 600, color: '#94a3c8' });
}

function drawGameOver(ctx, world, view) {
  ctx.fillStyle = 'rgba(8,4,12,0.74)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  outlinedText(ctx, 'CORE DESTROYED', CX, 128, { size: 64, weight: 900, color: '#f87171' });
  text(ctx, 'FINAL SCORE', CX, 196, { size: 16, weight: 800, color: '#a5b4fc', spacing: 5 });
  text(ctx, fmt(world.score), CX, 244, { size: 76, weight: 900, color: '#ffffff', shadow: 8 });
  if (view.newBest) {
    const pulse = 0.65 + 0.35 * Math.sin(world.time * 6);
    text(ctx, '★ NEW BEST ★', CX, 296, { size: 22, weight: 900, color: '#fbbf24', alpha: pulse, spacing: 2, shadow: 6 });
  } else {
    text(ctx, `BEST ${fmt(view.best)}`, CX, 296, { size: 18, weight: 800, color: '#fde68a', spacing: 2 });
  }

  const stats = [
    ['WAVE REACHED', String(world.wave)],
    ['SHARDS ABSORBED', String(world.stats.absorbed)],
    ['MAX COMBO', String(world.stats.maxCombo)],
    ['CLOSE CALLS', String(world.stats.closeCalls)],
    ['NOVAS FIRED', String(world.stats.novas)],
  ];
  const px = CX - 280;
  const py = 330;
  panel(ctx, px, py, 560, 196);
  stats.forEach(([label, value], i) => {
    const y = py + 34 + i * 34;
    text(ctx, label, px + 36, y, { size: 15, weight: 700, color: '#a5b4fc', align: 'left', spacing: 1 });
    text(ctx, value, px + 524, y, { size: 19, weight: 900, color: '#ffffff', align: 'right' });
  });
  if (world.lastBreach) {
    text(ctx, `FINAL BLOW: ${world.lastBreach.color} ${world.lastBreach.kind}`, CX, 556, {
      size: 16, weight: 800, color: '#fecaca', spacing: 1,
    });
  }
  const blink = Math.sin(world.time * 3.4) > -0.25;
  if (blink) {
    outlinedText(ctx, 'PRESS R FOR INSTANT RETRY', CX, 600, { size: 26, weight: 900, color: '#ffffff' });
  }
  text(ctx, 'ESC FOR TITLE', CX, 634, { size: 14, weight: 700, color: '#94a3c8', spacing: 2 });
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(4,6,16,0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  outlinedText(ctx, 'PAUSED', CX, CY - 30, { size: 56, weight: 900, color: '#ffffff' });
  text(ctx, 'P OR ESC TO RESUME · R TO RESTART', CX, CY + 26, { size: 17, weight: 700, color: '#c7d2fe', spacing: 2 });
}

/**
 * Draw one frame. `view` carries the screen state: { screen, best, muted, newBest }.
 * Screens: 'title' | 'play' | 'pause' | 'over'.
 */
export function draw(ctx, background, world, view) {
  ctx.save();
  if (world.shake > 0) {
    const s = world.shake;
    ctx.translate(Math.sin(world.time * 91) * s * 7, Math.cos(world.time * 79) * s * 6);
  }
  ctx.drawImage(background, 0, 0);
  drawDriftStars(ctx, world.time);
  drawTelegraphs(ctx, world);
  for (const shard of world.shards) drawShard(ctx, world, shard);
  drawShield(ctx, world);
  drawCore(ctx, world);
  drawNovaWave(ctx, world);
  drawParticles(ctx, world);
  ctx.restore();

  if (view.screen === 'title') {
    drawTitle(ctx, world, view);
    return;
  }
  drawHud(ctx, world, view);
  if (view.screen !== 'over') {
    drawBanner(ctx, world);
    drawBreachBanner(ctx, world);
  }
  if (view.screen === 'pause') drawPause(ctx);
  if (view.screen === 'over') drawGameOver(ctx, world, view);
}
