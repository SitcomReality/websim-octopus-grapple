import { Vector2D } from '../utils/Vector2D.js';
import { COLLISION, TERRAIN_TYPES } from '../utils/constants.js';

export class CollisionDetector {
  constructor(terrain) {
    this.terrain = terrain;
  }

  checkFishbowlTerrain(fishbowl) {
    const pos = fishbowl.position;
    const radius = fishbowl.radius;
    let collision = null;
    let isGrounded = false;

    // Check multiple points around the fishbowl
    const checkPoints = 8;
    for (let i = 0; i < checkPoints; i++) {
      const angle = (Math.PI * 2 * i) / checkPoints;
      const checkX = pos.x + Math.cos(angle) * radius;
      const checkY = pos.y + Math.sin(angle) * radius;

      const terrainType = this.terrain.getCellAtPosition(checkX, checkY);
      if (terrainType !== TERRAIN_TYPES.AIR) {
        const cellX = Math.floor(checkX / this.terrain.cellSize);
        const cellY = Math.floor(checkY / this.terrain.cellSize);
        const cellCenterX = (cellX + 0.5) * this.terrain.cellSize;
        const cellCenterY = (cellY + 0.5) * this.terrain.cellSize;

        // Get normal from the terrain geometry (handles organic shapes)
        const normal = this.terrain.getNormalAtPosition(checkX, checkY);
        
        // Check if this is a ground collision (normal pointing upward)
        if (normal.y < -0.5) {
          isGrounded = true;
        }

        // For organic terrain, calculation of exact penetration is complex.
        // We approximate it using the distance to the edge, but we need to ensure we push out enough.
        // Since we are detecting collision at the rim (radius), any hit means we are slightly inside.
        // We can use a fixed small push or try to calculate depth.
        // For robustness in this loop, we just push back along normal.
        
        // However, we want to maintain the "circle" collision feel.
        // If we just push along normal, we assume we hit a flat wall.
        
        collision = {
          normal,
          point: new Vector2D(checkX, checkY),
          penetration: 1.0 // Incremental push-out, physics engine will resolve iteratively
        };

        // Resolve collision
        fishbowl.position = fishbowl.position.add(normal.multiply(collision.penetration + 0.5));
        
        // Reflect velocity
        const dotProduct = fishbowl.velocity.dot(normal);
        if (dotProduct < 0) {
          fishbowl.velocity = fishbowl.velocity.subtract(
            normal.multiply(dotProduct * (1 + COLLISION.BOUNCE_DAMPING))
          );
        }
      }
    }

    fishbowl.setGrounded(isGrounded);
    return collision;
  }

  checkTentacleTerrain(tentaclePos) {
    const terrainType = this.terrain.getCellAtPosition(tentaclePos.x, tentaclePos.y);
    return {
      hit: terrainType !== 0,
      canAttach: terrainType === 1 || terrainType === 2,
      isSlippery: terrainType === 2
    };
  }
}