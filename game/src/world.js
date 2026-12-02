// The simulation: shards fall toward the core, the prism shield rotates to meet them,
// matching colours are absorbed for score and combo, wrong colours deflect, gaps breach.
// Pure fixed-step logic with a seeded RNG — no DOM, no audio — so staged screenshots
// and the title attract mode can drive it exactly like a player.

import {
  FIELD, CORE_RADIUS, SHIELD_RADIUS, SEGMENT_PITCH, GAP_HALF, CLOSE_CALL_EDGE,
  SPAWN_RADIUS, BOUNCE_RADIUS, COLORS, SHARDS, START_LIVES, MAX_LIVES,
  EXTRA_LIFE_EVERY, COMBO_WINDOW, COMBO_PER_STEP, MAX_MULTIPLIER,
  CLOSE_CALL_MULTIPLIER, NOVA_CHARGE_PER_ABSORB, NOVA_CHARGE_PER_DEFLECT,
  NOVA_POINTS, WAVE_CLEAR_BONUS, BREACH_CLEAR_RADIUS, INVULNERABLE_SECONDS,
  baseSpeed, waveShardCount, shardMix,
} from './config.js';
import { Rng, wrapAngle, turnToward } from './random.js';
import { Particles } from './particles.js';

const TAU = Math.PI * 2;

/** Centre angle of shield segment `index` for a given shield rotation. */
export function segmentCenterAngle(rot, index) {
  return rot + index * SEGMENT_PITCH + SEGMENT_PITCH / 2;
}

/** Which segment covers `angle` at rotation `rot`, or -1 when the angle falls in a gap. */
export function segmentAt(rot, angle) {
  const local = wrapAngle(angle - rot);
  const index = Math.floor(local / SEGMENT_PITCH);
  const within = local - index * SEGMENT_PITCH;
  if (within < GAP_HALF || within > SEGMENT_PITCH - GAP_HALF) return -1;
  return index;
}

const WAVE_FLAVOUR = {
  2: 'SPEEDERS INBOUND',
  3: 'SPLITTERS INBOUND',
  4: 'WEAVERS INBOUND',
  5: 'HEAVY ORBS INBOUND',
};

export class World {
  constructor(seed) {
    this.particles = new Particles(new Rng(seed ^ 0x9e3779b9));
    this.reset(seed);
  }

  reset(seed) {
    this.rng = new Rng(seed);
    this.particles.clear();
    this.time = 0;
    this.score = 0;
    this.lives = START_LIVES;
    this.nextLifeAt = EXTRA_LIFE_EVERY;
    this.wave = 1;
    this.waveState = 'banner';
    this.bannerT = 1.4;
    this.banner = { title: 'WAVE 1', sub: 'MATCH THE COLOURS', t: 0, ttl: 1.4 };
    this.breachBanner = null;
    this.queue = [];
    this.waveTime = 0;
    this.shards = [];
    this.rot = -Math.PI / 2 - SEGMENT_PITCH / 2;
    this.segmentFlash = [0, 0, 0];
    this.segmentFlashKind = [null, null, null];
    this.combo = 0;
    this.comboTimer = 0;
    this.charge = 0;
    this.nova = { active: false, r: 0 };
    this.invuln = 0;
    this.corePulse = 0;
    this.shake = 0;
    this.over = false;
    this.attract = false;
    this.lastBreach = null;
    this.stats = { absorbed: 0, deflected: 0, breaches: 0, maxCombo: 0, closeCalls: 0, novas: 0 };
    this.events = [];
  }

  /** Title-screen demo: same rules, but breaches cost nothing and waves stay gentle. */
  resetAttract(seed) {
    this.reset(seed);
    this.attract = true;
    this.bannerT = 0.4;
    this.banner = { title: '', sub: '', t: 0, ttl: 0.4 };
  }

  get multiplier() {
    return 1 + Math.min(MAX_MULTIPLIER - 1, Math.floor(this.combo / COMBO_PER_STEP));
  }

  emit(kind, data = {}) {
    this.events.push({ kind, ...data });
  }

  // ---- wave construction -------------------------------------------------

