import { Vector2D } from '../utils/Vector2D.js';
import { COLLISION } from '../utils/constants.js';

export class CollisionDetector {
  constructor(terrain) {
    this.terrain = terrain;
  }

  /**
   * Edge-based circle collision against the terrain collision mesh.
   * Uses TerrainEdge normals so responses are consistent with the mesh.
   * This method is now fully mesh-based and no longer relies on the Terrain grid.
   */
  checkFishbowlTerrain(fishbowl) {
    const radius = fishbowl.radius;
    let isGrounded = false;
    let hasCollided = false;

    if (!this.terrain || !this.terrain.collisionMesh) {
      fishbowl.setGrounded(false);
      return false;
    }

    const mesh = this.terrain.collisionMesh;

    // Run resolution multiple times per frame for stability in corners
    const iterations = 4;
    for (let it = 0; it < iterations; it++) {
      const pos = fishbowl.position;

      // Simple AABB around the bowl to prefilter edges
      const minX = pos.x - radius - 2;
      const maxX = pos.x + radius + 2;
      const minY = pos.y - radius - 2;
      const maxY = pos.y + radius + 2;

      const candidateEdges = mesh.getEdgesInAABB(minX, minY, maxX, maxY);
      let deepestCollision = null;
      let maxPenetration = -Infinity;

      for (let i = 0; i < candidateEdges.length; i++) {
        const edge = candidateEdges[i];
        // Non-attachable still collides physically; no material filter here
        const collision = this.checkCircleEdge(pos, radius, edge);
        if (collision && collision.penetration > maxPenetration) {
          maxPenetration = collision.penetration;
          deepestCollision = collision;
        }
      }

      if (deepestCollision) {
        hasCollided = true;

        // Resolve position using edge normal
        fishbowl.position = fishbowl.position.add(
          deepestCollision.normal.multiply(deepestCollision.penetration)
        );

        // Reflect velocity along the normal
        const dot = fishbowl.velocity.dot(deepestCollision.normal);
        if (dot < 0) {
          const response = deepestCollision.normal.multiply(
            -dot * (1 + COLLISION.BOUNCE_DAMPING)
          );
          fishbowl.velocity = fishbowl.velocity.add(response);
        }

        // Grounding check purely from mesh normals
        if (deepestCollision.normal.y < -0.6) {
          isGrounded = true;
        }
      } else {
        // No collisions this iteration, can stop early
        break;
      }
    }

    fishbowl.setGrounded(isGrounded);
    return hasCollided;
  }

  /**
   * Circle vs TerrainEdge collision using the mesh's stored normal.
   */
  checkCircleEdge(circlePos, radius, edge) {
    const p1 = edge.p1;
    const p2 = edge.p2;
    const line = p2.subtract(p1);
    const lineLenSq = line.x * line.x + line.y * line.y;
    if (lineLenSq === 0) return null;

    let t =
      ((circlePos.x - p1.x) * line.x + (circlePos.y - p1.y) * line.y) /
      lineLenSq;
    t = Math.max(0, Math.min(1, t));

    const closest = new Vector2D(p1.x + t * line.x, p1.y + t * line.y);
    const dist = circlePos.distance(closest);

    if (dist < radius) {
      return {
        normal: edge.normal, // use mesh normal (points toward air)
        penetration: radius - dist + 0.1,
        point: closest
      };
    }

    return null;
  }
}