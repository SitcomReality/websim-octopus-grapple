import { Vector2D } from '../utils/Vector2D.js';
import { PHYSICS, TENTACLE } from '../utils/constants.js';

export class TentacleControl {
  static apply(fishbowl, tentacle, input, dt) {
    if (!tentacle.isAttached) return;

    const currentTotalLength = tentacle.getTotalLength(fishbowl.position);
    const currentSegmentLength = tentacle.getCurrentLength(fishbowl.position);
    const angle = tentacle.getAngle(fishbowl.position);

    // Swing control (do not change facing while attached)
    // We use a slightly higher minimum length for torque calculations to prevent 
    // physics explosions on very short wrapped segments.
    const effectiveLengthForTorque = Math.max(20, currentSegmentLength);

    if (input.isLeft()) {
      fishbowl.angularVelocity += PHYSICS.SWING_TORQUE * dt / effectiveLengthForTorque;
    }
    
    if (input.isRight()) {
      fishbowl.angularVelocity -= PHYSICS.SWING_TORQUE * dt / effectiveLengthForTorque;
    }
    
    // Contract/extend
    if (input.isUp()) {
      tentacle.contractTentacle(dt);
    }
    
    if (input.isDown()) {
      tentacle.extendTentacle(dt);
    }
    
    // Slippery surfaces cause the tentacle to slowly slide/extend
    if (tentacle.isSlippery) {
      tentacle.targetLength = Math.min(TENTACLE.MAX_LENGTH, tentacle.targetLength + TENTACLE.SLIP_SPEED * dt);
    }
    
    // Calculate Radial Velocity (velocity along the rope)
    const effectiveAttach = tentacle.getEffectiveAttachPoint();
    if (!effectiveAttach) return;

    const toAttach = effectiveAttach.subtract(fishbowl.position);
    const ropeDir = toAttach.normalize();
    const radialVel = fishbowl.velocity.dot(ropeDir);

    // Apply Radial Damping (to stop bounciness/elasticity)
    // We only damp when the rope is at or beyond its length to stabilize the 'constraint'
    if (currentTotalLength >= tentacle.targetLength * 0.95) {
      const dampingForce = ropeDir.multiply(-radialVel * PHYSICS.SWING_RADIAL_DAMPING);
      fishbowl.velocity = fishbowl.velocity.add(dampingForce);
    }

    // Apply spring force (restoration to target length)
    // Important: we use the total rope length (including all wraps) to compare against 
    // targetLength. This prevents the "explosive push" that occurred when wrapping, 
    // where the physics engine previously thought the rope had suddenly become 
    // very slack because the last segment was much shorter than the total target.
    const lengthDiff = currentTotalLength - tentacle.targetLength;

    // Make the rope act more like a stiff telescopic link:
    // - Use the configured spring constant and swing stiffness directly (no huge arbitrary multiplier)
    // - Clamp the spring force to avoid explosive impulses on sudden geometry changes
    const rawSpring = lengthDiff * TENTACLE.SPRING_CONSTANT * PHYSICS.SWING_STIFFNESS;
    const MAX_SPRING_FORCE = 8000; // safety cap to prevent physics explosions
    const springMagnitude = Math.max(-MAX_SPRING_FORCE, Math.min(MAX_SPRING_FORCE, rawSpring));
    const springForce = ropeDir.multiply(springMagnitude);

    // Apply as an impulse-like acceleration (scaled by dt) for snappy response
    fishbowl.velocity = fishbowl.velocity.add(springForce.multiply(dt));
    
    // Apply swing motion (tangential velocity transfer)
    // This helps the angular momentum feel connected to the linear movement
    const tangent = new Vector2D(-Math.sin(angle), Math.cos(angle));
    const swingVelocity = tangent.multiply(fishbowl.angularVelocity * currentSegmentLength);
    fishbowl.velocity = fishbowl.velocity.add(swingVelocity.multiply(dt * PHYSICS.SWING_TANGENTIAL_FORCE));
    
    // Update angular velocity based on gravity
    const effectiveLengthForGravity = Math.max(PHYSICS.SWING_MIN_LENGTH_CLAMP, currentSegmentLength);
    const gravityTorque = Math.cos(angle) * PHYSICS.GRAVITY * PHYSICS.SWING_GRAVITY_TORQUE_SCALE / effectiveLengthForGravity;
    fishbowl.angularVelocity += gravityTorque * dt;

    // --- Additional settling damping to bleed off residual energy ---
    // Apply a small continuous damping proportional to angular velocity to reduce oscillation.
    // This is separate from the coarse angular friction applied globally so swinging will eventually stop.
    fishbowl.angularVelocity -= fishbowl.angularVelocity * PHYSICS.SWING_SETTLE_DAMPING * dt;

    // If both angular and radial velocities are small (near rest), apply stronger local damping
    // to bring the fishbowl to a near-motionless vertical hang.
    if (Math.abs(fishbowl.angularVelocity) < PHYSICS.SWING_ANGULAR_THRESHOLD) {
      // Dampen angular velocity strongly
      fishbowl.angularVelocity *= 0.6;

      // Dampen radial velocity (along the rope direction)
      const effectiveAttachNow = tentacle.getEffectiveAttachPoint();
      if (!effectiveAttachNow) return;

      const toAttachNow = effectiveAttachNow.subtract(fishbowl.position);
      const ropeDirNow = toAttachNow.normalize();
      const radialVelNow = fishbowl.velocity.dot(ropeDirNow);
      if (Math.abs(radialVelNow) < PHYSICS.SWING_RADIAL_THRESHOLD) {
        // Apply additional radial damping to remove tiny oscillations
        const radialDampingForce = ropeDirNow.multiply(-radialVelNow * PHYSICS.SWING_RADIAL_SETTLE);
        fishbowl.velocity = fishbowl.velocity.add(radialDampingForce.multiply(dt));
        // Also slightly reduce tangential velocity component to help the bowl hang vertically
        const tangentNow = new Vector2D(-Math.sin(angle), Math.cos(angle));
        const tangential = tangentNow.multiply(fishbowl.velocity.dot(tangentNow) * -0.5 * dt);
        fishbowl.velocity = fishbowl.velocity.add(tangential);
      }
    }
  }

  static disconnect(fishbowl, tentacle, catapult = true) {
    if (catapult && tentacle.isAttached) {
      // Yeet in the direction of momentum with a boost (catapult effect)
      const currentVel = fishbowl.velocity;
      const boost = currentVel.normalize().multiply(currentVel.magnitude() * 0.5);
      fishbowl.velocity = currentVel.add(boost);
    } else {
      // Gentle disconnect - dampen velocity
      fishbowl.velocity = fishbowl.velocity.multiply(0.7);
    }
    
    fishbowl.angularVelocity *= 0.1;

    // (Facing direction is now only updated while grounded in Game.js)

    tentacle.detach();
  }
}