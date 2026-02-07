import { Vector2D } from '../utils/Vector2D.js';
import { COLLISION } from '../utils/constants.js';

const MAX_PHYSICS_SPEED = 3000;

export class CollisionDetector {
  constructor(terrain) {
    this.terrain = terrain;
  }

  /**
   * Edge-based circle collision against the terrain collision mesh.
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
    const iterations = 4;
    
    for (let it = 0; it < iterations; it++) {
      const pos = fishbowl.position;
      
      // Simple AABB around the bowl to prefilter edges
      const pad = 2;
      const minX = pos.x - radius - pad;
      const maxX = pos.x + radius + pad;
      const minY = pos.y - radius - pad;
      const maxY = pos.y + radius + pad;

      const candidateEdges = mesh.getEdgesInAABB(minX, minY, maxX, maxY);
      
      // If no edges nearby in first iteration, we are definitely safe
      if (it === 0 && candidateEdges.length === 0) {
        break;
      }

      let deepestCollision = null;
      let maxPenetration = -Infinity;

      for (let i = 0; i < candidateEdges.length; i++) {
        const edge = candidateEdges[i];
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
        
        if (dot < -5) {
          const impactSpeed = -dot;
          
          let effectiveRestitution = COLLISION.BOUNCE_DAMPING;
          if (impactSpeed > 500) {
            effectiveRestitution = Math.min(1.15, effectiveRestitution + 0.3);
          }

          const response = deepestCollision.normal.multiply(
            impactSpeed * (1 + effectiveRestitution)
          );
          fishbowl.velocity = fishbowl.velocity.add(response);

          // Safety clamp
          const currentSpeed = fishbowl.velocity.magnitude();
          if (currentSpeed > MAX_PHYSICS_SPEED) {
            fishbowl.velocity = fishbowl.velocity.multiply(MAX_PHYSICS_SPEED / currentSpeed);
          }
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

    fishbowl.setGrounded(isGrounded);
    return hasCollided;
  }

  checkCircleEdge(circlePos, radius, edge) {
    const p1 = edge.p1;
    const p2 = edge.p2;
    const lineX = p2.x - p1.x;
    const lineY = p2.y - p1.y;
    const lineLenSq = lineX * lineX + lineY * lineY;
    
    if (lineLenSq === 0) return null;

    let t = ((circlePos.x - p1.x) * lineX + (circlePos.y - p1.y) * lineY) / lineLenSq;
    t = Math.max(0, Math.min(1, t));

    const closestX = p1.x + t * lineX;
    const closestY = p1.y + t * lineY;
    
    const dx = circlePos.x - closestX;
    const dy = circlePos.y - closestY;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist < radius) {
      return {
        normal: edge.normal, 
        penetration: radius - dist + 0.1,
        point: new Vector2D(closestX, closestY)
      };
    }

    return null;
  }
}