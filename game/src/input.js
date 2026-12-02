// Input: keyboard, mouse and touch folded into one per-frame reading.
// The shield follows the pointer's angle around the core; arrow keys / A,D rotate it directly.
// Edge-triggered actions (start, restart, pause, nova, mute) are reported once per press.

import { FIELD } from './config.js';

const ROTATE_KEYS = {
  ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyD: 1,
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.pointer = { x: FIELD.cx, y: FIELD.cy - 200, seen: false, down: false };
    this.pointerAngle = -Math.PI / 2;
    this.pointerActiveAt = -Infinity;
    this.clickQueued = false;
    this.touchId = null;

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.pointer.down = false;
    });

    canvas.addEventListener('pointermove', (e) => this.trackPointer(e));
    canvas.addEventListener('pointerdown', (e) => {
      this.trackPointer(e);
      this.pointer.down = true;
      this.clickQueued = true;
      if (e.pointerType === 'touch') this.touchId = e.pointerId;
    });
    canvas.addEventListener('pointerup', (e) => {
      this.pointer.down = false;
      if (e.pointerId === this.touchId) this.touchId = null;
    });
    canvas.addEventListener('pointercancel', () => {
      this.pointer.down = false;
      this.touchId = null;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Convert a pointer event to field coordinates and refresh the aim angle. */
  trackPointer(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * FIELD.width;
    const y = ((e.clientY - rect.top) / rect.height) * FIELD.height;
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.seen = true;
    const dx = x - FIELD.cx;
    const dy = y - FIELD.cy;
    if (dx * dx + dy * dy > 24 * 24) {
      this.pointerAngle = Math.atan2(dy, dx);
      this.pointerActiveAt = performance.now();
    }
  }

  wasPressed(code) {
    return this.pressed.has(code);
  }

  /**
   * One frame of intent for the simulation and the screen machine.
   * targetRot is the shield rotation that centres the pointer's angle, or null for keyboard aim.
   */
  read(nowMs) {
    let rotDir = 0;
    for (const code of this.keys) {
      if (ROTATE_KEYS[code]) rotDir += ROTATE_KEYS[code];
    }
    const pointerFresh = this.pointer.seen && nowMs - this.pointerActiveAt < 4000;
    const frame = {
      rotDir: Math.max(-1, Math.min(1, rotDir)),
      pointerAngle: pointerFresh && rotDir === 0 ? this.pointerAngle : null,
      nova: this.wasPressed('Space') || this.clickQueued,
      start: this.wasPressed('Enter') || this.wasPressed('Space') || this.clickQueued,
      restart: this.wasPressed('KeyR') || this.wasPressed('Enter'),
      restartKey: this.wasPressed('KeyR'),
      pause: this.wasPressed('KeyP') || this.wasPressed('Escape'),
      mute: this.wasPressed('KeyM'),
      toTitle: this.wasPressed('Escape'),
      anyKey: this.pressed.size > 0 || this.clickQueued,
    };
    this.pressed.clear();
    this.clickQueued = false;
    return frame;
  }
}
