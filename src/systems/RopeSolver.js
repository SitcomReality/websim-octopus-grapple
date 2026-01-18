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
    let skipCount = 0;
    let finalIter = 0;

    for (let iter = 0; iter < maxIterations; iter++) {
      finalIter = iter;
      if (iter === maxIterations - 1) {
        diagnosticTriggered = true;
        diagnosticData = { iter, type: 'MAX_ITERS' };
      }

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

        if (distSq < MIN_PIVOT_DIST_SQ && normalDot > 0.99) {
          skipCount++;
          const castDir = target.subtract(currentStart).normalize();
          currentStart = currentStart.add(castDir.multiply(5.0));
          continue; 
        }

        if (normalDot > 0.99) {
          pivots.pop();
          consecutiveGrazes++;
          // (d) Grazing + boost growing
          if (isDebugging && consecutiveGrazes > 4) {
            diagnosticTriggered = true;
            diagnosticData = { iter, type: 'GRAZING_LOOP', dot: normalDot, boost: consecutiveGrazes };
          }
        } else {
          consecutiveGrazes = 0;
        }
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

    // (a) Performance and diagnostic summary
    if (isDebugging) {
      const summary = {
        pivots: pivots.length,
        iters: finalIter + 1,
        skips: skipCount,
        bowl: `${bowlPos.x.toFixed(1)},${bowlPos.y.toFixed(1)}`,
        diag: diagnosticData ? diagnosticData.type : 'OK'
      };

      // If anything weird happened, use warn to stand out
      if (diagnosticTriggered || skipCount > 5) {
        console.warn('[ROPEDEBUG-SOLVER]', summary);
      } else {
        console.log('[ROPEDEBUG-SOLVER]', summary);
      }
    }

    return pivots;
  }
}