import { COLLISION, DEBUG } from '../utils/constants.js';
import { Vector2D } from '../utils/Vector2D.js';

export class RopeSolver {
  /**
   * Solve rope path Fishbowl -> pivots[] -> baseAnchor using iterative capsule clipping.
   *
   * Geometry-only: we cast from the bowl toward the terrain anchor, and every time we hit
   * an obstacle we:
   *   - record the intersection as a pivot
   *   - advance the start point slightly along the edge normal (into air)
   *   - repeat up to maxIterations or until the capsule is unobstructed.
   *
   * The returned pivots are ordered from near-bowl to near-anchor, matching Tentacle expectations.
   *
   * @param {Vector2D} bowlPos - fishbowl position
   * @param {Vector2D} baseAnchor - raw attach point on terrain
   * @param {TerrainCollisionMesh} collisionMesh
   * @param {number} maxIterations
   * @returns {{x:number,y:number}[]} pivots from near-bowl to near-anchor
   */
  static solvePath(bowlPos, baseAnchor, collisionMesh, maxIterations = 64, isLoggingEnabled = false) {
    const isDebugging = DEBUG.ROPE_VERBOSE && isLoggingEnabled;

    if (!collisionMesh || !collisionMesh.edges || collisionMesh.edges.length === 0) return [];

    const ropeRadius = COLLISION.INFLATION_RADIUS;
    const EPS_ADVANCE = 2.0; 
    const PROGRESS_T_EPS = 0.0001;
    const MIN_PIVOT_DIST_SQ = 0.04;

    const pivots = [];
    let currentStart = bowlPos;
    const target = baseAnchor;
    let consecutiveGrazes = 0;
    
    // For aggregate diagnostic report if useful
    let diagnosticTriggered = false;
    let diagnosticData = null;

    for (let iter = 0; iter < maxIterations; iter++) {
      const capsuleHit = collisionMesh.intersectCapsule(currentStart, target, ropeRadius, false);
      const segmentHit = collisionMesh.intersectSegment(currentStart, target, false);
      
      const hit = (capsuleHit && capsuleHit.hit) ? capsuleHit : null;

      // (e) Capsule hit almost on the anchor check
      if (isDebugging && segmentHit && segmentHit.hit && hit && hit.hit) {
        if (segmentHit.t > 0.9 && hit.t < 0.02) {
          diagnosticTriggered = true;
          diagnosticData = { iter, type: 'NEAR_ANCHOR_CLIPPING', segmentT: segmentHit.t, capsuleT: hit.t };
        }
      }

      if (!hit || !hit.point || !hit.edge) break;

      const pivotPoint = hit.point;
      let normalDot = 1.0;

      if (pivots.length > 0) {
        const last = pivots[pivots.length - 1];
        const dxLast = pivotPoint.x - last.x;
        const dyLast = pivotPoint.y - last.y;
        const distSq = dxLast * dxLast + dyLast * dyLast;
        normalDot = hit.edge.normal.x * last.normal.x + hit.edge.normal.y * last.normal.y;

        // If hitting the same spot/face, skip forward to avoid infinite loop
        if (distSq < MIN_PIVOT_DIST_SQ || (normalDot > 0.999 && distSq < 100)) {
          const castDir = target.subtract(currentStart).normalize();
          currentStart = currentStart.add(castDir.multiply(5.0));
          consecutiveGrazes++;
          if (isDebugging && consecutiveGrazes > 5) {
            diagnosticTriggered = true;
            diagnosticData = { iter, type: 'SAME_FACE_STUCK', distSq: distSq.toFixed(2), dot: normalDot.toFixed(3) };
          }
          continue; 
        }
        consecutiveGrazes = 0;
      } else {
        consecutiveGrazes = 0;
      }

      if (hit.t < PROGRESS_T_EPS) {
        const castDir = target.subtract(currentStart).normalize();
        currentStart = currentStart.add(castDir.multiply(2.0));
        continue;
      }

      const dx = target.x - pivotPoint.x;
      const dy = target.y - pivotPoint.y;
      if (dx * dx + dy * dy < 1e-2) break;

      pivots.push({ 
        x: pivotPoint.x, 
        y: pivotPoint.y, 
        normal: { x: hit.edge.normal.x, y: hit.edge.normal.y } 
      });

      const castDir = target.subtract(currentStart).normalize();
      const tangent = new Vector2D(-hit.edge.normal.y, hit.edge.normal.x);
      const tangentSide = tangent.dot(castDir) > 0 ? 1 : -1;
      const walkDir = tangent.multiply(tangentSide);

      const grazeBoost = consecutiveGrazes > 0 ? (consecutiveGrazes * 4.0) : 0;
      const totalTangentAdvance = (EPS_ADVANCE * 0.5) + grazeBoost;

      currentStart = pivotPoint
        .add(hit.edge.normal.multiply(EPS_ADVANCE))
        .add(walkDir.multiply(totalTangentAdvance));

      const moveDx = currentStart.x - pivotPoint.x;
      const moveDy = currentStart.y - pivotPoint.y;
      if (moveDx * moveDx + moveDy * moveDy < 1e-6) break;
    }

    // Enhanced diagnostic logging for solver failure or instability
    if (isDebugging) {
      const iterLimitReached = (pivots.length >= maxIterations - 1);
      if (diagnosticTriggered || iterLimitReached) {
        console.warn('[ROPEDEBUG-SOLVER]', {
          type: iterLimitReached ? 'MAX_ITERS_REACHED' : diagnosticData?.type,
          pivots: pivots.length,
          data: diagnosticData,
          bowl: `${bowlPos.x.toFixed(1)},${bowlPos.y.toFixed(1)}`,
          anchor: `${target.x.toFixed(1)},${target.y.toFixed(1)}`
        });
      }
    }

    return pivots;
  }
}