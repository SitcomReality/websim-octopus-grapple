import { TIME_DILATION } from '../utils/constants.js';

export class TimeController {
  constructor() {
    this.timeScale = 1.0;
    this.targetTimeScale = 1.0;
    this.smoothing = 0.1;
    // smoothing to use when tentacle is attached for quicker ease back to 1.0
    this.attachedSmoothing = 0.4;
  }

  // added isAttached flag - when true, ignore speed and ease toward normal time
  update(fishbowlVelocity, fishbowlAngularVelocity, isAttached = false) {
    if (isAttached) {
      // Force target to normal time and use faster smoothing for a quick but smooth return
      this.targetTimeScale = TIME_DILATION.MAX_SCALE;
      const smooth = this.attachedSmoothing;
      this.timeScale += (this.targetTimeScale - this.timeScale) * smooth;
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