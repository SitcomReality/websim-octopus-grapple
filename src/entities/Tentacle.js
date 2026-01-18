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

  // Returns the current dynamic anchor used for physics (nearest wrap point or the base anchor)
  getEffectiveAttachPoint() {
    if (!this.attachPoint) return null;
    if (this.wrapPoints.length > 0) {
      // wrapPoints are ordered from near-bowl to near-anchor
      // The bowl swings from the nearest pivot point encountered by the rope.
      return this.wrapPoints[0];
    }
    return this.attachPoint;
  }

  // Mesh-based wrapping: recompute rope pivots every frame using TerrainCollisionMesh.
  updateWrapping(collisionMesh, fishbowlPos, isLoggingEnabled = false) {
    if (!this.isAttached || !this.attachPoint) return;
    if (!collisionMesh) return;

    const previousPivotCount = this.wrapPoints ? this.wrapPoints.length : 0;

    // Always solve from the fishbowl to the original terrain attachment point.
    // This allows the rope to wrap and unwrap dynamically without losing the original stick point.
    const pivots = RopeSolver.solvePath(
      fishbowlPos,
      this.attachPoint,
      collisionMesh,
      64,
      isLoggingEnabled
    );

    // RopeSolver returns plain objects with x/y; convert to Vector2D for consistency
    this.wrapPoints = pivots.map(p => new Vector2D(p.x, p.y));

    const newPivotCount = this.wrapPoints.length;
    this.prevPivotCount = newPivotCount;

    // If the number of pivots changes (wrapping/unwrapping happens),
    // enable a short stabilization window so forces are softened while geometry settles.
    if (newPivotCount !== previousPivotCount) {
      this.stabilizeFrames = 10;
    }

    // Ensure anchorPoint matches the permanent attachment for rendering
    this.anchorPoint = this.attachPoint;

    // Store debug info for renderer to visualize the solver state
    this.lastSolveDebug = {
      bowlPos: fishbowlPos.clone(),
      anchor: this.attachPoint.clone(),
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
    if (!this.isAttached || !this.attachPoint) return 0;
    let total = 0;
    let prev = fishbowlPos;
    // Sum segments: Bowl -> P0 -> P1 -> ... -> AttachPoint
    for (let i = 0; i < this.wrapPoints.length; i++) {
      total += prev.distance(this.wrapPoints[i]);
      prev = this.wrapPoints[i];
    }
    total += prev.distance(this.attachPoint);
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