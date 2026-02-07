import { TIME_DILATION } from '../utils/constants.js';

export class TimeController {
  constructor() {
    this.timeScale = 1.0;
    this.targetTimeScale = 1.0;
    this.smoothing = 0.1;
  }

  /**
   * Updates the timescale.
   * When attached, time recovers linearly to 1.0 based on ATTACHED_RECOVERY_RATE.
   */
  update(fishbowlVelocity, fishbowlAngularVelocity, isAttached = false, dt = 0.016) {
    if (isAttached) {
      if (this.timeScale < TIME_DILATION.MAX_SCALE) {
        // Linear increment: lower starting scales take longer to reach 1.0
        this.timeScale = Math.min(
          TIME_DILATION.MAX_SCALE, 
          this.timeScale + TIME_DILATION.ATTACHED_RECOVERY_RATE * dt
        );
      }
      return;
    }

    // Calculate effective speed including rotation
    const linearSpeed = fishbowlVelocity.magnitude();
    const rotationalSpeed = Math.abs(fishbowlAngularVelocity) * TIME_DILATION.ROTATION_MULTIPLIER;
    const effectiveSpeed = linearSpeed + rotationalSpeed;

    // Calculate target time scale based on speed
    if (effectiveSpeed < TIME_DILATION.SPEED_THRESHOLD_MIN) {
      this.targetTimeScale = TIME_DILATION.MAX_SCALE;
    } else if (effectiveSpeed > TIME_DILATION.SPEED_THRESHOLD_MAX) {
      this.targetTimeScale = TIME_DILATION.MIN_SCALE;
    } else {
      const t = (effectiveSpeed - TIME_DILATION.SPEED_THRESHOLD_MIN) / 
                (TIME_DILATION.SPEED_THRESHOLD_MAX - TIME_DILATION.SPEED_THRESHOLD_MIN);
      this.targetTimeScale = TIME_DILATION.MAX_SCALE - 
                            (t * (TIME_DILATION.MAX_SCALE - TIME_DILATION.MIN_SCALE));
    }

    // Smooth transition
    this.timeScale += (this.targetTimeScale - this.timeScale) * this.smoothing;
  }

  getTimeScale() {
    return this.timeScale;
  }
}