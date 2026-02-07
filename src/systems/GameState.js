import { Vector2D } from '../utils/Vector2D.js';

/**
 * Manages game state: win/lose conditions, collectibles, boundaries.
 */
export class GameState {
  constructor(level) {
    this.level = level;
    this.activeKeyFragments = [...level.keyFragments];
    this.gameOver = false;
  }

  update(fishbowl) {
    // Collect key fragments
    for (let i = this.activeKeyFragments.length - 1; i >= 0; i--) {
      if (fishbowl.position.distance(this.activeKeyFragments[i]) < fishbowl.radius + 15) {
        this.activeKeyFragments.splice(i, 1);
      }
    }

    // Check out of bounds
    if (this.level.isOutOfBounds(fishbowl.position)) {
      this.gameOver = true;
    }
  }

  isLevelComplete(fishbowl) {
    const distToFinish = fishbowl.position.distance(this.level.finishPosition);
    const allKeysCollected = this.activeKeyFragments.length === 0;
    return distToFinish < 30 && allKeysCollected;
  }

  getDebugInfo(fishbowl, tentacle, timeScale) {
    if (this.isLevelComplete(fishbowl)) {
      return 'LEVEL COMPLETE! Press ESC for menu';
    }

    return `
      Time Scale: ${timeScale.toFixed(2)}
      Velocity: ${fishbowl.velocity.magnitude().toFixed(1)}
      Angular Vel: ${fishbowl.angularVelocity.toFixed(2)}
      State: ${tentacle.isAttached ? 'Swinging' : fishbowl.isGrounded ? 'Grounded' : 'Airborne'}
      Keys: ${this.level.keyFragments.length - this.activeKeyFragments.length}/${this.level.keyFragments.length}
      ${this.gameOver ? 'GAME OVER' : ''}
    `;
  }
}