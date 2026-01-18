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
    const shouldLog = DEBUG.ROPE_VERBOSE && isLoggingEnabled;

    if (!collisionMesh || !collisionMesh.edges || collisionMesh.edges.length === 0) {
      if (shouldLog) console.log('[RopeSolver] No collision mesh or edges, returning empty pivots');
      return [];
    }

    // Small helper to format numeric outputs to 2 decimal places for cleaner logs
    const fmtNum = (v) => (typeof v === 'number' ? v.toFixed(2) : v);
    const fmtVec = (v) => (v && typeof v.x === 'number' && typeof v.y === 'number') ? `(${fmtNum(v.x)}, ${fmtNum(v.y)})` : String(v);
    const fmtObj = (o) => {
      if (o === null || o === undefined) return String(o);
      if (typeof o === 'number') return fmtNum(o);
      if (o.x !== undefined && o.y !== undefined) return fmtVec(o);
      const res = {};
      for (const k in o) {
        const val = o[k];
        if (typeof val === 'number') res[k] = fmtNum(val);
        else if (val && val.x !== undefined && val.y !== undefined) res[k] = fmtVec(val);
        else res[k] = val;
      }
      return res;
    };

    // Treat the rope as a capsule whose radius roughly matches the inflated mesh radius.
    const ropeRadius = COLLISION.INFLATION_RADIUS;
    // How far to push the start point along the edge normal after creating a pivot.
    // Reduced to keep start points closer to the actual corners for tighter wrapping.
    const EPS_ADVANCE = 2.0; 
    // Thresholds:
    const PROGRESS_T_EPS = 0.0001;          // Stricter to catch even tiny progress
    const MIN_PIVOT_DIST_SQ = 0.04;        // Stricter deduplication (0.2^2) to allow subtle corner pivots

    const pivots = []; // Each element: { x, y, normal: {x, y} }
    let currentStart = bowlPos;
    const target = baseAnchor;
    let consecutiveGrazes = 0;

    if (shouldLog) {
      console.groupCollapsed && console.groupCollapsed('[RopeSolver] solvePath start');
      console.log('Bowl:', fmtVec(bowlPos), 'Anchor:', fmtVec(baseAnchor), 'MaxIters:', maxIterations, 'ropeRadius:', fmtNum(ropeRadius));
    }

    for (let iter = 0; iter < maxIterations; iter++) {
      if (shouldLog) {
        console.log(`[RopeSolver] Iter ${iter}: cast from ${fmtVec(currentStart)} to ${fmtVec(target)}`);
      }

      // Capsule cast that respects rope thickness (authoritative for wrapping).
      let capsuleHit = null;
      if (collisionMesh.intersectCapsule) {
        capsuleHit = collisionMesh.intersectCapsule(currentStart, target, ropeRadius, false);
      }

      // Optional comparison against thin segment for debugging only.
      if (DEBUG.ROPE_COMPARE_CAPSULE && isLoggingEnabled) {
        const segmentHit = collisionMesh.intersectSegment(currentStart, target, false);
        const segmentT = segmentHit && segmentHit.hit ? segmentHit.t : null;
        const capsuleT = capsuleHit && capsuleHit.hit ? capsuleHit.t : null;
        if (segmentT !== null && capsuleT !== null && Math.abs(segmentT - capsuleT) > 1e-3) {
          console.log('[RopeSolver] segment vs capsule t mismatch', { iter, segmentT: segmentT !== null ? fmtNum(segmentT) : null, capsuleT: capsuleT !== null ? fmtNum(capsuleT) : null });
        }
        if ((!segmentHit || !segmentHit.hit) && capsuleHit && capsuleHit.hit) {
          console.log('[RopeSolver] segment missed but capsule HIT on same cast', { iter, cap: fmtObj(capsuleHit) });
        }
      }

      const hit = (capsuleHit && capsuleHit.hit) ? capsuleHit : null;

      if (!hit || !hit.point || !hit.edge) {
        // Capsule from currentStart to target is clear; no more wraps needed.
        if (shouldLog) console.log(`  No capsule hit found, finished at iter ${iter}`);
        break;
      }

      const pivotPoint = hit.point;

      if (shouldLog) {
        console.log('[RopeSolver] capsuleHit', { iter, t: fmtNum(hit.t), point: fmtVec(pivotPoint), material: hit.edge.material });
      }

      // Deduplicate pivots: don't add if we're effectively on top of the last pivot 
      // AND hitting the same surface. Corners (different normals) are distinct pivots.
      let isGraze = false;
      if (pivots.length > 0) {
        const last = pivots[pivots.length - 1];
        const dxLast = pivotPoint.x - last.x;
        const dyLast = pivotPoint.y - last.y;
        const distSq = dxLast * dxLast + dyLast * dyLast;
        
        // Dot product to check if the surface normal is roughly the same
        const normalDot = hit.edge.normal.x * last.normal.x + hit.edge.normal.y * last.normal.y;

        // If it's a duplicate on the same face, nudge forward more aggressively.
        if (distSq < MIN_PIVOT_DIST_SQ && normalDot > 0.99) {
          if (shouldLog) console.log(`  Skipping near-duplicate pivot on same face (distSq=${fmtNum(distSq)}, dot=${fmtNum(normalDot)})`);
          // Nudge currentStart forward along the cast ray to bypass the sticky spot
          const castDir = target.subtract(currentStart).normalize();
          currentStart = currentStart.add(castDir.multiply(5.0)); // Increased nudge to clear grazing edge
          continue; 
        }

        // GRAZE DETECTION:
        // If we hit the same continuous surface (normal matches) but moved further along,
        // we replace the previous pivot with this one to "slide" along the wall
        // instead of creating a chain of tiny segments.
        if (normalDot > 0.99) {
          isGraze = true;
          if (shouldLog) console.log(`  Grazing same surface (dot=${fmtNum(normalDot)}), sliding pivot forward...`);
          // Remove the previous pivot so we can replace it with the new one
          pivots.pop();
          consecutiveGrazes++;
        } else {
          consecutiveGrazes = 0;
        }
      } else {
        consecutiveGrazes = 0;
      }

      // Progress guard: if we keep hitting almost immediately after start, nudge forward.
      // This is crucial for avoiding getting stuck in "grazing" re-hits.
      if (hit.t < PROGRESS_T_EPS) {
        if (shouldLog) console.log(`  Hit t too small (${fmtNum(hit.t)}), nudging start forward to bypass...`);
        const castDir = target.subtract(currentStart).normalize();
        currentStart = currentStart.add(castDir.multiply(2.0)); // Nudge forward along the rope path
        continue;
      }

      // If we're extremely close to the anchor, further wrapping won't help;
      // bail out to avoid creating degenerate pivots.
      const dx = target.x - pivotPoint.x;
      const dy = target.y - pivotPoint.y;
      if (dx * dx + dy * dy < 1e-2) {
        if (shouldLog) console.log('  Pivot extremely close to anchor, breaking');
        break;
      }

      // Record pivot in order from bowl outward toward the anchor.
      // Store the normal so we can compare it in the next iteration's dedup check.
      pivots.push({ 
        x: pivotPoint.x, 
        y: pivotPoint.y, 
        normal: { x: hit.edge.normal.x, y: hit.edge.normal.y } 
      });

      // Advance the start point along the edge normal into free space.
      // We also add a small nudge along the direction of the cast to help "turn the corner"
      // and ensure the next cast starts slightly further along the path.
      const castDir = target.subtract(currentStart).normalize();
      
      // Calculate tangent direction along the edge that aligns with cast direction.
      // This "walks" the solver along the edge to find the corner faster.
      const tangent = new Vector2D(-hit.edge.normal.y, hit.edge.normal.x);
      const tangentSide = tangent.dot(castDir) > 0 ? 1 : -1;
      const walkDir = tangent.multiply(tangentSide);

      // Dynamic advance: if we are grazing, step forward much faster to find the corner
      const grazeBoost = consecutiveGrazes > 0 ? (consecutiveGrazes * 4.0) : 0;
      const totalTangentAdvance = (EPS_ADVANCE * 0.5) + grazeBoost;

      currentStart = pivotPoint
        .add(hit.edge.normal.multiply(EPS_ADVANCE))
        .add(walkDir.multiply(totalTangentAdvance)); // Add tangential walk component

      if (shouldLog) {
        console.log(`  Advanced start to ${fmtVec(currentStart)} using edge normal ${fmtVec(hit.edge.normal)} EPS_ADVANCE ${fmtNum(EPS_ADVANCE)} + Boost ${fmtNum(grazeBoost)}`);
      }

      // Safety: if we somehow didn't move meaningfully, bail to avoid infinite loops.
      const moveDx = currentStart.x - pivotPoint.x;
      const moveDy = currentStart.y - pivotPoint.y;
      if (moveDx * moveDx + moveDy * moveDy < 1e-6) {
        if (shouldLog) console.log('  Move after advance too small, breaking to avoid infinite loop');
        break;
      }
    }

    if (shouldLog) {
      // Format pivots for concise output
      const fmtPivots = pivots.map(p => `(${fmtNum(p.x)}, ${fmtNum(p.y)})`);
      console.log('[RopeSolver] result pivots count:', pivots.length, fmtPivots);
      console.groupEnd && console.groupEnd();
    }

    return pivots;
  }
}