  buildWave(wave) {
    const rng = this.rng;
    const mix = shardMix(wave);
    const events = [];
    let remaining = waveShardCount(wave);
    let cursor = 0.55;
    const gapScale = wave % 5 === 0 ? 0.8 : 1;
    const push = (delay, angle, kind, color) => {
      events.push({ delay, angle: wrapAngle(angle), kind, color });
      remaining -= 1;
    };
    const pickKind = () => rng.weighted(mix);
    while (remaining > 0) {
      const roll = rng.next();
      if (wave <= 1 || roll < 0.34) {
        // Stream: a loose file of shards drifting around one bearing.
        const n = Math.min(remaining, 4 + rng.int(4));
        let angle = rng.range(0, TAU);
        for (let i = 0; i < n; i += 1) {
          push(cursor, angle, pickKind(), rng.int(3));
          cursor += rng.range(0.8, 1.05) * gapScale;
          angle += rng.range(-0.55, 0.55);
        }
      } else if (roll < 0.54) {
        // Pincer: pairs arriving from opposite sides at once.
        const pairs = Math.min(Math.ceil(remaining / 2), 2 + rng.int(2));
        let angle = rng.range(0, TAU);
        for (let i = 0; i < pairs && remaining > 0; i += 1) {
          push(cursor, angle, pickKind(), rng.int(3));
          if (remaining > 0) push(cursor, angle + Math.PI + rng.range(-0.2, 0.2), pickKind(), rng.int(3));
          cursor += 1.55 * gapScale;
          angle += rng.range(0.5, 1.1);
        }
      } else if (roll < 0.74) {
        // Spiral: bearings marching around the core.
        const n = Math.min(remaining, 6 + rng.int(4));
        let angle = rng.range(0, TAU);
        const step = rng.range(0.55, 0.85) * (rng.next() < 0.5 ? -1 : 1);
        for (let i = 0; i < n; i += 1) {
          push(cursor, angle, pickKind(), rng.int(3));
          cursor += 0.5 * gapScale;
          angle += step;
        }
      } else if (roll < 0.88) {
        // Rush: one colour, fast, from one quarter — free combo if you are already turned.
        const n = Math.min(remaining, 4 + rng.int(2));
        const color = rng.int(3);
        const angle = rng.range(0, TAU);
        for (let i = 0; i < n; i += 1) {
          push(cursor, angle + rng.range(-0.3, 0.3), pickKind(), color);
          cursor += 0.45 * gapScale;
        }
      } else {
        // Burst: a ring of shards arriving together.
        const n = Math.min(remaining, 5 + rng.int(3));
        const base = rng.range(0, TAU);
        for (let i = 0; i < n; i += 1) {
          push(cursor, base + (i / n) * TAU + rng.range(-0.15, 0.15), pickKind(), rng.int(3));
        }
        cursor += 1.1 * gapScale;
      }
      cursor += rng.range(0.7, 1.2) * gapScale;
    }
    events.sort((a, b) => a.delay - b.delay);
    return events;
  }

  spawnShard(angle, kind, color, radius = SPAWN_RADIUS, speedScale = 1) {
    const spec = SHARDS[kind];
    const shard = {
      angle,
      r: radius,
      prevR: radius,
      kind,
      color,
      hp: spec.hp,
      speed: baseSpeed(this.wave) * spec.speed * speedScale * this.rng.range(0.94, 1.06),
      phase: this.rng.range(0, TAU),
      passed: false,
      dead: false,
      x: FIELD.cx + Math.cos(angle) * radius,
      y: FIELD.cy + Math.sin(angle) * radius,
      effAngle: angle,
      effR: radius,
      trail: [],
      born: this.time,
    };
    this.shards.push(shard);
    return shard;
  }

  // ---- scoring helpers ---------------------------------------------------

  addScore(points) {
    this.score += points;
    while (this.score >= this.nextLifeAt) {
      this.nextLifeAt += EXTRA_LIFE_EVERY;
      if (this.lives < MAX_LIVES && !this.attract) {
        this.lives += 1;
        this.emit('life');
        this.particles.popup(FIELD.cx, FIELD.cy - 170, '+1 LIFE', '#ffffff', 30);
        this.particles.ring(FIELD.cx, FIELD.cy, '#ffffff', 150, 3, 0.6);
      }
    }
  }

  flashSegment(index, kind) {
    this.segmentFlash[index] = 1;
    this.segmentFlashKind[index] = kind;
  }

  // ---- shard resolution --------------------------------------------------

