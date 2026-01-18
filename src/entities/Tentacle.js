import { Vector2D } from '../utils/Vector2D.js';
import { TENTACLE, COLLISION } from '../utils/constants.js';

export class Tentacle {
  constructor() {
    this.isActive = false;
    this.isAttached = false;

    // Static terrain anchor where the rope first sticks.
    this.attachPoint = null;

    // Chain of rope vertices from anchor to bowl.
    // points[0] is always the anchor; points[points.length - 1] is the bowl.
    this.points = [];

    // Rest (desired) rope length; enforced geometrically each tick.
    this.restLength = 0;

    // For rendering backward-compatibility
    this.anchorPoint = null;
    this.wrapPoints = [];

    // Flight state (before attachment)
    this.currentLength = 0;
    this.launchAngle = 0;
    this.position = new Vector2D(0, 0); // tip while flying

    // Simple flags
    this.isSlippery = false;
  }

  launch(from, angle, maxLength) {
    this.isActive = true;
    this.isAttached = false;
    this.position = from.clone();
    this.launchAngle = angle;
    this.currentLength = 0;
    this.restLength = maxLength;
    this.points = [];
    this.attachPoint = null;
    this.anchorPoint = null;
    this.wrapPoints = [];
  }

  attach(point, fishbowlPos, facingAtAttach = true, isSlippery = false) {
    this.isAttached = true;
    this.isActive = true;

    this.attachPoint = point.clone();
    this.anchorPoint = this.attachPoint.clone();
    this.isSlippery = isSlippery;

    // Initialize rope as a simple two-point chain: anchor -> bowl
    this.points = [
      this.attachPoint.clone(),
      fishbowlPos.clone()
    ];

    // Rest length is the current straight-line distance
    this.restLength = fishbowlPos.distance(this.attachPoint);

    // For rendering, wrap points are all internal vertices (currently none)
    this.wrapPoints = [];
  }

  detach() {
    this.isActive = false;
    this.isAttached = false;
    this.attachPoint = null;
    this.anchorPoint = null;
    this.points = [];
    this.wrapPoints = [];
  }

  updateFlying(fishbowlPos, dt) {
    if (!this.isActive || this.isAttached) return false;

    this.currentLength += TENTACLE.SPEED * dt;
    const direction = new Vector2D(
      Math.cos(this.launchAngle),
      Math.sin(this.launchAngle)
    );
    this.position = fishbowlPos.add(direction.multiply(this.currentLength));

    if (this.currentLength >= this.restLength) {
      this.detach();
      return false;
    }
    return true;
  }

  /**
   * Effective attach point used for swing math: the vertex just before the bowl.
   */
  getEffectiveAttachPoint() {
    if (!this.isAttached || this.points.length < 2) return null;
    // Second-to-last vertex is the pivot the bowl actually hangs from.
    return this.points[this.points.length - 2];
  }

