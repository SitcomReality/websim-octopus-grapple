import { Vector2D } from '../utils/Vector2D.js';
import { PHYSICS } from '../utils/constants.js';

export class PhysicsEngine {
  constructor() {
    this.gravity = new Vector2D(0, PHYSICS.GRAVITY);
  }

  applyGravity(entity, dt) {
    entity.velocity = entity.velocity.add(this.gravity.multiply(dt));
  }

  applyFriction(entity, frictionCoefficient) {
    entity.velocity = entity.velocity.multiply(frictionCoefficient);
  }

  integrateVelocity(entity, dt) {
    entity.position = entity.position.add(entity.velocity.multiply(dt));
  }

  integrateAngularVelocity(entity, dt) {
    entity.rotation += entity.angularVelocity * dt;
    // Normalize rotation to -PI to PI
    entity.rotation = ((entity.rotation + Math.PI) % (Math.PI * 2)) - Math.PI;
  }

  applyAngularFriction(entity, friction) {
    entity.angularVelocity *= friction;
  }

  /**
   * Applies an upright restorative spring to keep the entity from over-tilting.
   */
  applyUprightSpring(entity, dt) {
    const springK = 120;
    const damping = 15;
    const torque = -springK * entity.rotation - damping * entity.angularVelocity;
    entity.angularVelocity += torque * dt;

    const maxTilt = Math.PI / 4;
    if (entity.rotation > maxTilt) {
      entity.rotation = maxTilt;
      entity.angularVelocity = Math.min(0, entity.angularVelocity);
    } else if (entity.rotation < -maxTilt) {
      entity.rotation = -maxTilt;
      entity.angularVelocity = Math.max(0, entity.angularVelocity);
    }
  }
}