  resolveCrossing(shard) {
    const local = wrapAngle(shard.effAngle - this.rot);
    const seg = Math.floor(local / SEGMENT_PITCH);
    const within = local - seg * SEGMENT_PITCH;
    if (within < GAP_HALF || within > SEGMENT_PITCH - GAP_HALF) {
      shard.passed = true; // slipped through a gap: the core is next
      return;
    }
    const edgeDist = Math.min(within - GAP_HALF, SEGMENT_PITCH - GAP_HALF - within);
    const closeCall = edgeDist < CLOSE_CALL_EDGE;
    const spec = SHARDS[shard.kind];
    const col = COLORS[shard.color];

    if (shard.color === seg) {
      // Absorb: matching colour.
      this.flashSegment(seg, 'absorb');
      if (shard.kind === 'heavy' && shard.hp > 1) {
        shard.hp -= 1;
        shard.r = BOUNCE_RADIUS;
        shard.prevR = BOUNCE_RADIUS;
        shard.speed *= 0.94;
        this.particles.burst(shard.x, shard.y, col.main, 14, 260, shard.effAngle, 1.6);
        this.particles.popup(shard.x, shard.y - 18, 'CRACKED!', col.bright, 19);
        this.emit('crack');
        return;
      }
      shard.dead = true;
      const points = spec.points * this.multiplier * (closeCall ? CLOSE_CALL_MULTIPLIER : 1);
      this.combo += 1;
      this.comboTimer = COMBO_WINDOW;
      this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
      this.stats.absorbed += 1;
      this.charge = Math.min(1, this.charge + NOVA_CHARGE_PER_ABSORB);
      this.corePulse = Math.min(1, this.corePulse + 0.35);
      this.addScore(points);
      this.particles.burst(shard.x, shard.y, col.main, 18, 320, shard.effAngle + Math.PI, 2.2);
      this.particles.burst(shard.x, shard.y, col.bright, 6, 180, 0, TAU);
      this.particles.popup(shard.x, shard.y - 16, `+${points}`, col.bright, closeCall ? 26 : 20);
      if (closeCall) {
        this.stats.closeCalls += 1;
        this.particles.popup(shard.x, shard.y - 42, 'CLOSE CALL ×3', '#ffffff', 17);
        this.emit('closeCall');
      }
      this.emit('absorb', { combo: this.combo });
      return;
    }

    // Deflect: wrong colour. Combo dies; heavy orbs bounce back for another approach.
    this.flashSegment(seg, 'deflect');
    this.combo = 0;
    this.comboTimer = 0;
    this.stats.deflected += 1;
    this.charge = Math.min(1, this.charge + NOVA_CHARGE_PER_DEFLECT);
    if (shard.kind === 'heavy') {
      shard.r = BOUNCE_RADIUS;
      shard.prevR = BOUNCE_RADIUS;
      shard.speed *= 0.9;
      this.particles.burst(shard.x, shard.y, '#e5e7eb', 12, 240, shard.effAngle, 1.4);
      this.particles.popup(shard.x, shard.y - 20, 'WRONG COLOUR', '#fca5a5', 16);
      this.emit('clank');
      return;
    }
    shard.dead = true;
    this.particles.burst(shard.x, shard.y, '#e5e7eb', 12, 280, shard.effAngle, 1.8);
    this.particles.popup(shard.x, shard.y - 16, 'DEFLECTED', '#d1d5db', 15);
    if (shard.kind === 'splitter') {
      this.spawnShard(shard.angle - 0.34, 'mini', shard.color, 178, 1.05);
      this.spawnShard(shard.angle + 0.34, 'mini', shard.color, 178, 1.05);
      this.emit('split');
    }
    this.emit('deflect');
  }

  breach(shard) {
    shard.dead = true;
    const col = COLORS[shard.color];
    this.particles.burst(shard.x, shard.y, col.main, 30, 420, 0, TAU);
    this.particles.burst(FIELD.cx, FIELD.cy, '#ffffff', 22, 300, 0, TAU);
    this.particles.ring(FIELD.cx, FIELD.cy, col.main, 190, 5, 0.55);
    if (this.invuln > 0 || this.attract) return;
    this.lives -= 1;
    this.stats.breaches += 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.invuln = INVULNERABLE_SECONDS;
    this.shake = 1;
    this.lastBreach = { color: col.name, kind: SHARDS[shard.kind].label };
    this.breachBanner = {
      title: 'CORE BREACH',
      sub: `${col.name} ${SHARDS[shard.kind].label} SLIPPED THROUGH A GAP`,
      t: 0,
      ttl: 1.5,
    };
    for (const other of this.shards) {
      if (!other.dead && other.effR < BREACH_CLEAR_RADIUS) {
        other.dead = true;
        this.particles.burst(other.x, other.y, COLORS[other.color].main, 8, 220, 0, TAU);
      }
    }
    this.emit('breach');
    if (this.lives <= 0) {
      this.over = true;
      this.breachBanner = null;
      this.emit('over');
      this.particles.ring(FIELD.cx, FIELD.cy, '#ffffff', 520, 8, 0.9);
      this.particles.burst(FIELD.cx, FIELD.cy, '#fde68a', 70, 520, 0, TAU);
    }
  }

  triggerNova() {
    if (this.charge < 1 || this.nova.active || this.over) return false;
    this.charge = 0;
    this.nova.active = true;
    this.nova.r = CORE_RADIUS;
    this.stats.novas += 1;
    this.particles.ring(FIELD.cx, FIELD.cy, '#ffffff', 760, 7, 0.8);
    this.emit('nova');
    return true;
  }

  // ---- main step ---------------------------------------------------------

