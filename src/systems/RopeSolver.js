export class RopeSolver {
  /**
   * Solve rope path Fishbowl -> pivots[] -> baseAnchor using iterative line clipping.
   *
   * Geometry-only: we cast from the bowl toward the anchor, and every time we hit
   * an obstacle we:
   *   - record the intersection as a pivot
   *   - advance the start point slightly along the edge normal (into air)
   *   - repeat up to maxIterations or until the segment is unobstructed.
   *
   * @param {Vector2D} start - fishbowl position
   * @param {Vector2D} baseAnchor - raw attach point on terrain
   * @param {TerrainCollisionMesh} collisionMesh
   * @param {number} maxIterations
   * @returns {Vector2D[]} pivots from near-bowl to near-anchor
   */
  static solvePath(start, baseAnchor, collisionMesh, maxIterations = 8) {
    if (!collisionMesh || !collisionMesh.edges || collisionMesh.edges.length === 0) {
      return [];
    }

    const pivots = [];
    let currentStart = start;
    const target = baseAnchor;
    const EPS_ADVANCE = 2.0;

    for (let iter = 0; iter < maxIterations; iter++) {
      const hit = collisionMesh.intersectSegment(currentStart, target);
      if (!hit || !hit.hit || !hit.point || !hit.edge) {
        // Segment from currentStart to target is clear; no more wraps needed
        break;
      }

      const pivotPoint = hit.point;

      // If we're effectively at the target already, stop to avoid degenerate loops
      const toTargetX = target.x - pivotPoint.x;
      const toTargetY = target.y - pivotPoint.y;
      if (toTargetX * toTargetX + toTargetY * toTargetY < 1e-4) {
        break;
      }

      // Record pivot in order from bowl outward
      pivots.push({ x: pivotPoint.x, y: pivotPoint.y });

      // Advance the start point slightly along the edge normal into free space
      // so the next cast starts just "around" this obstacle instead of re-hitting it.
      currentStart = pivotPoint.add(hit.edge.normal.multiply(EPS_ADVANCE));

      // Safety: if we somehow didn't move meaningfully, bail to avoid infinite loops
      const moveDx = currentStart.x - pivotPoint.x;
      const moveDy = currentStart.y - pivotPoint.y;
      if (moveDx * moveDx + moveDy * moveDy < 1e-6) {
        break;
      }
    }

    return pivots;
  }
}