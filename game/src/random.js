// A tiny seeded random generator (mulberry32) so a run — and every staged screenshot —
// is reproducible from its seed, plus the angle helpers the simulation leans on.

export class Rng {
  constructor(seed) {
    this.state = (seed >>> 0) || 1;
  }

  /** Next float in [0, 1). */
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Float in [min, max). */
  range(min, max) {
    return min + this.next() * (max - min);
  }

  /** Integer in [0, n). */
  int(n) {
    return Math.floor(this.next() * n);
  }

  /** Pick one entry of a [value, weight] list by weight. */
  weighted(pairs) {
    let total = 0;
    for (const pair of pairs) total += pair[1];
    let roll = this.next() * total;
    for (const pair of pairs) {
      roll -= pair[1];
      if (roll < 0) return pair[0];
    }
    return pairs[pairs.length - 1][0];
  }
}

const TAU = Math.PI * 2;

/** Wrap an angle into [0, 2π). */
export function wrapAngle(angle) {
  let a = angle % TAU;
  if (a < 0) a += TAU;
  return a;
}

/** Shortest signed arc from `from` to `to`, in (-π, π]. */
export function shortestArc(from, to) {
  let d = wrapAngle(to - from);
  if (d > Math.PI) d -= TAU;
  return d;
}

/** Move `angle` toward `target` along the shortest arc, capped at `maxStep` radians. */
export function turnToward(angle, target, maxStep) {
  const d = shortestArc(angle, target);
  if (Math.abs(d) <= maxStep) return wrapAngle(target);
  return wrapAngle(angle + Math.sign(d) * maxStep);
}
