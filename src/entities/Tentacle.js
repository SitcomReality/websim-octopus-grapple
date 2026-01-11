import { Vector2D } from '../utils/Vector2D.js';
import { TENTACLE } from '../utils/constants.js';

export class Tentacle {
  constructor() {
    this.isActive = false;
    this.isAttached = false;
    this.attachPoint = null;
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
  }

  attach(point, fishbowlPos, facingAtAttach = true, isSlippery = false) {
    this.isAttached = true;
    this.attachPoint = point.clone();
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

  contractTentacle(dt) {
    if (!this.isAttached) return;
    this.targetLength = Math.max(TENTACLE.MIN_LENGTH, this.targetLength - TENTACLE.CONTRACT_SPEED * dt);
  }

  extendTentacle(dt) {
    if (!this.isAttached) return;
    this.targetLength = Math.min(TENTACLE.MAX_LENGTH, this.targetLength + TENTACLE.EXTEND_SPEED * dt);
  }

  getCurrentLength(fishbowlPos) {
    if (!this.isAttached || !this.attachPoint) return 0;
    return fishbowlPos.distance(this.attachPoint);
  }

  getAngle(fishbowlPos) {
    if (!this.isAttached || !this.attachPoint) return 0;
    const delta = fishbowlPos.subtract(this.attachPoint);
    return Math.atan2(delta.y, delta.x);
  }
}