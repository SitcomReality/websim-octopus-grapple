import { Vector2D } from '../utils/Vector2D.js';
import { PHYSICS } from '../utils/constants.js';

export class GroundControl {
  static apply(fishbowl, input, dt) {
    if (input.isLeft()) {
      fishbowl.velocity = fishbowl.velocity.add(new Vector2D(-PHYSICS.GROUND_SCOOT_FORCE * dt, 0));
      // Visual roll
      fishbowl.angularVelocity -= 15 * dt;
    }
    
    if (input.isRight()) {
      fishbowl.velocity = fishbowl.velocity.add(new Vector2D(PHYSICS.GROUND_SCOOT_FORCE * dt, 0));
      // Visual roll
      fishbowl.angularVelocity += 15 * dt;
    }
    
    if (input.isJump()) {
      fishbowl.velocity = fishbowl.velocity.add(new Vector2D(0, -PHYSICS.JUMP_FORCE));
      fishbowl.setGrounded(false);
    }
  }
}