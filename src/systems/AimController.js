import { Vector2D } from '../utils/Vector2D.js';
import { CONTROLS, AIM } from '../utils/constants.js';

/**
 * Manages aiming logic: manual reticle control and automatic trajectory after swing release.
 */
export class AimController {
  constructor() {
    this.mode = 'MANUAL'; // 'MANUAL' or 'AUTO'
    this.manualReticleAngle = -Math.PI / 4;
    this.autoLaunchAngle = 0;
    this.autoLaunchHorizSign = 1;
  }

  update(fishbowl, tentacle, input, dt) {
    // Return to manual mode when grounded
    if (fishbowl.isGrounded) {
      this.mode = 'MANUAL';
    }

    // Manual aiming input (only when not attached)
    if (this.mode === 'MANUAL' && !tentacle.isAttached) {
      if (input.isUp()) {
        this.manualReticleAngle = Math.max(
          CONTROLS.RETICLE_MIN_ANGLE,
          this.manualReticleAngle - CONTROLS.RETICLE_ROTATION_SPEED * dt
        );
      }
      if (input.isDown()) {
        this.manualReticleAngle = Math.min(
          CONTROLS.RETICLE_MAX_ANGLE,
          this.manualReticleAngle + CONTROLS.RETICLE_ROTATION_SPEED * dt
        );
      }
    }

    // Track horizontal direction changes in AUTO mode
    if (this.mode === 'AUTO' && !tentacle.isActive && !fishbowl.isGrounded) {
      const currentHorizSign = Math.sign(fishbowl.velocity.x) || (fishbowl.facingRight ? 1 : -1);
      if (currentHorizSign !== this.autoLaunchHorizSign) {
        this.autoLaunchAngle = Math.PI - this.autoLaunchAngle;
        this.autoLaunchHorizSign = currentHorizSign;
      }
    }
  }

  getWorldLaunchAngle(fishbowl) {
    if (this.mode === 'MANUAL') {
      return fishbowl.facingRight ? this.manualReticleAngle : Math.PI - this.manualReticleAngle;
    }
    return this.autoLaunchAngle;
  }

  setAutoAimFromSwingRelease(fishbowl, tentacle, collisionMesh) {
    this.mode = 'AUTO';
    const anchor = tentacle.getEffectiveAttachPoint();
    if (!anchor) return;

    const ropeVec = anchor.subtract(fishbowl.position);
    const worldRopeAngle = Math.atan2(ropeVec.y, ropeVec.x);
    const UP = -Math.PI / 2;
    
    let diff = worldRopeAngle - UP;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    
    const limit = AIM.SWING_RELEASE_CLAMP;
    const clampedDiff = Math.max(-limit, Math.min(limit, diff));
    
    const rawAutoAngle = UP - clampedDiff;
    this.autoLaunchAngle = this.biasAutoLaunchAngle(rawAutoAngle, fishbowl, collisionMesh);
    
    const horizSign = Math.sign(fishbowl.velocity.x) || (fishbowl.facingRight ? 1 : -1);
    this.autoLaunchHorizSign = horizSign;
  }

  biasAutoLaunchAngle(angle, fishbowl, collisionMesh) {
    if (!collisionMesh || !collisionMesh.edges || collisionMesh.edges.length === 0) {
      return angle;
    }

    const origin = fishbowl.position;
    const probeLength = fishbowl.radius * 4;
    const delta = 10 * Math.PI / 180;

    const castDistance = (ang) => {
      const dirX = Math.cos(ang);
      const dirY = Math.sin(ang);
      const target = new Vector2D(
        origin.x + dirX * probeLength,
        origin.y + dirY * probeLength
      );
      const hit = collisionMesh.intersectSegment(origin, target);
      if (!hit || !hit.hit || typeof hit.t !== 'number') {
        return probeLength;
      }
      return hit.t * probeLength;
    };

    const distPlus = castDistance(angle + delta);
    const distMinus = castDistance(angle - delta);
    const distCenter = castDistance(angle);

    const bestNeighbor = distPlus > distMinus 
      ? { dist: distPlus, ang: angle + delta } 
      : { dist: distMinus, ang: angle - delta };
    
    if (distCenter >= bestNeighbor.dist * 0.9) {
      return angle;
    }

    return bestNeighbor.ang;
  }

  shouldShowReticle(tentacle) {
    return !tentacle.isActive && this.mode === 'MANUAL';
  }

  getReticleAngle() {
    return this.manualReticleAngle;
  }
}