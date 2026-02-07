import { Vector2D } from '../utils/Vector2D.js';
import { FISHBOWL } from '../utils/constants.js';

export class Fishbowl {
  constructor(x, y) {
    this.position = new Vector2D(x, y);
    this.velocity = new Vector2D(0, 0);
    this.rotation = 0;
    this.angularVelocity = 0;
    this.radius = FISHBOWL.RADIUS;
    this.isGrounded = false;
    this.facingRight = true;
  }

  update(dt, physics) {
    const friction = this.isGrounded ? 0.8 : 0.92;
    physics.applyAngularFriction(this, friction);
    physics.applyUprightSpring(this, dt);
  }

  addVelocity(v) {
    this.velocity = this.velocity.add(v);
  }

  setGrounded(grounded) {
    this.isGrounded = grounded;
  }

  setFacingDirection(right) {
    this.facingRight = right;
  }
}