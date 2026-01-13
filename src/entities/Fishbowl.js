import { Vector2D } from '../utils/Vector2D.js';
import { FISHBOWL } from '../utils/constants.js';

export class Fishbowl {
  constructor(x, y) {
    this.position = new Vector2D(x, y);
    this.velocity = new Vector2D(0, 0);
    this.rotation = 0;
    this.angularVelocity = 0;
    this.radius = FISHBOWL.RADIUS;
    this.mass = FISHBOWL.MASS;
    this.isGrounded = false;
    this.facingRight = true;
  }

  update(dt) {
    // Angular velocity naturally decays
    // More aggressive decay on ground to help "eye" settle
    const friction = this.isGrounded ? 0.85 : 0.98;
    this.angularVelocity *= friction;
    
    // When grounded and moving very slowly, nudge rotation to align eye with facing
    if (this.isGrounded && Math.abs(this.velocity.x) < 50) {
      const targetRot = this.facingRight ? 0 : Math.PI;
      let diff = targetRot - this.rotation;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.rotation += diff * 5 * dt;
    }
  }

  setGrounded(grounded) {
    this.isGrounded = grounded;
  }

  setFacingDirection(right) {
    this.facingRight = right;
  }
}