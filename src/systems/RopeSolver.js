import { COLLISION, DEBUG } from '../utils/constants.js';

/**
 * RopeSolver with optional verbose debugging output.
 *
 * Changed: solvePath now returns an object with:
 *   { pivots: [{x,y}, ...], hits: [{ point:{x,y}, edge, t, iter }, ...] }
 * so callers (Tentacle) can display per-iteration intersection points and normals.
 */
export class RopeSolver {
  /**
   * Solve rope path Fishbowl -> pivots[] -> baseAnchor using iterative line clipping.
   *
   * @param {Vector2D} bowlPos
   * @param {Vector2D} baseAnchor
   * @param {TerrainCollisionMesh} collisionMesh
   * @param {number} maxIterations
   * @returns {{pivots:{x:number,y:number}[], hits: Array}} debug info
   */
  static solvePath(bowlPos, baseAnchor, collisionMesh, maxIterations = 16) {
    if (!collisionMesh || !collisionMesh.edges || collisionMesh.edges.length === 0) {
      return { pivots: [], hits: [] };
    }

    const EPS_ADVANCE = COLLISION.INFLATION_RADIUS * 0.75;

    const pivots = [];
    const hits = [];
    let currentStart = bowlPos;
    const target = baseAnchor;

    for (let iter = 0; iter < maxIterations; iter++) {
      const hit = collisionMesh.intersectSegment(currentStart, target, false);
      if (!hit || !hit.hit || !hit.point || !hit.edge) {
        // clear
        break;
      }

      const pivotPoint = hit.point;

      // record hit for debug
      hits.push({
        iter,
        t: hit.t,
        point: { x: pivotPoint.x, y: pivotPoint.y },
        edge: hit.edge
      });

      // avoid degenerate pivot very near anchor
      const dx = target.x - pivotPoint.x;
      const dy = target.y - pivotPoint.y;
      if (dx * dx + dy * dy < 1e-3) {
        break;
      }

      pivots.push({ x: pivotPoint.x, y: pivotPoint.y });

      currentStart = pivotPoint.add(hit.edge.normal.multiply(EPS_ADVANCE));

      const moveDx = currentStart.x - pivotPoint.x;
      const moveDy = currentStart.y - pivotPoint.y;
      if (moveDx * moveDx + moveDy * moveDy < 1e-6) {
        break;
      }
    }

    // Verbose console logging when enabled and there were hits
    if (DEBUG.ROPE_VERBOSE && hits.length > 0) {
      try {
        console.groupCollapsed('[RopeSolver] solvePath', `pivots=${pivots.length}`, bowlPos, baseAnchor);
        for (let i = 0; i < hits.length; i++) {
          const h = hits[i];
          const mat = h.edge && h.edge.material ? h.edge.material : 'unknown';
          console.log(`iter ${h.iter}: t=${h.t.toFixed(3)} point=(${h.point.x.toFixed(1)},${h.point.y.toFixed(1)}) material=${mat}`, h.edge);
        }
        console.groupEnd();
      } catch (e) {
        // swallow logging errors to avoid breaking runtime
      }
    }

    return { pivots, hits };
  }
}