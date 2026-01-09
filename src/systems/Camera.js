import { Vector2D } from '../utils/Vector2D.js';
import { RENDERING } from '../utils/constants.js';

export class Camera {
  constructor(width, height) {
    this.position = new Vector2D(0, 0);
    this.viewport = { width, height };
    this.bounds = { width: width, height: height }; // Default to viewport size
  }

  setLevelSize(width, height) {
    this.bounds.width = width;
    this.bounds.height = height;
  }

  follow(target, dt) {
    // Target center of screen
    const targetX = target.position.x - this.viewport.width / 2;
    const targetY = target.position.y - this.viewport.height / 2;

    // Smooth lerp
    const lerpSpeed = 5.0;
    this.position.x += (targetX - this.position.x) * lerpSpeed * dt;
    this.position.y += (targetY - this.position.y) * lerpSpeed * dt;

    // Clamp
    this.position.x = Math.max(0, Math.min(this.position.x, this.bounds.width - this.viewport.width));
    this.position.y = Math.max(0, Math.min(this.position.y, this.bounds.height - this.viewport.height));
  }
  
  // For manual control (Editor)
  move(dx, dy) {
    this.position.x = Math.max(0, Math.min(this.position.x + dx, this.bounds.width - this.viewport.width));
    this.position.y = Math.max(0, Math.min(this.position.y + dy, this.bounds.height - this.viewport.height));
  }
}