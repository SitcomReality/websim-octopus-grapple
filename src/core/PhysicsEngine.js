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
    if (entity.angularVelocity !== undefined) {
      entity.rotation += entity.angularVelocity * dt;
      
      // Normalize rotation to -PI to PI to prevent overflow over long sessions
      while (entity.rotation > Math.PI) entity.rotation -= Math.PI * 2;
      while (entity.rotation < -Math.PI) entity.rotation += Math.PI * 2;
    }
  }

  applyAngularFriction(entity, frictionCoefficient) {
    if (entity.angularVelocity !== undefined) {
      entity.angularVelocity *= frictionCoefficient;
    }
  }
}