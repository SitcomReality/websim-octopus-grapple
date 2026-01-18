import { Vector2D } from '../utils/Vector2D.js';
import { TENTACLE } from '../utils/constants.js';
import { RopeSolver } from '../systems/RopeSolver.js';

export class Tentacle {
  constructor() {
    this.isActive = false;
    this.isAttached = false;

    // Anchor where the tentacle first sticks to terrain
    this.attachPoint = null;
    // Working anchor for wrapping logic (same as attachPoint but kept separately for clarity)
    this.anchorPoint = null;

    // Intermediate wrap points between the fishbowl and the final anchor
    this.wrapPoints = [];

    this.currentLength = 0;
    this.targetLength = 0;
    this.launchAngle = 0;
    this.position = new Vector2D(0, 0); // For rendering during flight

    // Debug: last rope solver input/output for visualization
    this.lastSolveDebug = null;

    // Debug: last spring calculation from TentacleControl
    this.lastSpringDebug = null;

    // Persistent state for physics-based logging
    this.prevRadialVel = 0;
    this.prevSpringMag = 0;
    this.prevPivotCount = 0;

    // Short-lived stabilization window after big wrap topology changes
    // (used to soften forces and clamp radial velocity while pivots settle)
    this.stabilizeFrames = 0;
  }

  launch(from, angle, maxLength) {
    this.isActive = true;
    this.isAttached = false;
    this.position = from.clone();
    this.launchAngle = angle;
    this.currentLength = 0;
    this.targetLength = maxLength;
    this.wrapPoints = [];
    this.attachPoint = null;
    this.anchorPoint = null;
  }

  attach(point, fishbowlPos, facingAtAttach = true, isSlippery = false) {
    this.isAttached = true;
    this.isActive = true;

    // Final terrain anchor
    this.attachPoint = point.clone();
    this.anchorPoint = point.clone();

    // Reset any previous wrapping state
    this.wrapPoints = [];

    // Re-calculate length based on the actual hit point to prevent cable "slack" jumping
    this.currentLength = fishbowlPos.distance(this.attachPoint);
    this.targetLength = this.currentLength;
    this.attachedFacing = !!facingAtAttach;
    this.isSlippery = isSlippery;
  }

  detach() {
    this.isActive = false;
    this.isAttached = false;
    this.attachPoint = null;
    this.anchorPoint = null;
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

    if (this.currentLength >= this.targetLength) {
      this.detach();
      return false;
    }
    return true;
  }

  // Returns the current dynamic anchor used for physics (last wrap point or the base anchor)
  getEffectiveAttachPoint() {
    if (!this.anchorPoint) return null;
    if (this.wrapPoints.length > 0) {
      // wrapPoints are ordered from near-bowl to near-anchor
      return this.wrapPoints[this.wrapPoints.length - 1];
    }
    return this.anchorPoint;
  }

  // Mesh-based wrapping: recompute rope pivots every frame using TerrainCollisionMesh.
  // Physics only uses the last segment; wrapPoints are purely geometric.
  updateWrapping(collisionMesh, fishbowlPos, isLoggingEnabled = false) {
    if (!this.isAttached || !this.anchorPoint) return;
    if (!collisionMesh) return;

    const previousPivotCount = this.wrapPoints ? this.wrapPoints.length : 0;

    // Always solve from the fishbowl to the current terrain anchor,
    // but afterwards we may "promote" a deep wrap pivot to become the new anchor
    // when the original attach point is no longer meaningfully involved in the swing.
    const pivots = RopeSolver.solvePath(
      fishbowlPos,
      this.anchorPoint,
      collisionMesh,
      64,
      isLoggingEnabled
    );

    // RopeSolver returns plain objects with x/y; convert to Vector2D for consistency
    this.wrapPoints = pivots.map(p => new Vector2D(p.x, p.y));

    const newPivotCount = this.wrapPoints.length;
    this.prevPivotCount = newPivotCount;

    // If the number of pivots changes dramatically (e.g. 3 → 1) or unwraps to zero,
    // enable a short stabilization window so forces are softened while geometry reconfigures.
    if (Math.abs(newPivotCount - previousPivotCount) >= 2 || (previousPivotCount > 0 && newPivotCount === 0)) {
      this.stabilizeFrames = 12;
    }

    // Heuristic re-anchoring:
    // When there are several pivots and the last pivot is much closer to the bowl
    // than the original anchor, treat that last pivot as the new anchor and drop the
    // old far segment. This prevents the solver from over-wrapping around terrain
    // using a long, mostly irrelevant initial attach line.
    if (this.wrapPoints.length >= 3) {
      const lastPivot = this.wrapPoints[this.wrapPoints.length - 1];
      const distAnchorToBowl = this.anchorPoint.distance(fishbowlPos);
      const distLastPivotToBowl = lastPivot.distance(fishbowlPos);

      // Only re-anchor when the original anchor is substantially farther from the bowl
      // than the last pivot and when we're not already anchored at that pivot.
      if (
        distAnchorToBowl > distLastPivotToBowl * 1.5 &&
        this.anchorPoint.distance(lastPivot) > 1e-2
      ) {
        // Promote the last pivot to become the new terrain anchor.
        // All earlier pivots remain; the far segment to the old anchor is discarded.
        this.anchorPoint = lastPivot.clone();
        this.wrapPoints = this.wrapPoints.slice(0, this.wrapPoints.length - 1);
      }
    }

    // Store debug info for renderer to visualize the solver state
    this.lastSolveDebug = {
      bowlPos: fishbowlPos.clone(),
      anchor: this.anchorPoint.clone(),
      pivots: this.wrapPoints.map(p => ({ x: p.x, y: p.y }))
    };
  }

  contractTentacle(dt) {
    if (!this.isAttached) return;
    this.targetLength = Math.max(
      TENTACLE.MIN_LENGTH,
      this.targetLength - TENTACLE.CONTRACT_SPEED * dt
    );
  }

  extendTentacle(dt) {
    if (!this.isAttached) return;
    this.targetLength = Math.min(
      TENTACLE.MAX_LENGTH,
      this.targetLength + TENTACLE.EXTEND_SPEED * dt
    );
  }

  getCurrentLength(fishbowlPos) {
    if (!this.isAttached) return 0;
    const anchor = this.getEffectiveAttachPoint();
    if (!anchor) return 0;
    return fishbowlPos.distance(anchor);
  }

  getTotalLength(fishbowlPos) {
    if (!this.isAttached || !this.anchorPoint) return 0;
    let total = 0;
    let lastPoint = this.anchorPoint;
    for (let i = 0; i < this.wrapPoints.length; i++) {
      total += lastPoint.distance(this.wrapPoints[i]);
      lastPoint = this.wrapPoints[i];
    }
    total += lastPoint.distance(fishbowlPos);
    return total;
  }

  getAngle(fishbowlPos) {
    if (!this.isAttached) return 0;
    const anchor = this.getEffectiveAttachPoint();
    if (!anchor) return 0;
    const delta = fishbowlPos.subtract(anchor);
    return Math.atan2(delta.y, delta.x);
  }
}