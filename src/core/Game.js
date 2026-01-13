import { Fishbowl } from '../entities/Fishbowl.js';
import { Tentacle } from '../entities/Tentacle.js';
import { Level } from '../level/Level.js';
import { PhysicsEngine } from './PhysicsEngine.js';
import { TimeController } from './TimeController.js';
import { CollisionDetector } from '../systems/CollisionDetector.js';
import { Renderer } from '../systems/Renderer.js';
import { Camera } from '../systems/Camera.js';
import { BackgroundSystem } from '../systems/BackgroundSystem.js';
import { InputManager } from '../systems/InputManager.js';
import { GroundControl } from '../controls/GroundControl.js';
import { AirControl } from '../controls/AirControl.js';
import { TentacleControl } from '../controls/TentacleControl.js';
import { Vector2D } from '../utils/Vector2D.js';
import { CONTROLS, PHYSICS, TENTACLE, AIM } from '../utils/constants.js';

export class Game {
  constructor(canvas) {
    this.renderer = new Renderer(canvas);
    this.input = new InputManager();
    this.physics = new PhysicsEngine();
    this.timeController = new TimeController();
    
    this.level = Level.createTestLevel();
    this.collisionDetector = new CollisionDetector(this.level.terrain);
    
    // Setup Camera
    this.camera = new Camera(canvas.width, canvas.height);
    this.camera.setLevelSize(this.level.width, this.level.height);

    // Setup Background
    const bgCanvas = document.getElementById('bg-canvas');
    this.backgroundSystem = new BackgroundSystem(bgCanvas);
    this.backgroundSystem.generate(this.level.width);

    this.fishbowl = new Fishbowl(this.level.startPosition.x, this.level.startPosition.y);
    this.tentacle = new Tentacle();
    
    this.reticleAngle = -Math.PI / 4; // Default to 45 degrees up
    this.savedReticleAngle = null; 
    this.prevTentacleAttached = false;
    this.gameOver = false;
    
    this.aimMode = 'MANUAL'; // 'MANUAL' | 'LOCKED'
    this.groundStationaryTime = 0;
    
    this.prevFirePressed = false;
    this.prevJumpPressed = false;
  }

