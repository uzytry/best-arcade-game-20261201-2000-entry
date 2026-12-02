// Screenshot staging behind ?shot=title|play|nova|over. Each scene plays the real rules
// forward from a seeded world, steered by an autopilot that turns the shield toward the
// most urgent shard, so every frame is a moment a short game really produces — and the
// same seed always produces the same frame. The title attract mode uses the same pilot.

import { STEP, SEGMENT_PITCH } from './config.js';
import { segmentAt } from './world.js';
import { shortestArc } from './random.js';

const NO_INPUT = { targetRot: null, maxTurn: 16, rotDelta: 0, rotDir: 0, nova: false };

/** Rotation that centres shard-colour's segment on the shard's bearing. */
function alignRotation(shard) {
  return shard.effAngle - (shard.color * SEGMENT_PITCH + SEGMENT_PITCH / 2);
}

/** How bad a candidate rotation is: gaps under near shards dominate, wrong colours cost a little. */
function rotationRisk(world, rot) {
  let risk = Math.abs(shortestArc(world.rot, rot)) * 55;
  for (const shard of world.shards) {
    if (shard.passed || shard.effR > 400) continue;
    const urgency = 400 - shard.effR;
    const seg = segmentAt(rot, shard.effAngle);
    if (seg === -1) risk += urgency * 3.2;
    else if (seg === shard.color) risk -= urgency * 0.7;
    else risk += urgency * 0.8;
  }
  return risk;
}

/**
 * Build an autopilot. Options: maxTurn (rad/s the shield may turn), lag (seconds between
 * re-aims — a hurried player's reaction time), aimAtRange (aim for the shard nearest this
 * radius instead of the closest one), useNova (fire when charged and the field is busy).
 */
export function makePilot({ maxTurn = 16, lag = 0, aimAtRange = 0, useNova = false } = {}) {
  let target = null;
  let lastAimAt = -Infinity;
  return function pilotInput(world) {
    if (world.time - lastAimAt >= lag || target === null) {
      lastAimAt = world.time;
      const threats = world.shards
        .filter((s) => !s.passed)
        .sort((a, b) => Math.abs(a.effR - aimAtRange) - Math.abs(b.effR - aimAtRange));
      if (threats.length === 0) {
        target = world.rot;
      } else if (aimAtRange > 0) {
        target = alignRotation(threats[0]);
      } else {
        let best = alignRotation(threats[0]);
        let bestRisk = rotationRisk(world, best);
        for (let i = 1; i < Math.min(4, threats.length); i += 1) {
          const candidate = alignRotation(threats[i]);
          const risk = rotationRisk(world, candidate);
          if (risk < bestRisk) {
            bestRisk = risk;
            best = candidate;
          }
        }
        target = best;
      }
    }
    const busy = world.shards.filter((s) => s.effR < 360).length;
    return {
      ...NO_INPUT,
      targetRot: target,
      maxTurn,
      nova: useNova && world.charge >= 1 && busy >= 7,
    };
  };
}

/** Step the world with the pilot until `done(world, events)` holds or the cap runs out. */
function runUntil(world, pilot, capSeconds, done) {
  const steps = Math.floor(capSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, pilot(world));
    if (done(world, events)) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Scenes: title (attract mode), play (mid-wave action, the cover), nova (shockwave
 * mid-flight), over (the core destroyed, final score up).
 */
export function stageShot(name, world, seed) {
  if (name === 'title') {
    world.resetAttract(seed);
    const pilot = makePilot({ maxTurn: 14 });
    // Freeze just after an attract-mode absorb so sparks hang in the air behind the panel.
    runUntil(world, pilot, 9, (w) => w.time > 3 && w.particles.sparks.length > 0 && w.shards.length >= 2);
    return { screen: 'title', best: 0, newBest: false };
  }

  if (name === 'nova') {
    // Stage a charged nova in a busy late wave; if a seed's run dies first, retry shifted.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      world.reset(seed + attempt * 500);
      const pilot = makePilot({ maxTurn: 16, useNova: false });
      runUntil(world, pilot, 160, (w) => w.over || (w.wave >= 3 && w.charge >= 1 && w.shards.length >= 7));
      if (world.over) continue;
      if (world.charge < 1) world.charge = 1;
      world.triggerNova();
      runUntil(world, pilot, 0.3, () => false);
      break;
    }
    return { screen: 'play', best: world.score, newBest: false };
  }

  if (name === 'over') {
    world.reset(seed);
    // A hurried player: slow turns, aims late, never novas. The waves catch up.
    const pilot = makePilot({ maxTurn: 1.6, lag: 0.22, aimAtRange: 260, useNova: false });
    runUntil(world, pilot, 320, (w) => w.over);
    runUntil(world, pilot, 0.85, () => false);
    return { screen: 'over', best: world.score, newBest: world.score > 0 };
  }

  // play (default): a good run frozen just after an absorb, combo hot, shards still inbound.
  world.reset(seed);
  const pilot = makePilot({ maxTurn: 16, useNova: true });
  let lastAbsorbAt = -Infinity;
  runUntil(world, pilot, 50, (w, events) => {
    if (events.some((e) => e.kind === 'absorb')) lastAbsorbAt = w.time;
    return w.time > 13 && w.wave >= 2 && w.time - lastAbsorbAt < 0.3 && w.shards.length >= 3 && w.combo >= 9;
  });
  return { screen: 'play', best: world.score, newBest: false };
}
