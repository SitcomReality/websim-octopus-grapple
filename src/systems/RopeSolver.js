import { COLLISION } from '../utils/constants.js';

export class RopeSolver {
  /**
   * Solve rope path Fishbowl -> pivots[] -> baseAnchor using iterative line clipping.
   *
   * Geometry-only: we cast from the terrain anchor toward the bowl, and every time we hit
   * an obstacle we:
   *   - record the intersection as a pivot
   *   - advance the start point slightly along the edge normal (into air)
   *   - repeat up to maxIterations or until the segment is unobstructed.
   *
   * We then reverse the resulting list so callers see pivots ordered from near-bowl to near-anchor.
   *
   * @param {Vector2D} bowlPos - fishbowl position
   * @param {Vector2D} baseAnchor - raw attach point on terrain
   * @param {TerrainCollisionMesh} collisionMesh
   * @param {number} maxIterations
   * @returns {{x:number,y:number}[]} pivots from near-bowl to near-anchor
   */
  static solvePath(bowlPos, baseAnchor, collisionMesh, maxIterations = 12) {
    if (!collisionMesh || !collisionMesh.edges || collisionMesh.edges.length === 0) {
      return [];
    }

    const ropeRadius = COLLISION.INFLATION_RADIUS;
    const EPS_ADVANCE = ropeRadius * 1.5;

    // We build pivots starting at the anchor and moving toward the bowl,
    // then reverse them so the final order is from bowl -> ... -> anchor.
    const anchorToBowlPivots = [];
    let currentStart = baseAnchor;
    const target = bowlPos;

    for (let iter = 0; iter < maxIterations; iter++) {
      // Use capsule intersection so the rope is treated as having thickness;
      // this prevents it from being pulled deep into terrain before a hit is registered.
      // We do NOT ignore non-attachable edges here because the rope should wrap around them physically.
      const hit = collisionMesh.intersectCapsule(currentStart, target, ropeRadius, false);
      if (!hit || !hit.hit || !hit.point || !hit.edge) {
        // Segment from currentStart to target is clear; no more wraps needed.
        break;
      }

      const pivotPoint = hit.point;

      // If we're effectively at the target already, stop to avoid degenerate loops.
      const toTargetX = target.x - pivotPoint.x;
      const toTargetY = target.y - pivotPoint.y;
      if (toTargetX * toTargetX + toTargetY * toTargetY < 1e-4) {
        break;
      }

      // Record pivot in order from anchor outward toward the bowl.
      anchorToBowlPivots.push({ x: pivotPoint.x, y: pivotPoint.y });

      // Advance the start point slightly along the edge normal into free space.
      // We use a slightly more aggressive advance to ensure we clear the corner.
      currentStart = pivotPoint.add(hit.edge.normal.multiply(EPS_ADVANCE * 1.2));

      // Safety: if we somehow didn't move meaningfully, bail to avoid infinite loops.
      const moveDx = currentStart.x - pivotPoint.x;
      const moveDy = currentStart.y - pivotPoint.y;
      if (moveDx * moveDx + moveDy * moveDy < 1e-6) {
        break;
      }
    }

    // Reverse to get pivots ordered from near-bowl to near-anchor, as expected by Tentacle.
    const pivots = [];
    for (let i = anchorToBowlPivots.length - 1; i >= 0; i--) {
      pivots.push(anchorToBowlPivots[i]);
    }
    return pivots;
  }
}