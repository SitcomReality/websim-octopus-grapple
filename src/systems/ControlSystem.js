import { Vector2D } from '../utils/Vector2D.js';
import { PHYSICS } from '../utils/constants.js';

/**
 * Unified system for handling player movement across all states (ground, air, swinging).
 * Consolidates logic from previous discrete control classes to reduce redundancy.
 */
export class ControlSystem {
  static apply(fishbowl, tentacle, input, dt) {
    if (tentacle.isAttached) {
      this.applySwing(fishbowl, tentacle, input, dt);
    } else if (fishbowl.isGrounded) {
      this.applyGround(fishbowl, input, dt);
    } else {
      this.applyAir(fishbowl, input, dt);
    }
  }

  static applyGround(fishbowl, input, dt) {
    const scootForce = input.isLeft() ? -PHYSICS.GROUND_SCOOT_FORCE : (input.isRight() ? PHYSICS.GROUND_SCOOT_FORCE : 0);
    if (scootForce !== 0) {
      fishbowl.addVelocity(new Vector2D(scootForce * dt, 0));
    }
    
    if (input.isJump()) {
      fishbowl.addVelocity(new Vector2D(0, -PHYSICS.JUMP_FORCE));
      fishbowl.setGrounded(false);
    }
  }

  static applyAir(fishbowl, input, dt) {
    const airForce = input.isLeft() ? -PHYSICS.AIR_CONTROL_FORCE : (input.isRight() ? PHYSICS.AIR_CONTROL_FORCE : 0);
    if (airForce !== 0) {
      fishbowl.addVelocity(new Vector2D(airForce * dt, 0));
    }
  }

  static applySwing(fishbowl, tentacle, input, dt) {
    const anchor = tentacle.getEffectiveAttachPoint();
    if (!anchor) return;

    const toBowl = fishbowl.position.subtract(anchor);
    const dist = toBowl.magnitude();
    if (dist < 1) return;

    // Calculate tangent vector for circular motion
    const tangent = new Vector2D(-toBowl.y / dist, toBowl.x / dist);
    
    let forceMag = 0;
    if (input.isLeft()) forceMag += PHYSICS.SWING_TORQUE;
    if (input.isRight()) forceMag -= PHYSICS.SWING_TORQUE;

    if (forceMag !== 0) {
      // Scale by 1/dist to simulate torque (longer rope = slower angular acceleration for same force)
      const accel = tangent.multiply(forceMag * dt / dist);
      fishbowl.addVelocity(accel);
      fishbowl.angularVelocity -= forceMag * 0.0005 * dt;
    }
  }

  static disconnect(fishbowl, tentacle, catapult = true) {
    if (catapult && tentacle.isAttached) {
      const speed = fishbowl.velocity.magnitude();
      if (speed > 0) {
        fishbowl.addVelocity(fishbowl.velocity.multiply(0.25));
      }
    } else {
      fishbowl.velocity = fishbowl.velocity.multiply(0.8);
    }

    fishbowl.angularVelocity = 0;
    tentacle.detach();
  }
}