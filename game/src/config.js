// Prism Aegis tuning: field geometry, the three prism colours, shard kinds and wave pacing.
// Every number the simulation and the renderer share lives here, so balance changes stay in one place.

export const FIELD = { width: 1280, height: 800, cx: 640, cy: 400 };
export const STEP = 1 / 60;

export const CORE_RADIUS = 36;
export const SHIELD_RADIUS = 106;
export const SHIELD_HALF_THICK = 13;
/** Each shield segment spans 96 degrees; a 24 degree gap sits between neighbours. */
export const SEGMENT_SPAN = (96 * Math.PI) / 180;
export const SEGMENT_PITCH = (2 * Math.PI) / 3;
export const GAP_HALF = (SEGMENT_PITCH - SEGMENT_SPAN) / 2;
/** Absorbing a shard this close to a segment edge (radians) pays the close-call bonus. */
export const CLOSE_CALL_EDGE = (7 * Math.PI) / 180;

export const SPAWN_RADIUS = 560;
export const BOUNCE_RADIUS = 218;

export const COLORS = [
  { name: 'CYAN', main: '#22d3ee', bright: '#cffafe', soft: '#67e8f9', deep: '#155e75' },
  { name: 'MAGENTA', main: '#ff4fd8', bright: '#ffe0f7', soft: '#f9a8d4', deep: '#86198f' },
  { name: 'AMBER', main: '#fbbf24', bright: '#fef3c7', soft: '#fcd34d', deep: '#92400e' },
];

/** Shard kinds: base score, body radius, speed factor and how many absorbs a kill takes. */
export const SHARDS = {
  dart: { label: 'DART', points: 10, radius: 15, speed: 1.0, hp: 1 },
  speeder: { label: 'SPEEDER', points: 15, radius: 12, speed: 1.65, hp: 1 },
  weaver: { label: 'WEAVER', points: 15, radius: 14, speed: 1.08, hp: 1 },
  splitter: { label: 'SPLITTER', points: 10, radius: 17, speed: 0.92, hp: 1 },
  mini: { label: 'MINI SHARD', points: 5, radius: 10, speed: 1.25, hp: 1 },
  heavy: { label: 'HEAVY ORB', points: 30, radius: 24, speed: 0.52, hp: 2 },
};

export const START_LIVES = 3;
export const MAX_LIVES = 5;
export const EXTRA_LIFE_EVERY = 5000;
export const COMBO_WINDOW = 4.0;
export const COMBO_PER_STEP = 6;
export const MAX_MULTIPLIER = 8;
export const CLOSE_CALL_MULTIPLIER = 3;
export const NOVA_CHARGE_PER_ABSORB = 0.045;
export const NOVA_CHARGE_PER_DEFLECT = 0.012;
export const NOVA_POINTS = 5;
export const WAVE_CLEAR_BONUS = 40;
export const BREACH_CLEAR_RADIUS = 280;
export const INVULNERABLE_SECONDS = 1.2;

/** Base inward speed in px/s for a wave; surges (every 5th wave) run hotter. */
export function baseSpeed(wave) {
  const surge = wave % 5 === 0 ? 1.08 : 1;
  return Math.min(246, (126 + wave * 6.5) * surge);
}

/** How many shards a wave sends in total. */
export function waveShardCount(wave) {
  return 9 + wave * 3;
}

/** Shard-kind weights unlocked by wave, as [kind, weight] pairs. */
export function shardMix(wave) {
  if (wave <= 1) return [['dart', 100]];
  if (wave === 2) return [['dart', 74], ['speeder', 26]];
  if (wave === 3) return [['dart', 58], ['speeder', 21], ['splitter', 21]];
  if (wave === 4) return [['dart', 48], ['speeder', 20], ['splitter', 15], ['weaver', 17]];
  return [['dart', 40], ['speeder', 20], ['splitter', 14], ['weaver', 15], ['heavy', 11]];
}

export const FONT_STACK = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
