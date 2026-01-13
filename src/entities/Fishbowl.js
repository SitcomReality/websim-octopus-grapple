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
    // High angular friction to help stabilize tilt
    const friction = this.isGrounded ? 0.8 : 0.92;
    this.angularVelocity *= friction;
    
    // Upright restorative spring (pull rotation back to 0)
    // This allows the bowl to "tilt" during swings or movement but never spin.
    const springK = 120; // Strength of upright pull
    const damping = 15;  // Internal damping for the tilt spring
    
    // Calculate spring torque
    let springTorque = -springK * this.rotation - damping * this.angularVelocity;
    
    // Apply torque to angular velocity
    this.angularVelocity += springTorque * dt;

    // Clamp rotation to prevent extreme tilts (e.g. max 45 degrees)
    const maxTilt = Math.PI / 4;
    if (this.rotation > maxTilt) {
      this.rotation = maxTilt;
      this.angularVelocity = Math.min(0, this.angularVelocity);
    } else if (this.rotation < -maxTilt) {
      this.rotation = -maxTilt;
      this.angularVelocity = Math.max(0, this.angularVelocity);
    }
  }

  setGrounded(grounded) {
    this.isGrounded = grounded;
  }

  setFacingDirection(right) {
    this.facingRight = right;
  }
}