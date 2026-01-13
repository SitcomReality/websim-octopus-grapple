import { Vector2D } from '../utils/Vector2D.js';
import { TENTACLE, TERRAIN_TYPES } from '../utils/constants.js';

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
      return this.wrapPoints[this.wrapPoints.length - 1];
    }
    return this.anchorPoint;
  }

  // Simple wrapping/unwrapping around terrain corners. Physics only uses the last segment;
  // wrap points are purely geometric.
  updateWrapping(terrain, fishbowlPos) {
    if (!this.isAttached || !this.anchorPoint) return;
    if (!terrain) return;

    const STEP = 6; // Slightly larger step to reduce sensitivity in tight corners
    const MIN_WRAP_DISTANCE = 25; // Be more conservative about creating new wrap points
    const MIN_ANGLE_DEVIATION = 0.35; // Require ~20 degrees of rope direction change to wrap

    // --- Wrapping: check segment from fishbowl to current effective anchor ---
    const currentAnchor = this.getEffectiveAttachPoint();
    if (currentAnchor) {
      const toAnchor = currentAnchor.subtract(fishbowlPos);
      const dist = toAnchor.magnitude();
      if (dist > STEP) {
        const dir = toAnchor.normalize();
        let hitPoint = null;

        for (let d = STEP; d < dist; d += STEP) {
          const pos = fishbowlPos.add(dir.multiply(d));
          const cellType = terrain.getCellAtPosition(pos.x, pos.y);
          if (cellType !== TERRAIN_TYPES.AIR && cellType !== TERRAIN_TYPES.NON_ATTACHABLE) {
            hitPoint = pos;
            break;
          }
        }

        if (hitPoint) {
          // Find the actual corner vertex of the terrain cell hit to make wrapping cleaner
          const approxX = Math.floor(hitPoint.x / terrain.cellSize);
          const approxY = Math.floor(hitPoint.y / terrain.cellSize);
          const quad = terrain.getCellQuad(approxX, approxY);

          if (quad) {
            let bestVert = quad[0];
            let minDist = hitPoint.distance(quad[0]);
            for (let i = 1; i < 4; i++) {
              const d = hitPoint.distance(quad[i]);
              if (d < minDist) {
                minDist = d;
                bestVert = quad[i];
              }
            }

            // Nudge the wrap point slightly outward to prevent immediate self-occlusion during unwrap checks
            const cellCenter = new Vector2D((approxX + 0.5) * terrain.cellSize, (approxY + 0.5) * terrain.cellSize);
            const nudgeDir = bestVert.subtract(cellCenter).normalize();
            const finalWrapPoint = bestVert.add(nudgeDir.multiply(2));

            const lastRef = this.wrapPoints.length
              ? this.wrapPoints[this.wrapPoints.length - 1]
              : this.anchorPoint;

            // Conservative checks: distance threshold and angular deviation check to avoid tiny/negligible wraps
            const distBetweenRefs = lastRef.distance(finalWrapPoint);
            const distFromBowl = fishbowlPos.distance(finalWrapPoint);

            // Angle before (toward lastRef) and after (toward finalWrapPoint)
            const angleBefore = Math.atan2(lastRef.y - fishbowlPos.y, lastRef.x - fishbowlPos.x);
            const angleAfter = Math.atan2(finalWrapPoint.y - fishbowlPos.y, finalWrapPoint.x - fishbowlPos.x);
            let angDiff = Math.abs(angleAfter - angleBefore);
            while (angDiff > Math.PI) angDiff = Math.abs(angDiff - Math.PI * 2);

            // Only add wrap if it is meaningfully different and respects distance minima
            if (distBetweenRefs > MIN_WRAP_DISTANCE &&
                distFromBowl > MIN_WRAP_DISTANCE &&
                angDiff > MIN_ANGLE_DEVIATION) {
              this.wrapPoints.push(finalWrapPoint);
            }
          }
        }
      }
    }

    // --- Unwrapping: if direct line to previous point is clear, remove the last wrap ---
    if (this.wrapPoints.length > 0) {
      const prevRef =
        this.wrapPoints.length > 1
          ? this.wrapPoints[this.wrapPoints.length - 2]
          : this.anchorPoint;

      if (prevRef) {
        const toPrev = prevRef.subtract(fishbowlPos);
        const distPrev = toPrev.magnitude();
        if (distPrev > STEP) {
          const dirPrev = toPrev.normalize();
          let blocked = false;

          for (let d = STEP; d < distPrev - STEP; d += STEP) {
            const pos = fishbowlPos.add(dirPrev.multiply(d));
            const cellType = terrain.getCellAtPosition(pos.x, pos.y);
            if (cellType !== TERRAIN_TYPES.AIR && cellType !== TERRAIN_TYPES.NON_ATTACHABLE) {
              blocked = true;
              break;
            }
          }

          if (!blocked) {
            this.wrapPoints.pop();
          }
        } else {
          // If we're extremely close to the previous reference, unwrap
          this.wrapPoints.pop();
        }
      }
    }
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