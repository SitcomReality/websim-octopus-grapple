import { COLLISION, DEBUG } from '../utils/constants.js';

export class RopeSolver {
  /**
   * Solve rope path Fishbowl -> pivots[] -> baseAnchor using iterative line/capsule clipping.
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

    // Treat the rope as a capsule whose radius roughly matches the inflated mesh radius.
    const ropeRadius = COLLISION.INFLATION_RADIUS;
    // How far to push the start point along the edge normal after creating a pivot.
    const EPS_ADVANCE = ropeRadius + 1.0;
    // Thresholds to avoid "laddering" along many tiny edges.
    const MIN_T_FOR_VALID_PIVOT = 0.05;   // 5% along the cast
    const MIN_PIVOT_DIST_SQ = 5 * 5;      // 5px between consecutive pivots

    const pivots = [];
    let currentStart = bowlPos;
    const target = baseAnchor;

    if (DEBUG.ROPE_VERBOSE) {
      console.groupCollapsed && console.groupCollapsed('[RopeSolver] solvePath start');
      console.log('Bowl:', bowlPos, 'Anchor:', baseAnchor, 'MaxIters:', maxIterations);
    }

    for (let iter = 0; iter < maxIterations; iter++) {
      if (DEBUG.ROPE_VERBOSE) console.log(`  Iter ${iter}: casting from`, currentStart, '->', target);

      // 1) Primary: thin segment cast.
      let lineHit = collisionMesh.intersectSegment(currentStart, target, false);

      // 2) Secondary: capsule cast that respects rope thickness.
      let capsuleHit = null;
      if (collisionMesh.intersectCapsule) {
        capsuleHit = collisionMesh.intersectCapsule(currentStart, target, ropeRadius, false);
      }

      // 3) Choose which hit to trust:
      //    - Prefer capsule when it sees a hit and the segment does not.
      //    - When both hit, prefer whichever occurs earlier along the cast.
      let hit = null;
      if (capsuleHit && capsuleHit.hit) {
        if (!lineHit || !lineHit.hit || capsuleHit.t <= lineHit.t) {
          hit = capsuleHit;
          if (DEBUG.ROPE_VERBOSE && DEBUG.ROPE_COMPARE_CAPSULE && (!lineHit || !lineHit.hit)) {
            console.log('[RopeSolver] segment missed but capsule HIT on same cast (using capsule)', { iter, capsuleHit });
          }
        } else {
          hit = lineHit;
        }
      } else if (lineHit && lineHit.hit) {
        hit = lineHit;
      }

      if (!hit || !hit.point || !hit.edge) {
        // Segment from currentStart to target is clear; no more wraps needed.
        if (DEBUG.ROPE_VERBOSE) console.log('  No hit found (segment + capsule), finished at iter', iter);
        break;
      }

      const pivotPoint = hit.point;

      if (DEBUG.ROPE_VERBOSE) {
        console.log('  Hit edge:', hit.edge, 'at point:', pivotPoint, 't:', hit.t);
      }

      // --- Ladder-effect guard: ignore micro-hits very close to the start of the cast.
      if (hit.t < MIN_T_FOR_VALID_PIVOT) {
        if (DEBUG.ROPE_VERBOSE) {
          console.log('  Hit t too small (ladder guard), breaking. t =', hit.t);
        }
        break;
      }

      // --- Deduplicate pivots: don't add if we're effectively on top of the last pivot.
      if (pivots.length > 0) {
        const last = pivots[pivots.length - 1];
        const dxLast = pivotPoint.x - last.x;
        const dyLast = pivotPoint.y - last.y;
        if (dxLast * dxLast + dyLast * dyLast < MIN_PIVOT_DIST_SQ) {
          if (DEBUG.ROPE_VERBOSE) {
            console.log('  Pivot too close to previous (dedup guard), breaking. distSq =', dxLast * dxLast + dyLast * dyLast);
          }
          break;
        }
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
      // tends to move us off the blocking corner while clearing the rope radius.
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