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
      if (DEBUG.ROPE_VERBOSE) console.log('[RopeSolver] No collision mesh or edges, returning empty pivots');
      return [];
    }

    // We already inflate terrain edges in the collision mesh, so treat the rope as
    // a line segment here; thickness is handled by the inflated geometry.
    const EPS_ADVANCE = COLLISION.INFLATION_RADIUS * 0.75;

    const pivots = [];
    let currentStart = bowlPos;
    const target = baseAnchor;

    if (DEBUG.ROPE_VERBOSE) {
      console.groupCollapsed && console.groupCollapsed('[RopeSolver] solvePath start');
      console.log('Bowl:', bowlPos, 'Anchor:', baseAnchor, 'MaxIters:', maxIterations);
    }

    for (let iter = 0; iter < maxIterations; iter++) {
      if (DEBUG.ROPE_VERBOSE) console.log(`  Iter ${iter}: casting from`, currentStart, '->', target);

      // Cast from current rope start toward the anchor.
      // Do NOT ignore non-attachable edges here – the rope should still wrap
      // physically around them even if it can't stick to them as an anchor.
      const hit = collisionMesh.intersectSegment(currentStart, target, false);

      // Optionally compare to capsule test to detect missed collisions due to thickness assumptions
      if (DEBUG.ROPE_COMPARE_CAPSULE && collisionMesh.intersectCapsule) {
        const cap = collisionMesh.intersectCapsule(currentStart, target, COLLISION.INFLATION_RADIUS, false);
        if ((!hit || !hit.hit) && cap && cap.hit) {
          console.warn('[RopeSolver] segment missed but capsule HIT on same cast', { iter, cap });
        } else if (hit && cap && cap.hit && Math.abs(hit.t - cap.t) > 1e-3) {
          console.log('[RopeSolver] segment vs capsule t mismatch', { iter, segmentT: hit.t, capsuleT: cap.t, segmentEdge: hit.edge, capsuleEdge: cap.edge });
        }
      }

      if (!hit || !hit.hit || !hit.point || !hit.edge) {
        // Segment from currentStart to target is clear; no more wraps needed.
        if (DEBUG.ROPE_VERBOSE) console.log('  No hit found, finished at iter', iter);
        break;
      }

      const pivotPoint = hit.point;

      if (DEBUG.ROPE_VERBOSE) {
        console.log('  Hit edge:', hit.edge, 'at point:', pivotPoint, 't:', hit.t);
      }

      // If we're extremely close to the anchor, further wrapping won't help;
      // bail out to avoid creating degenerate pivots.
      const dx = target.x - pivotPoint.x;
      const dy = target.y - pivotPoint.y;
      if (dx * dx + dy * dy < 1e-3) {
        if (DEBUG.ROPE_VERBOSE) console.log('  Pivot extremely close to anchor, breaking');
        break;
      }

      // Record pivot in order from bowl outward toward the anchor.
      pivots.push({ x: pivotPoint.x, y: pivotPoint.y });

      // Advance the start point slightly along the edge normal into free space.
      // The edge normal points toward air by construction, so nudging along it
      // tends to move us off the blocking corner.
      currentStart = pivotPoint.add(hit.edge.normal.multiply(EPS_ADVANCE));

      if (DEBUG.ROPE_VERBOSE) {
        console.log('  Advanced start to', currentStart, 'using edge normal', hit.edge.normal, 'EPS_ADVANCE', EPS_ADVANCE);
      }

      // Safety: if we somehow didn't move meaningfully, bail to avoid infinite loops.
      const moveDx = currentStart.x - pivotPoint.x;
      const moveDy = currentStart.y - pivotPoint.y;
      if (moveDx * moveDx + moveDy * moveDy < 1e-6) {
        if (DEBUG.ROPE_VERBOSE) console.log('  Move after advance too small, breaking to avoid infinite loop');
        break;
      }
    }

    if (DEBUG.ROPE_VERBOSE) {
      console.log('[RopeSolver] result pivots count:', pivots.length, pivots);
      console.groupEnd && console.groupEnd();
    }

    return pivots;
  }
}