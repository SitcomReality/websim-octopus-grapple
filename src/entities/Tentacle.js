import { Vector2D } from '../utils/Vector2D.js';
import { TENTACLE } from '../utils/constants.js';

export class Tentacle {
  constructor() {
    this.isActive = false;
    this.isAttached = false;
    this.attachPoint = null;
    this.points = [];
    this.restLength = 0;
    this.anchorPoint = null;
    this.wrapPoints = [];
    this.currentLength = 0;
    this.launchAngle = 0;
    this.position = new Vector2D(0, 0);
    this.isSlippery = false;
    
    // Caching for performance
    this._cachedTotalLength = 0;
    this._lengthDirty = true;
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
    this._lengthDirty = true;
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
    this.updateDebugPoints();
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
    return this.points.at(-2);
  }

  /**
   * Called by RopeSolver when points are modified to sync debug fields and dirty cache
   */
  onPointsModified() {
    this.updateDebugPoints();
  }

  updateDebugPoints() {
    if (this.points.length > 0) {
      this.anchorPoint = this.points[0].clone();
      if (this.points.length > 2) {
        this.wrapPoints = this.points.slice(1, -1).map(p => p.clone());
      } else {
        this.wrapPoints = [];
      }
    }
    this._lengthDirty = true;
  }

  recomputeTotalLength() {
    if (this.points.length < 2) return 0;
    let total = 0;
    for (let i = 0; i < this.points.length - 1; i++) {
      total += this.points[i].distance(this.points[i + 1]);
    }
    this._cachedTotalLength = total;
    this._lengthDirty = false;
    return total;
  }

  getCurrentLength(fishbowlPos) {
    if (!this.isAttached || this.points.length < 2) return 0;
    const attach = this.getEffectiveAttachPoint();
    return attach ? fishbowlPos.distance(attach) : 0;
  }

  getTotalLength() {
    if (this._lengthDirty) {
      this.recomputeTotalLength();
    }
    return this._cachedTotalLength;
  }

  getAngle(fishbowlPos) {
    if (!this.isAttached) return 0;
    const attach = this.getEffectiveAttachPoint();
    if (!attach) return 0;
    return Math.atan2(fishbowlPos.y - attach.y, fishbowlPos.x - attach.x);
  }
}