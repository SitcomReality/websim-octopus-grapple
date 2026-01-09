import { Vector2D } from '../utils/Vector2D.js';
import { PHYSICS } from '../utils/constants.js';

export class AirControl {
  static apply(fishbowl, input, dt) {
    if (input.isLeft()) {
      fishbowl.velocity = fishbowl.velocity.add(new Vector2D(-PHYSICS.AIR_CONTROL_FORCE * dt, 0));
      fishbowl.setFacingDirection(false);
    }
    
    if (input.isRight()) {
      fishbowl.velocity = fishbowl.velocity.add(new Vector2D(PHYSICS.AIR_CONTROL_FORCE * dt, 0));
      fishbowl.setFacingDirection(true);
    }
  }
}