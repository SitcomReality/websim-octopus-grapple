import { Vector2D } from '../utils/Vector2D.js';
import { TENTACLE, COLLISION } from '../utils/constants.js';

export class RopeSolver {
  /**
   * Main solver loop for rope physics and wrapping.
   * Modifies tentacle.points and fishbowl.position directly.
   */
  static update(tentacle, collisionMesh, fishbowl, input, dt) {
    if (!tentacle.isAttached || !collisionMesh || !tentacle.attachPoint) return;

    // 1. Ensure connectivity and sync end point
    this.syncEndPoint(tentacle, fishbowl);

    // 2. Handle input (extend/contract)
    this.handleInput(tentacle, input, dt);

    // 3. Solve wrapping (insert pivots)
    this.solveWrapping(tentacle, collisionMesh);

    // 4. Solve unwrapping (remove pivots)
    this.solveUnwrapping(tentacle, collisionMesh);

    // 5. Constrain length (move fishbowl)
    this.constrainLength(tentacle, fishbowl, collisionMesh);

    // 6. Final sync and notification
    this.syncEndPoint(tentacle, fishbowl);
    tentacle.onPointsModified();
  }

  static syncEndPoint(tentacle, fishbowl) {
    // Ensure minimum chain
    if (tentacle.points.length < 2) {
      tentacle.points = [
        tentacle.attachPoint.clone(),
        fishbowl.position.clone()
      ];
    }
    // Sync last point to bowl
    tentacle.points[tentacle.points.length - 1] = fishbowl.position.clone();
  }

  static handleInput(tentacle, input, dt) {
    if (input.isUp()) {
      tentacle.restLength = Math.max(
        TENTACLE.MIN_LENGTH,
        tentacle.restLength - TENTACLE.CONTRACT_SPEED * dt
      );
    } else if (input.isDown()) {
      tentacle.restLength = Math.min(
        TENTACLE.MAX_LENGTH,
        tentacle.restLength + TENTACLE.EXTEND_SPEED * dt
      );
    }

    if (tentacle.isSlippery) {
      tentacle.restLength = Math.min(
        TENTACLE.MAX_LENGTH,
        tentacle.restLength + TENTACLE.SLIP_SPEED * dt
      );
    }
  }

  static solveWrapping(tentacle, collisionMesh) {
    const MAX_POINTS = 24;
    const ropeRadius = COLLISION.INFLATION_RADIUS;
    const { points } = tentacle;

    // Iterative wrap detection
    for (let wrapIter = 0; wrapIter < 4; wrapIter++) {
      let foundIntersection = false;
      
      // Iterate segments
      for (let i = 0; i < points.length - 1; i++) {
        if (points.length >= MAX_POINTS) break;

        const a = points[i];
        const b = points[i + 1];

        const hit = collisionMesh.intersectCapsule(a, b, ropeRadius, false);
        if (hit?.hit && hit.edge) {
          const segLen = a.distance(b);
          const minSafeDist = 4;
          
          // Ignore hits too close to vertices
          if (hit.t * segLen < minSafeDist || (1 - hit.t) * segLen < minSafeDist) continue;

          // Nudge pivot out
          const normal = hit.edge.normal;
          const nudge = normal.multiply(ropeRadius * 1.6);
          const pivotPos = hit.point.add(nudge);

          // Check proximity to prevent hourglass flips
          if (pivotPos.distance(a) < 2 || pivotPos.distance(b) < 2) continue;

          // Insert pivot
          points.splice(i + 1, 0, pivotPos);
          foundIntersection = true;
          break; // Restart loop on geometry change
        }
      }
      if (!foundIntersection) break;
    }
  }

  static solveUnwrapping(tentacle, collisionMesh) {
    const ropeRadius = COLLISION.INFLATION_RADIUS;
    const { points } = tentacle;

    // Check internal pivots (exclude anchor and bowl)
    for (let i = 1; i < points.length - 1; ) {
      const prev = points[i - 1];
      const next = points[i + 1];

      // Check visibility between prev and next
      const hit = collisionMesh.intersectCapsule(prev, next, ropeRadius, false);
      
      if (!hit?.hit) {
        // Path clear, remove pivot
        points.splice(i, 1);
        // Don't increment i, next point shifted down
        continue;
      }
      i++;
    }
  }

  static constrainLength(tentacle, fishbowl, collisionMesh) {
    const totalLength = tentacle.recomputeTotalLength();
    if (totalLength <= 0) return;

    const excess = totalLength - tentacle.restLength;
    const points = tentacle.points;
    const prev = points.at(-2);
    const currentEnd = points.at(-1);
    
    const segVec = currentEnd.subtract(prev);
    const segLen = segVec.magnitude() || 1;
    const dir = segVec.divide(segLen);

    if (excess > 0.5) {
      // Contract
      const correction = Math.min(segLen, excess);
      fishbowl.position = currentEnd.subtract(dir.multiply(correction));

      // Damp velocity along rope
      const velAlong = fishbowl.velocity.dot(dir);
      if (velAlong > 0) {
        fishbowl.velocity = fishbowl.velocity.subtract(dir.multiply(velAlong * 0.95));
      }

    } else if (excess < -0.5) {
      // Extend
      const needed = -excess;
      const desiredMove = Math.min(segLen, needed);
      const targetPos = currentEnd.add(dir.multiply(desiredMove));

      // Guard extension against terrain
      let allowedPos = targetPos;
      
      if (collisionMesh?.intersectCapsule) {
        const hit = collisionMesh.intersectCapsule(
          currentEnd, 
          targetPos, 
          fishbowl.radius, 
          false
        );

        if (hit?.hit && hit.edge) {
          if (hit.t < 0.01) {
            // Blocked immediately
            allowedPos = currentEnd.clone();
            // Reset rest length to actual length to prevent buildup
            tentacle.restLength = totalLength;
          } else {
            // Partial move
            const safeFactor = Math.max(0, Math.min(1, hit.t * 0.9));
            allowedPos = currentEnd.add(dir.multiply(desiredMove * safeFactor));
          }
        }
      }

      fishbowl.position = allowedPos;
      
      // Sync length if we hit something
      if (allowedPos !== targetPos) {
        tentacle.points[tentacle.points.length - 1] = fishbowl.position.clone();
        tentacle.restLength = tentacle.recomputeTotalLength();
      }
    }
  }
}