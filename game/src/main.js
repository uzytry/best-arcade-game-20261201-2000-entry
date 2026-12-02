// Boot and the screen machine: title attract mode, play, pause, game over.
// Owns the fixed-step loop, translates raw input into simulation intent (pointer angle
// deltas turn the shield like a dial), maps world events to sound, and keeps the best
// score. With ?shot=<scene>&seed=<n> it stages a frozen screenshot scene instead.

import { FIELD, STEP } from './config.js';
import { World } from './world.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { makeBackground, draw } from './render.js';
import { makePilot, stageShot } from './shots.js';
import { shortestArc } from './random.js';

const BEST_KEY = 'prism-aegis-best';

function loadBest() {
  try {
    return Math.max(0, Number(localStorage.getItem(BEST_KEY)) || 0);
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    /* storage unavailable: the run still counts, it just is not kept */
  }
}

function fitCanvas(canvas) {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
  canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
}

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
canvas.width = FIELD.width;
canvas.height = FIELD.height;
fitCanvas(canvas);
window.addEventListener('resize', () => fitCanvas(canvas));

const background = makeBackground();
const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const baseSeed = Number.isInteger(seedParam) && seedParam > 0 ? seedParam : (Date.now() % 900000) + 17;
const shotName = params.get('shot');

const world = new World(baseSeed);
const input = new Input(canvas);
const sfx = new Sfx();
const attractPilot = makePilot({ maxTurn: 14, useNova: true });

let screen = 'title';
let best = loadBest();
let newBest = false;
let frozenView = null;

if (shotName) {
  frozenView = stageShot(shotName, world, baseSeed);
  screen = frozenView.screen;
  best = frozenView.best;
  newBest = frozenView.newBest;
} else {
  world.resetAttract(baseSeed);
}

function announce(message) {
  status.textContent = message;
}

function startRun() {
  world.reset(baseSeed + Math.floor(world.time * 10) + world.score);
  screen = 'play';
  newBest = false;
  sfx.unlock();
  sfx.start();
  sfx.setMusic(true);
  announce('Wave 1. Match the colours to absorb shards.');
}

function endRun() {
  screen = 'over';
  sfx.setMusic(false);
  sfx.gameOver();
  if (world.score > best) {
    best = world.score;
    newBest = true;
    saveBest(best);
  }
  announce(`Game over. Final score ${world.score}. Press R to retry.`);
}

function toTitle() {
  world.resetAttract(baseSeed + world.score);
  screen = 'title';
  sfx.setMusic(false);
  announce('Prism Aegis. Press Enter to start.');
}

function playEvents(events) {
  for (const e of events) {
    switch (e.kind) {
      case 'absorb': sfx.absorb(e.combo); break;
      case 'closeCall': sfx.closeCall(); break;
      case 'deflect': sfx.deflect(); break;
      case 'clank': sfx.clank(); break;
      case 'crack': sfx.clank(); break;
      case 'split': sfx.deflect(); break;
      case 'breach':
        sfx.breach();
        announce(`Core breach. ${world.lives} lives left.`);
        break;
      case 'nova': sfx.nova(); break;
      case 'waveclear': sfx.waveClear(); break;
      case 'wave': announce(`Wave ${e.wave}. Score ${world.score}.`); break;
      case 'life': sfx.extraLife(); announce('Extra life earned.'); break;
      case 'over': endRun(); break;
      default: break;
    }
  }
}

let lastPointerAngle = null;
let accumulator = 0;
let lastNow = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  const view = { screen, best, muted: sfx.muted, newBest };

  if (frozenView) {
    draw(ctx, background, world, view);
    return;
  }

  const frameInput = input.read(now);
  if (frameInput.anyKey) sfx.unlock();
  if (frameInput.mute) {
    sfx.unlock();
    sfx.toggleMute();
  }

  // Pointer aim becomes a rotation delta: twist the mouse around the core, the shield follows.
  let rotDelta = 0;
  if (frameInput.pointerAngle !== null) {
    if (lastPointerAngle !== null) {
      rotDelta = Math.max(-0.7, Math.min(0.7, shortestArc(lastPointerAngle, frameInput.pointerAngle)));
    }
    lastPointerAngle = frameInput.pointerAngle;
  } else {
    lastPointerAngle = null;
  }

  if (screen === 'title') {
    if (frameInput.start) startRun();
  } else if (screen === 'play') {
    if (frameInput.pause) {
      screen = 'pause';
      sfx.setMusic(false);
    } else if (frameInput.restartKey) {
      startRun();
    }
  } else if (screen === 'pause') {
    if (frameInput.pause || frameInput.start) {
      screen = 'play';
      sfx.setMusic(true);
    } else if (frameInput.restartKey) {
      startRun();
    }
  } else if (screen === 'over') {
    if (frameInput.restart || frameInput.start) startRun();
    else if (frameInput.toTitle) toTitle();
  }

  const dt = Math.min(0.1, (now - lastNow) / 1000);
  lastNow = now;
  accumulator += dt;
  let steps = 0;
  while (accumulator >= STEP && steps < 6) {
    accumulator -= STEP;
    steps += 1;
    if (screen === 'title') {
      world.step(STEP, attractPilot(world));
    } else if (screen === 'play') {
      const simInput = {
        targetRot: null,
        maxTurn: 16,
        rotDelta: steps === 1 ? rotDelta : 0,
        rotDir: frameInput.rotDir,
        nova: steps === 1 && frameInput.nova,
      };
      playEvents(world.step(STEP, simInput));
      if (screen !== 'play') break; // game over landed mid-frame
    } else if (screen === 'over') {
      world.step(STEP, { targetRot: null, maxTurn: 16, rotDelta: 0, rotDir: 0, nova: false });
    }
  }
  if (steps === 6) accumulator = 0;
  sfx.updateMusic();
  view.screen = screen;
  view.best = best;
  view.muted = sfx.muted;
  view.newBest = newBest;
  draw(ctx, background, world, view);
}

requestAnimationFrame(frame);