  step(dt, input) {
    this.events.length = 0;
    this.time += dt;

    // Shield rotation: absolute target (autopilot), pointer delta, or held keys.
    if (input.targetRot !== null && input.targetRot !== undefined) {
      this.rot = turnToward(this.rot, input.targetRot, (input.maxTurn ?? 16) * dt);
    } else {
      if (input.rotDelta) this.rot = wrapAngle(this.rot + input.rotDelta);
      if (input.rotDir) this.rot = wrapAngle(this.rot + input.rotDir * 3.9 * dt);
    }

    if (input.nova) this.triggerNova();

    // Wave flow.
    if (this.waveState === 'banner') {
      this.bannerT -= dt;
      this.banner.t += dt;
      if (this.bannerT <= 0) {
        this.waveState = 'active';
        this.banner = { title: '', sub: '', t: 0, ttl: 0 };
        this.waveTime = 0;
        this.queue = this.buildWave(this.wave);
        this.emit('wave', { wave: this.wave });
      }
    } else {
      this.waveTime += dt;
      while (this.queue.length > 0 && this.queue[0].delay <= this.waveTime) {
        const ev = this.queue.shift();
        this.spawnShard(ev.angle, ev.kind, ev.color);
      }
      if (this.queue.length === 0 && this.shards.length === 0 && !this.over) {
        const bonus = WAVE_CLEAR_BONUS * this.wave;
        if (!this.attract) {
          this.addScore(bonus);
          this.particles.popup(FIELD.cx, FIELD.cy - 190, `WAVE CLEAR +${bonus}`, '#ffffff', 26);
          this.emit('waveclear', { wave: this.wave });
        }
        this.wave = this.attract && this.wave >= 3 ? 1 : this.wave + 1;
        this.waveState = 'banner';
        this.bannerT = 1.7;
        const surge = this.wave % 5 === 0;
        this.banner = {
          title: `WAVE ${this.wave}`,
          sub: surge ? 'SURGE — FASTER SHARDS' : (WAVE_FLAVOUR[this.wave] ?? ''),
          t: 0,
          ttl: 1.7,
        };
      }
    }

    // Nova shockwave.
    if (this.nova.active) {
      this.nova.r += 980 * dt;
      for (const shard of this.shards) {
        if (!shard.dead && shard.effR <= this.nova.r) {
          shard.dead = true;
          this.addScore(NOVA_POINTS);
          this.particles.burst(shard.x, shard.y, COLORS[shard.color].main, 10, 260, 0, TAU);
        }
      }
      if (this.nova.r > 800) this.nova.active = false;
    }

    // Shards.
    for (const shard of this.shards) {
      if (shard.dead) continue;
      shard.prevR = shard.effR;
      shard.r -= shard.speed * dt;
      let x = FIELD.cx + Math.cos(shard.angle) * shard.r;
      let y = FIELD.cy + Math.sin(shard.angle) * shard.r;
      if (shard.kind === 'weaver') {
        const amp = 36 * Math.max(0, Math.min(1, (shard.r - SHIELD_RADIUS) / 170));
        const off = Math.sin(this.time * 2.6 + shard.phase) * amp;
        x += -Math.sin(shard.angle) * off;
        y += Math.cos(shard.angle) * off;
      }
      shard.x = x;
      shard.y = y;
      shard.effAngle = Math.atan2(y - FIELD.cy, x - FIELD.cx);
      shard.effR = Math.hypot(x - FIELD.cx, y - FIELD.cy);
      shard.trail.unshift({ x, y });
      if (shard.trail.length > 9) shard.trail.pop();

      if (!shard.passed && shard.prevR > SHIELD_RADIUS && shard.effR <= SHIELD_RADIUS) {
        this.resolveCrossing(shard);
        if (shard.dead) continue;
        // A bounce rewrote r; refresh the derived position so the frame agrees.
        shard.x = FIELD.cx + Math.cos(shard.angle) * shard.r;
        shard.y = FIELD.cy + Math.sin(shard.angle) * shard.r;
        shard.effAngle = shard.angle;
        shard.effR = shard.r;
        shard.trail.length = 0;
      }
      if (!shard.dead && shard.effR <= CORE_RADIUS + SHARDS[shard.kind].radius * 0.72) {
        this.breach(shard);
      }
    }
    this.shards = this.shards.filter((s) => !s.dead);

    // Timers and decay.
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.invuln > 0) this.invuln -= dt;
    this.corePulse = Math.max(0, this.corePulse - dt * 2.4);
    this.shake = Math.max(0, this.shake - dt * 2.1);
    for (let i = 0; i < 3; i += 1) {
      this.segmentFlash[i] = Math.max(0, this.segmentFlash[i] - dt * 2.6);
    }
    if (this.breachBanner) {
      this.breachBanner.t += dt;
      if (this.breachBanner.t >= this.breachBanner.ttl) this.breachBanner = null;
    }
    this.particles.step(dt);
    return this.events;
  }
}
