// Juice: spark bursts, expanding shockwave rings and floating score popups.
// Everything here is stepped by the world simulation, so staged screenshots freeze mid-burst.

const MAX_PARTICLES = 900;

export class Particles {
  constructor(rng) {
    this.rng = rng;
    this.sparks = [];
    this.rings = [];
    this.popups = [];
  }

  clear() {
    this.sparks.length = 0;
    this.rings.length = 0;
    this.popups.length = 0;
  }

  /** A burst of coloured sparks flying out of (x, y); `spread` narrows the cone around `dir`. */
  burst(x, y, color, count, speed, dir = 0, spread = Math.PI * 2) {
    for (let i = 0; i < count; i += 1) {
      if (this.sparks.length >= MAX_PARTICLES) break;
      const angle = dir + (this.rng.next() - 0.5) * spread;
      const v = speed * (0.35 + this.rng.next() * 0.85);
      this.sparks.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        life: 0,
        ttl: 0.35 + this.rng.next() * 0.55,
        size: 1.6 + this.rng.next() * 3.2,
        color,
      });
    }
  }

  /** An expanding ring (nova shockwave, breach flash) centred on (x, y). */
  ring(x, y, color, maxRadius, width, ttl) {
    this.rings.push({ x, y, color, maxRadius, width, life: 0, ttl });
  }

  /** A floating score label that rises and fades. */
  popup(x, y, text, color, size = 20) {
    this.popups.push({ x, y, text, color, size, life: 0, ttl: 0.95 });
    if (this.popups.length > 24) this.popups.shift();
  }

  step(dt) {
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i];
      s.life += dt;
      if (s.life >= s.ttl) {
        this.sparks.splice(i, 1);
        continue;
      }
      const drag = Math.max(0, 1 - 2.6 * dt);
      s.vx *= drag;
      s.vy *= drag;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.ttl) this.rings.splice(i, 1);
    }
    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i];
      p.life += dt;
      p.y -= 44 * dt;
      if (p.life >= p.ttl) this.popups.splice(i, 1);
    }
  }
}
