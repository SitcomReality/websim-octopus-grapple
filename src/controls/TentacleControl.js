import { Vector2D } from '../utils/Vector2D.js';
import { PHYSICS } from '../utils/constants.js';

export class TentacleControl {
  /**
   * Simplified control: while attached, we only apply swing torque based on input.
   * Rope length, wrapping, and positional constraints are handled purely geometrically
   * inside Tentacle.updateWrapping (no spring forces here).
   */
  static apply(fishbowl, tentacle, input, dt) {
    if (!tentacle.isAttached) return;

    const segmentLength = tentacle.getCurrentLength(fishbowl.position);
    const effectiveLengthForTorque = Math.max(20, segmentLength || 20);

    if (input.isLeft()) {
      fishbowl.angularVelocity += PHYSICS.SWING_TORQUE * dt / effectiveLengthForTorque;
    }
    if (input.isRight()) {
      fishbowl.angularVelocity -= PHYSICS.SWING_TORQUE * dt / effectiveLengthForTorque;
    }
  }

  static disconnect(fishbowl, tentacle, catapult = true) {
    if (catapult && tentacle.isAttached) {
      // Small, simple launch in the direction of current motion.
      const currentVel = fishbowl.velocity;
      const speed = currentVel.magnitude();
      if (speed > 0) {
        const dir = currentVel.divide(speed);
        const boost = dir.multiply(speed * 0.25);
        fishbowl.velocity = currentVel.add(boost);
      }
    } else {
      // Gentle disconnect - dampen velocity slightly.
      fishbowl.velocity = fishbowl.velocity.multiply(0.8);
    }

    // Reset angular momentum; the bowl's own upright spring will handle orientation.
    fishbowl.angularVelocity = 0;

    tentacle.detach();
  }
}