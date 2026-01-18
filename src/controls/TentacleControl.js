import { Vector2D } from '../utils/Vector2D.js';
import { PHYSICS, TENTACLE, DEBUG } from '../utils/constants.js';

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
    
    // Contract/extend with responsiveness leashing
    if (input.isUp()) {
      tentacle.contractTentacle(dt);
      // Leash: don't let targetLength get so far ahead of actual length that it "lags" after release.
      // 60px provides enough lead for the spring to reach full strength without excessive overshoot.
      tentacle.targetLength = Math.max(tentacle.targetLength, currentTotalLength - 60);
    } else if (input.isDown()) {
      tentacle.extendTentacle(dt);
      // Leash: don't let targetLength fall so far behind that the rope feels "dead" or continues extending.
      tentacle.targetLength = Math.min(tentacle.targetLength, currentTotalLength + 60);
    } else {
      // When idle, keep the target length very close to actual length to prevent pops 
      // when wrapping/unwrapping changes the rope geometry significantly.
      const idleSlack = 15;
      tentacle.targetLength = Math.max(currentTotalLength - idleSlack, 
                                      Math.min(currentTotalLength + idleSlack, tentacle.targetLength));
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
    let radialVel = fishbowl.velocity.dot(ropeDir);

    // Global clamp on radial velocity to prevent extreme sign-flipping impulses
    const MAX_RADIAL_VEL = 600;
    if (Math.abs(radialVel) > MAX_RADIAL_VEL) {
      radialVel = Math.sign(radialVel) * MAX_RADIAL_VEL;
    }

    // Short-lived stabilization when wrap topology just changed (e.g. 3→1 pivots):
    // soften forces and bleed off some radial velocity.
    let stabilizationFactor = 1.0;
    if (tentacle.stabilizeFrames && tentacle.stabilizeFrames > 0) {
      stabilizationFactor = 0.35;
      tentacle.stabilizeFrames--;
      radialVel *= 0.7;
    }

    // Apply Radial Damping (to stop bounciness/elasticity)
    // Increase damping when wrapped to prevent the bouncing/glitching seen in logs
    let radialDamping = PHYSICS.SWING_RADIAL_DAMPING;
    const wrapCount = tentacle.wrapPoints ? tentacle.wrapPoints.length : 0;
    if (wrapCount > 0) {
      // Extra damping when wrapped: each pivot adds 30% more damping
      radialDamping *= (1 + wrapCount * 0.3);
    }
    // Stabilization further reduces effective damping strength so it can't "yank" violently
    radialDamping *= stabilizationFactor;

    const dampingForce = ropeDir.multiply(-radialVel * radialDamping);
    fishbowl.velocity = fishbowl.velocity.add(dampingForce);

    // Apply spring force (restoration to target length)
    // Using total length ensures contraction/extension feels intuitive even when wrapped.
    // The leash logic above prevents this difference from becoming large enough to cause clipping.
    const lengthDiff = currentTotalLength - tentacle.targetLength;
    let springMagnitude = lengthDiff * TENTACLE.SPRING_CONSTANT * PHYSICS.SWING_STIFFNESS * 100;
    
    // Wrap-aware scaling: reduce spring force slightly when heavily wrapped to maintain stability
    const wrapCountForSpring = tentacle.wrapPoints ? tentacle.wrapPoints.length : 0;
    if (wrapCountForSpring > 0) {
      // Moderate reduction per wrap point (10% per pivot)
      const wrapDamping = Math.pow(0.9, wrapCountForSpring);
      springMagnitude *= wrapDamping;
    }

    // Stabilization window further softens spring to avoid explosive corrections
    springMagnitude *= stabilizationFactor;
    
    // Snappy force cap: high enough for immediate response, low enough to respect collision resolution.
    // Slightly reduced to keep impulses in a safer range with the new mesh.
    const maxForce = 9000; 
    springMagnitude = Math.max(-maxForce, Math.min(maxForce, springMagnitude));
    
    const springForce = ropeDir.multiply(springMagnitude);
    fishbowl.velocity = fishbowl.velocity.add(springForce.multiply(dt));
    
    // Store debug info about spring/radial for visualization/logging
    tentacle.lastSpringDebug = {
      ropeDir: { x: ropeDir.x, y: ropeDir.y },
      radialVel,
      springMagnitude,
      springForce: { x: springForce.x, y: springForce.y },
      currentTotalLength,
      targetLength: tentacle.targetLength
    };

    // --- GATED LOGGING (Phase 4 Tuning) ---
    if (DEBUG.ROPE_VERBOSE && input.isPressed('f')) {
      let shouldLogPhysics = false;
      const absRad = Math.abs(radialVel);
      const absSpring = Math.abs(springMagnitude);

      // (b) Sudden sign flips in radial velocity
      if (Math.sign(tentacle.prevRadialVel) !== Math.sign(radialVel) && absRad > 150) {
        shouldLogPhysics = true;
      }

      // (c) Spring magnitude sign change or sudden spike
      if (Math.sign(tentacle.prevSpringMag) !== Math.sign(springMagnitude) && absSpring > 2 * Math.abs(tentacle.prevSpringMag)) {
        shouldLogPhysics = true;
      }

      // (f) Length overstretch
      if (currentTotalLength / (tentacle.targetLength || 1) > 1.4) {
        shouldLogPhysics = true;
      }

      if (shouldLogPhysics) {
        console.warn('[ROPEDEBUG-PHYSICS]', {
          radialVel: radialVel.toFixed(2),
          prevRadialVel: tentacle.prevRadialVel.toFixed(2),
          springMag: springMagnitude.toFixed(2),
          prevSpringMag: tentacle.prevSpringMag.toFixed(2),
          stretchRatio: (currentTotalLength / (tentacle.targetLength || 1)).toFixed(2)
        });
      }
    }

    // Update persistent physics state
    tentacle.prevRadialVel = radialVel;
    tentacle.prevSpringMag = springMagnitude;
    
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
    
    // Reset angular momentum to prevent spinning on release, 
    // but let the restorative spring handle the orientation.
    fishbowl.angularVelocity = 0;

    tentacle.detach();
  }
}