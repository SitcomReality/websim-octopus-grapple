import { Vector2D } from '../utils/Vector2D.js';
import { PHYSICS, TENTACLE } from '../utils/constants.js';

export class TentacleControl {
  static apply(fishbowl, tentacle, input, dt) {
    if (!tentacle.isAttached) return;

    const currentLength = tentacle.getCurrentLength(fishbowl.position);
    const angle = tentacle.getAngle(fishbowl.position);
    
    // Swing control (do not change facing while attached)
    // Apply more effective swing torque (divide by length instead of length^2 so torque isn't vanishingly small)
    if (input.isLeft()) {
      fishbowl.angularVelocity += PHYSICS.SWING_TORQUE * dt / (Math.max(10, currentLength));
    }
    
    if (input.isRight()) {
      fishbowl.angularVelocity -= PHYSICS.SWING_TORQUE * dt / (Math.max(10, currentLength));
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
    
    // Apply spring force (made a bit softer so it doesn't fight swings so hard)
    const lengthDiff = currentLength - tentacle.targetLength;
    const toAttach = tentacle.attachPoint.subtract(fishbowl.position);
    const springForce = toAttach.normalize().multiply(lengthDiff * TENTACLE.SPRING_CONSTANT * 50);
    
    fishbowl.velocity = fishbowl.velocity.add(springForce.multiply(dt));
    
    // Apply swing motion with stronger tangential contribution for snappier side-to-side movement
    const tangent = new Vector2D(-Math.sin(angle), Math.cos(angle));
    const swingVelocity = tangent.multiply(fishbowl.angularVelocity * currentLength);
    fishbowl.velocity = fishbowl.velocity.add(swingVelocity.multiply(dt * 1.0));
    
    // Update angular velocity based on gravity
    // Using cos(angle) because in screen coords (Y down), angle PI/2 is Down.
    // Torque should be 0 at PI/2, positive at 0 (Right), and negative at PI (Left).
    const gravityTorque = Math.cos(angle) * PHYSICS.GRAVITY / currentLength;
    // Increase effective torque application slightly (divide by length rather than length^2 elsewhere will help)
    fishbowl.angularVelocity += gravityTorque * dt;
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
    
    fishbowl.angularVelocity *= 3;
    tentacle.detach();
  }
}