import { COLLISION, DEBUG } from '../utils/constants.js';

export class RopeSolver {
  /**
   * Solve rope path Fishbowl -> pivots[] -> baseAnchor using iterative line clipping.
   *
   * Geometry-only: we cast from the bowl toward the terrain anchor, and every time we hit
   * an obstacle we:
   *   - record the intersection as a pivot
   *   - advance the start point slightly along the edge normal (into air)
   *   - repeat up to maxIterations or until the segment is unobstructed.
   *
   * The returned pivots are ordered from near-bowl to near-anchor, matching Tentacle expectations.
   *
   * @param {Vector2D} bowlPos - fishbowl position
   * @param {Vector2D} baseAnchor - raw attach point on terrain
   * @param {TerrainCollisionMesh} collisionMesh
   * @param {number} maxIterations
   * @returns {{x:number,y:number}[]} pivots from near-bowl to near-anchor
   */
  static solvePath(bowlPos, baseAnchor, collisionMesh, maxIterations = 16) {
    if (!collisionMesh || !collisionMesh.edges || collisionMesh.edges.length === 0) {
      return [];
    }

    // We already inflate terrain edges in the collision mesh, so treat the rope as
    // a line segment here; thickness is handled by the inflated geometry.
    const EPS_ADVANCE = COLLISION.INFLATION_RADIUS * 0.75;

    const pivots = [];
    let currentStart = bowlPos;
    const target = baseAnchor;

    for (let iter = 0; iter < maxIterations; iter++) {
      // Cast from current rope start toward the anchor.
      // Do NOT ignore non-attachable edges here – the rope should still wrap
      // physically around them even if it can't stick to them as an anchor.
      const hit = collisionMesh.intersectSegment(currentStart, target, false);
      if (!hit || !hit.hit || !hit.point || !hit.edge) {
        // Segment from currentStart to target is clear; no more wraps needed.
        break;
      }

      const pivotPoint = hit.point;

      // If we're extremely close to the anchor, further wrapping won't help;
      // bail out to avoid creating degenerate pivots.
      const dx = target.x - pivotPoint.x;
      const dy = target.y - pivotPoint.y;
      if (dx * dx + dy * dy < 1e-3) {
        break;
      }

      // Record pivot in order from bowl outward toward the anchor.
      pivots.push({ x: pivotPoint.x, y: pivotPoint.y });

      // Advance the start point slightly along the edge normal into free space.
      // The edge normal points toward air by construction, so nudging along it
      // tends to move us off the blocking corner.
      currentStart = pivotPoint.add(hit.edge.normal.multiply(EPS_ADVANCE));

      // Safety: if we somehow didn't move meaningfully, bail to avoid infinite loops.
      const moveDx = currentStart.x - pivotPoint.x;
      const moveDy = currentStart.y - pivotPoint.y;
      if (moveDx * moveDx + moveDy * moveDy < 1e-6) {
        break;
      }
    }

    return pivots;
  }
}