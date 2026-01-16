import { Vector2D } from '../utils/Vector2D.js';
import { COLLISION, TERRAIN_TYPES } from '../utils/constants.js';

export class CollisionDetector {
  constructor(terrain) {
    this.terrain = terrain;
  }

  /**
   * Edge-based circle collision against the terrain collision mesh.
   * Uses TerrainEdge normals so responses are consistent with the mesh.
   */
  checkFishbowlTerrain(fishbowl) {
    const radius = fishbowl.radius;
    let isGrounded = false;
    let hasCollided = false;

    if (!this.terrain || !this.terrain.collisionMesh) {
      // Fallback: mark grounded based on grid only, no resolution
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

        // Grounding check
        if (deepestCollision.normal.y < -0.6) {
          isGrounded = true;
        }
      } else {
        // No collisions this iteration, can stop early
        break;
      }
    }

    // Secondary check: if the center is still inside solid terrain despite resolution,
    // it's "stuck". We need to nudge toward the nearest air direction.
    if (
      this.terrain.getCellAtPosition(fishbowl.position.x, fishbowl.position.y) !==
      TERRAIN_TYPES.AIR
    ) {
      const escapeNormal = this.terrain.getNormalAtPosition(
        fishbowl.position.x,
        fishbowl.position.y
      );
      fishbowl.position = fishbowl.position.add(escapeNormal.multiply(2)); // Small nudge
    }

    // Secondary grounding check: check a few pixels below the bowl for solid contact
    // if we didn't just resolve an active collision. This prevents grounding flicker.
    if (!isGrounded) {
      const checkDepth = 4;
      const checkPoints = [
        new Vector2D(
          fishbowl.position.x,
          fishbowl.position.y + fishbowl.radius + checkDepth
        ),
        new Vector2D(
          fishbowl.position.x - fishbowl.radius * 0.5,
          fishbowl.position.y + fishbowl.radius + checkDepth
        ),
        new Vector2D(
          fishbowl.position.x + fishbowl.radius * 0.5,
          fishbowl.position.y + fishbowl.radius + checkDepth
        )
      ];

      for (const p of checkPoints) {
        if (this.terrain.getCellAtPosition(p.x, p.y) !== TERRAIN_TYPES.AIR) {
          isGrounded = true;
          break;
        }
      }
    }

    fishbowl.setGrounded(isGrounded);
    return hasCollided;
  }

  /**
   * Legacy circle-segment collision; kept for any non-mesh uses.
   */
  checkCircleSegment(circlePos, radius, p1, p2) {
    const line = p2.subtract(p1);
    const lineLenSq = line.x * line.x + line.y * line.y;
    if (lineLenSq === 0) return null;

    // Project circle center onto line
    let t =
      ((circlePos.x - p1.x) * line.x + (circlePos.y - p1.y) * line.y) /
      lineLenSq;
    t = Math.max(0, Math.min(1, t));

    const closest = new Vector2D(p1.x + t * line.x, p1.y + t * line.y);
    const dist = circlePos.distance(closest);

    if (dist < radius) {
      // Normal points from closest point towards circle center
      let normal;
      if (dist < 0.0001) {
        // Circle center is exactly on the line, use edge normal
        normal = new Vector2D(-line.y, line.x).normalize();
      } else {
        normal = circlePos.subtract(closest).divide(dist);
      }

      return {
        normal,
        penetration: radius - dist + 0.1, // Slight buffer
        point: closest
      };
    }

    return null;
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

  checkTentacleSegment(p1, p2) {
    // Prefer edge-based mesh if available
    if (this.terrain && this.terrain.collisionMesh && this.terrain.collisionMesh.edges.length > 0) {
      const hit = this.terrain.collisionMesh.intersectSegment(p1, p2);
      if (hit && hit.hit) {
        const edge = hit.edge;
        const material = edge.material;
        const canAttach = material === 'solid' || material === 'slippery';
        const isSlippery = material === 'slippery';

        return {
          hit: true,
          canAttach,
          isSlippery,
          point: hit.point
        };
      }
      return { hit: false };
    }

    // Fallback to legacy grid-stepping logic
    const dist = p1.distance(p2);
    if (dist < 1) return { hit: false };

    const dir = p2.subtract(p1).normalize();
    // Step size ensures we don't miss thin terrain or corners
    const stepSize = 8;
    const steps = Math.ceil(dist / stepSize);

    for (let i = 0; i <= steps; i++) {
      const currentDist = Math.min(i * stepSize, dist);
      const testPos = p1.add(dir.multiply(currentDist));
      const terrainType = this.terrain.getCellAtPosition(testPos.x, testPos.y);
      
      if (terrainType !== TERRAIN_TYPES.AIR) {
        return {
          hit: true,
          canAttach: terrainType === TERRAIN_TYPES.SOLID || terrainType === TERRAIN_TYPES.SLIPPERY,
          isSlippery: terrainType === TERRAIN_TYPES.SLIPPERY,
          point: testPos
        };
      }
    }
    return { hit: false };
  }
}