  update(dt) {
    if (this.gameOver) return;

    // Update time dilation; if tentacle is attached, time is eased back toward 1.0
    this.timeController.update(this.fishbowl.velocity, this.fishbowl.angularVelocity, this.tentacle.isAttached);
    const timeScale = this.timeController.getTimeScale();
    const scaledDt = dt * timeScale;

    // Update Camera
    this.camera.follow(this.fishbowl, dt);
    
    // Update Background
    this.backgroundSystem.update(dt, timeScale);

    // AIMING STATE MACHINE
    // If stationary on ground for a moment, unlock manual aim.
    // When returning to MANUAL, ensure the reticle uses the last set auto-aim
    // but mirrored/clamped so it stays on the correct side (180° range).
    if (this.fishbowl.isGrounded && this.fishbowl.velocity.magnitude() < AIM.STATIONARY_VELOCITY) {
      this.groundStationaryTime += dt;
      if (this.groundStationaryTime > AIM.GROUND_RESET_DELAY) {
        // Transition to manual aim. Preserve the last auto/locked angle,
        // but mirror it to match current facing and clamp to allowed local range.
        // Convert current stored local angle into a world angle and then back into
        // a local angle relative to current facing to ensure it sits on the correct side.
        // If reticle was previously locked by swing, this.reticleAngle already holds that local value.
        // Calculate worldAngle corresponding to stored local angle (interpreting stored value as local).
        let storedLocal = this.reticleAngle;
        // Derive world angle from stored local and the facing that was used when it was set.
        // If there's no ambiguity, we just recompute local for current facing:
        let mirroredLocal;
        if (this.fishbowl.facingRight) {
          // Local is as-is for right-facing
          mirroredLocal = storedLocal;
        } else {
          // For left-facing, mirror the local angle across vertical: local' = PI - world
          // But since storedLocal may already be a local for the previous facing, this mirrors it into current-facing local space.
          mirroredLocal = Math.PI - storedLocal;
        }
        // Clamp into the strict per-side 180° range
        const minA = CONTROLS.RETICLE_MIN_ANGLE;
        const maxA = CONTROLS.RETICLE_MAX_ANGLE;
        if (mirroredLocal < minA) mirroredLocal = minA;
        if (mirroredLocal > maxA) mirroredLocal = maxA;
        this.reticleAngle = mirroredLocal;

        this.aimMode = 'MANUAL';
      }
    } else {
      this.groundStationaryTime = 0;
    }

    // Manual Aiming Input
    if (this.aimMode === 'MANUAL') {
      if (this.input.isUp()) {
        this.reticleAngle = Math.max(
          CONTROLS.RETICLE_MIN_ANGLE,
          this.reticleAngle - CONTROLS.RETICLE_ROTATION_SPEED * scaledDt
        );
      }
      if (this.input.isDown()) {
        this.reticleAngle = Math.min(
          CONTROLS.RETICLE_MAX_ANGLE,
          this.reticleAngle + CONTROLS.RETICLE_ROTATION_SPEED * scaledDt
        );
      }
    }

    // Centralized facing direction logic.
    // We allow changing facing if grounded, OR if in manual aim mode and not currently swinging.
    const isMovingHorizontal = this.input.isLeft() || this.input.isRight();
    const canChangeFacing = this.fishbowl.isGrounded || (this.aimMode === 'MANUAL' && !this.tentacle.isAttached);
    
    if (canChangeFacing && isMovingHorizontal) {
      const wantRight = this.input.isRight();
      this.fishbowl.setFacingDirection(wantRight);
      
      // If we are grounded and moving, immediately break out of LOCKED aim mode
      if (this.fishbowl.isGrounded) {
        this.aimMode = 'MANUAL';
      }
    }

    // Handle input states
    const firePressed = this.input.isFire();
    const jumpPressed = this.input.isJump();

    // Handle tentacle firing
    if (firePressed && !this.prevFirePressed && !this.tentacle.isActive) {
      // Use the current reticle angle (whether manual or locked)
      // Convert local reticle angle to world angle based on facing
      const worldAngle = this.fishbowl.facingRight ? this.reticleAngle : Math.PI - this.reticleAngle;
      
      this.savedReticleAngle = this.reticleAngle;
      this.tentacle.launch(this.fishbowl.position, worldAngle, TENTACLE.MAX_LENGTH);
    }

    // Update tentacle
    if (this.tentacle.isActive && !this.tentacle.isAttached) {
      const stillFlying = this.tentacle.updateFlying(this.fishbowl.position, scaledDt);
      if (stillFlying) {
        // Check for intersection anywhere along the growing segment, not just the tip
        const collision = this.collisionDetector.checkTentacleSegment(this.fishbowl.position, this.tentacle.position);
        if (collision.hit && collision.canAttach) {
          this.tentacle.attach(collision.point, this.fishbowl.position, this.fishbowl.facingRight, collision.isSlippery);
        } else if (collision.hit && !collision.canAttach) {
          // Hit non-attachable terrain (like a No-Attach zone), retract immediately
          this.tentacle.detach();
        }
      }
    }

    // Apply controls based on state
    if (this.tentacle.isAttached) {
      TentacleControl.apply(this.fishbowl, this.tentacle, this.input, scaledDt);
      
      // After physics, update terrain wrapping/unwrapping along the rope
      this.tentacle.updateWrapping(this.level.terrain, this.fishbowl.position);

      // Handle disconnect
      const doJumpDisconnect = jumpPressed && !this.prevJumpPressed;
      const doFireDisconnect = firePressed && !this.prevFirePressed;

      if (doJumpDisconnect || doFireDisconnect) {
        // LOCK AIMING ANGLE based on rope geometry
        const anchor = this.tentacle.getEffectiveAttachPoint();
        if (anchor) {
          const ropeVec = anchor.subtract(this.fishbowl.position);
          const worldRopeAngle = Math.atan2(ropeVec.y, ropeVec.x);
          
          // Determine the "Vertical" up angle
          const UP = -Math.PI / 2;
          
          // Calculate deviation from UP
          let diff = worldRopeAngle - UP;
          // Normalize to -PI..PI
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          
          // Clamp to the swing release limit
          const limit = AIM.SWING_RELEASE_CLAMP;
          const clampedDiff = Math.max(-limit, Math.min(limit, diff));
          
          // The target world angle is the mirror of the rope angle across the vertical axis
          const targetWorldAngle = UP - clampedDiff;
          
          // Convert World Angle to Local Angle (relative to facing) for storage.
          // Firing logic uses: worldAngle = facingRight ? reticleAngle : PI - reticleAngle
          let targetLocalAngle;
          if (this.fishbowl.facingRight) {
            targetLocalAngle = targetWorldAngle;
          } else {
            targetLocalAngle = Math.PI - targetWorldAngle;
          }
          
          // Normalize targetLocalAngle to [-PI, PI]
          while (targetLocalAngle > Math.PI) targetLocalAngle -= Math.PI * 2;
          while (targetLocalAngle < -Math.PI) targetLocalAngle += Math.PI * 2;
          
          this.reticleAngle = targetLocalAngle;
          this.aimMode = 'LOCKED';
        }
        
        TentacleControl.disconnect(this.fishbowl, this.tentacle, doFireDisconnect);
      }
      
      this.physics.applyFriction(this.fishbowl, PHYSICS.TENTACLE_FRICTION);
      this.physics.applyAngularFriction(this.fishbowl, PHYSICS.SWING_ANGULAR_FRICTION);
      
      // Still apply gravity during swing to pull you down the arc
      this.physics.applyGravity(this.fishbowl, scaledDt);
    } else if (this.fishbowl.isGrounded) {
      GroundControl.apply(this.fishbowl, this.input, scaledDt);
      this.physics.applyFriction(this.fishbowl, PHYSICS.GROUND_FRICTION);
      this.fishbowl.angularVelocity *= 0.9;
    } else {
      AirControl.apply(this.fishbowl, this.input, scaledDt);
      this.physics.applyGravity(this.fishbowl, scaledDt);
      this.physics.applyFriction(this.fishbowl, PHYSICS.AIR_FRICTION);
      this.fishbowl.angularVelocity *= 0.98;
    }

    // Update physics
    this.fishbowl.update(scaledDt);
    this.physics.integrateVelocity(this.fishbowl, scaledDt);
    this.physics.integrateAngularVelocity(this.fishbowl, scaledDt);

    // Collision detection
    this.collisionDetector.checkFishbowlTerrain(this.fishbowl);

    // Check game over
    if (this.level.isOutOfBounds(this.fishbowl.position)) {
      this.gameOver = true;
    }

    // Store input states for next frame
    this.prevFirePressed = firePressed;
    this.prevJumpPressed = jumpPressed;
    // Track tentacle attach state for transition detection
    this.prevTentacleAttached = this.tentacle.isAttached;
  }