  /**
   * Simple rope simulation and constraint step:
   *  - Keep last point locked to the bowl.
   *  - Raycast each segment against terrain; insert a pivot on hit.
   *  - Enforce total rope length by directly adjusting the bowl position.
   *  - Apply a small damping to bowl velocity.
   */
  updateWrapping(collisionMesh, fishbowl, input, dt) {
    if (!this.isAttached || !collisionMesh || !this.attachPoint) return;

    // Ensure chain is at least anchor -> bowl.
    if (this.points.length < 2) {
      this.points = [
        this.attachPoint.clone(),
        fishbowl.position.clone()
      ];
    }

    // --- 1. Sync last vertex to bowl position ---
    this.points[this.points.length - 1] = fishbowl.position.clone();

    // --- 2. Length adjustments from input (contract/extend) ---
    if (input.isUp()) {
      this.restLength = Math.max(
        TENTACLE.MIN_LENGTH,
        this.restLength - TENTACLE.CONTRACT_SPEED * dt
      );
    } else if (input.isDown()) {
      this.restLength = Math.min(
        TENTACLE.MAX_LENGTH,
        this.restLength + TENTACLE.EXTEND_SPEED * dt
      );
    }

    // Slippery edges allow slow automatic extension
    if (this.isSlippery) {
      this.restLength = Math.min(
        TENTACLE.MAX_LENGTH,
        this.restLength + TENTACLE.SLIP_SPEED * dt
      );
    }

    // --- 3. Robust "Wrap": Insert pivots when segments cut through terrain ---
    // We iterate forward from anchor to bowl to ensure stable pivot discovery.
    // We allow multiple wrap steps per frame for responsiveness.
    const MAX_POINTS = 24;
    const ropeRadius = COLLISION.INFLATION_RADIUS;
    
    for (let wrapIter = 0; wrapIter < 4; wrapIter++) {
      let foundIntersection = false;
      for (let i = 0; i < this.points.length - 1; i++) {
        const a = this.points[i];
        const b = this.points[i + 1];

        // Check if this segment intersects terrain.
        // Include non-attachable surfaces so the rope wraps around them instead of ghosting through.
        const hit = collisionMesh.intersectCapsule(a, b, ropeRadius, false);
        if (hit && hit.hit && hit.point && hit.edge) {
          if (this.points.length >= MAX_POINTS) break;

          // Ignore hits too close to existing vertices to avoid jitter, loops, or self-intersections.
          // Use absolute distance instead of ratio to handle long segments correctly.
          const segLen = a.distance(b);
          const minSafeDist = 4;
          if (hit.t * segLen < minSafeDist || (1 - hit.t) * segLen < minSafeDist) continue;

          // Nudge pivot outward along surface normal.
          const normal = hit.edge.normal;
          const nudge = normal.multiply(ropeRadius * 1.6);
          const pivotPos = new Vector2D(hit.point.x + nudge.x, hit.point.y + nudge.y);

          // Check if this new point is too close to its neighbors to prevent "hourglass" flips
          if (pivotPos.distance(a) < 2 || pivotPos.distance(b) < 2) continue;

          // Insert new pivot between a and b.
          this.points.splice(i + 1, 0, pivotPos);
          foundIntersection = true;
          break; // Restart check with updated chain
        }
      }
      if (!foundIntersection) break;
    }

    // --- 4. Visibility-based "Unwrap": Remove redundant pivots ---
    // A pivot is redundant if the path from its previous neighbor to its next 
    // neighbor is now clear of obstructions. This is much more robust than 
    // collinearity checks and prevents the rope from "hourglassing" by 
    // naturally resolving self-intersecting loops.
    for (let i = 1; i < this.points.length - 1; ) {
      const prev = this.points[i - 1];
      const next = this.points[i + 1];

      // Check if the segment connecting neighbors is clear.
      // We check with full radius against all geometry to prevent clipping when unwrapping.
      const testRadius = ropeRadius;
      const hit = collisionMesh.intersectCapsule(prev, next, testRadius, false);
      
      if (!hit || !hit.hit) {
        // Path is clear! This pivot is no longer needed to keep the rope out of terrain.
        this.points.splice(i, 1);
        // Don't increment i, as the next point has shifted into this index.
        continue;
      }
      i++;
    }

    // --- 5. Enforce rope length by directly adjusting bowl position ---
    const totalLength = this._computeTotalLength();
    if (totalLength > 0) {
      const excess = totalLength - this.restLength;

      // Move the bowl along the last segment to satisfy length.
      const prev = this.points[this.points.length - 2];
      const currentEnd = this.points[this.points.length - 1];
      const segVec = currentEnd.subtract(prev);
      const segLen = segVec.magnitude() || 1;
      const dir = segVec.divide(segLen);
      const available = segLen;

      if (excess > 0.5) {
        // Rope is too long (needs contraction): pull the bowl back toward the pivot.
        const correction = Math.min(available, excess);
        const newEnd = new Vector2D(
          currentEnd.x - dir.x * correction,
          currentEnd.y - dir.y * correction
        );

        fishbowl.position = newEnd;

        // Remove velocity component along the rope direction (damp radial bounce).
        const velAlong = fishbowl.velocity.dot(dir);
        if (velAlong > 0) { // Only damp if moving away
          const velCorrection = dir.multiply(velAlong * 0.95);
          fishbowl.velocity = fishbowl.velocity.subtract(velCorrection);
        }
      } else if (excess < -0.5) {
        // Rope is too short (needs extension): try to let the bowl move away,
        // but prevent it from being pushed into terrain.
        const needed = -excess; // how much longer the rope wants to be
        const desiredMove = Math.min(available, needed);

        // Proposed new end position if we fully extend along the rope direction.
        let newEnd = new Vector2D(
          currentEnd.x + dir.x * desiredMove,
          currentEnd.y + dir.y * desiredMove
        );

        // If we have a collision mesh, guard this movement with a capsule cast.
        if (collisionMesh && collisionMesh.intersectCapsule) {
          const hit = collisionMesh.intersectCapsule(
            currentEnd,
            newEnd,
            fishbowl.radius,
            false // include non-attachable; they still block the bowl
          );

          if (hit && hit.hit && hit.edge) {
            // If the hit is extremely close, cancel extension and clamp restLength
            // so we don't keep trying to push into the obstacle.
            if (hit.t < 0.01) {
              newEnd = currentEnd.clone();
              fishbowl.position = newEnd;
              // Clamp rope target length to the current geometry to avoid repeated pushes
              this.restLength = totalLength;
              // Keep last point synced and bail out.
              this.points[this.points.length - 1] = fishbowl.position.clone();
              this.anchorPoint = this.points[0].clone();
              if (this.points.length > 2) {
                this.wrapPoints = this.points.slice(1, this.points.length - 1).map(p => p.clone());
              } else {
                this.wrapPoints = [];
              }
              this.lastSolveDebug = null;
              return;
            }

            // Otherwise, move only up to just before the collision point.
            const safeFactor = Math.max(0, Math.min(1, hit.t * 0.9));
            const safeMove = desiredMove * safeFactor;
            newEnd = new Vector2D(
              currentEnd.x + dir.x * safeMove,
              currentEnd.y + dir.y * safeMove
            );
          }
        }

        fishbowl.position = newEnd;

        // Since we limited extension to avoid terrain, update the rope's
        // target length to match the actually reachable configuration so
        // we don't accumulate further negative "excess".
        this.points[this.points.length - 1] = fishbowl.position.clone();
        this.restLength = this._computeTotalLength();
      }
    }

    // Keep last point synced after corrections.
    this.points[this.points.length - 1] = fishbowl.position.clone();

    // Update compatibility fields for rendering (maintaining legacy for debug if needed)
    this.anchorPoint = this.points[0].clone();
    if (this.points.length > 2) {
      // Internal vertices as wrap points for secondary UI/overlays
      this.wrapPoints = this.points.slice(1, this.points.length - 1).map(p => p.clone());
    } else {
      this.wrapPoints = [];
    }

    // No solver debug in the simplified system.
    this.lastSolveDebug = null;
  }

  _computeTotalLength() {
    if (this.points.length < 2) return 0;
    let total = 0;
    for (let i = 0; i < this.points.length - 1; i++) {
      total += this.points[i].distance(this.points[i + 1]);
    }
    return total;
  }

  getCurrentLength(fishbowlPos) {
    if (!this.isAttached || this.points.length < 2) return 0;
    const attach = this.getEffectiveAttachPoint();
    if (!attach) return 0;
    return fishbowlPos.distance(attach);
  }

  getTotalLength() {
    return this._computeTotalLength();
  }

  getAngle(fishbowlPos) {
    if (!this.isAttached) return 0;
    const attach = this.getEffectiveAttachPoint();
    if (!attach) return 0;
    const delta = fishbowlPos.subtract(attach);
    return Math.atan2(delta.y, delta.x);
  }
}