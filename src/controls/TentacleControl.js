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

    const anchor = tentacle.getEffectiveAttachPoint();
    if (!anchor) return;

    // Vector from pivot to bowl
    const toBowl = fishbowl.position.subtract(anchor);
    const dist = toBowl.magnitude();
    if (dist < 1) return;

    // Find the tangent vector for the current swing arc
    const normal = toBowl.divide(dist);
    const tangent = new Vector2D(-normal.y, normal.x);

    let forceMag = 0;
    // Invert input mapping so Left/Right apply opposite impulse direction
    if (input.isLeft()) forceMag += PHYSICS.SWING_TORQUE;
    if (input.isRight()) forceMag -= PHYSICS.SWING_TORQUE;

    // Apply tangential acceleration to linear velocity
    // We scale by 1/dist to simulate torque (longer rope = harder to swing)
    const accel = tangent.multiply(forceMag * dt / dist);
    fishbowl.velocity = fishbowl.velocity.add(accel);
    
    // Also apply a small visual tilt based on swing input
    fishbowl.angularVelocity -= forceMag * 0.0005 * dt;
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