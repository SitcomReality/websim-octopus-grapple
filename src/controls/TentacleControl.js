import { Vector2D } from '../utils/Vector2D.js';
import { PHYSICS, TENTACLE } from '../utils/constants.js';

export class TentacleControl {
  static apply(fishbowl, tentacle, input, dt) {
    if (!tentacle.isAttached) return;

    const currentLength = tentacle.getCurrentLength(fishbowl.position);
    const angle = tentacle.getAngle(fishbowl.position);
    
    // Swing control (do not change facing while attached)
    const effectiveLength = Math.max(PHYSICS.SWING_MIN_LENGTH_CLAMP, currentLength);

    if (input.isLeft()) {
      fishbowl.angularVelocity += PHYSICS.SWING_TORQUE * dt / effectiveLength;
    }
    
    if (input.isRight()) {
      fishbowl.angularVelocity -= PHYSICS.SWING_TORQUE * dt / effectiveLength;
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
    
    // Apply spring force
    const lengthDiff = currentLength - tentacle.targetLength;
    const toAttach = tentacle.attachPoint.subtract(fishbowl.position);
    const springForce = toAttach.normalize().multiply(lengthDiff * TENTACLE.SPRING_CONSTANT * PHYSICS.SWING_SPRING_FORCE);
    
    fishbowl.velocity = fishbowl.velocity.add(springForce.multiply(dt));
    
    // Apply swing motion (tangential velocity transfer)
    const tangent = new Vector2D(-Math.sin(angle), Math.cos(angle));
    const swingVelocity = tangent.multiply(fishbowl.angularVelocity * currentLength);
    fishbowl.velocity = fishbowl.velocity.add(swingVelocity.multiply(dt * PHYSICS.SWING_TANGENTIAL_FORCE));
    
    // Update angular velocity based on gravity
    const gravityTorque = Math.cos(angle) * PHYSICS.GRAVITY * PHYSICS.SWING_GRAVITY_TORQUE_SCALE / effectiveLength;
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
    
    fishbowl.angularVelocity *= 0.1;
    tentacle.detach();
  }
}