  render() {
    this.backgroundSystem.render(this.camera);
    
    this.renderer.clear();
    this.renderer.renderTerrain(this.level.terrain, this.camera);
    this.renderer.renderEntities(this.level, this.camera);
    this.renderer.renderFishbowl(this.fishbowl, this.camera);
    this.renderer.renderTentacle(this.tentacle, this.fishbowl, this.camera);
    
    // Show reticle if not flying, OR if in slow-mo while swinging (to allow mid-swing aiming)
    const isSlowMo = this.timeController.getTimeScale() < 0.98;
    if (!this.tentacle.isActive || (this.tentacle.isAttached && isSlowMo)) {
      this.renderer.renderReticle(this.fishbowl, this.reticleAngle, this.camera);
    }

    // Check if reached finish
    const distToFinish = this.fishbowl.position.distance(this.level.finishPosition);
    if (distToFinish < 30) {
      const debugInfo = 'LEVEL COMPLETE! Press ESC for menu';
      this.renderer.renderDebug(debugInfo);
      return;
    }

    // Debug info
    const debugInfo = `
      Time Scale: ${this.timeController.timeScale.toFixed(2)}
      Velocity: ${this.fishbowl.velocity.magnitude().toFixed(1)}
      Angular Vel: ${this.fishbowl.angularVelocity.toFixed(2)}
      State: ${this.tentacle.isAttached ? 'Swinging' : this.fishbowl.isGrounded ? 'Grounded' : 'Airborne'}
      ${this.gameOver ? 'GAME OVER' : ''}
    `;
    this.renderer.renderDebug(debugInfo);
  }
}