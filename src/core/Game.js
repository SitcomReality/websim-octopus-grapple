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
import { CONTROLS, PHYSICS, TENTACLE, AUTO_AIM } from '../utils/constants.js';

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
    
    this.reticleAngle = 0;
    this.savedReticleAngle = null; // stores the reticle angle across launches
    this.prevTentacleAttached = false; // track attach state transitions
    this.gameOver = false;

    // Tracks how long we've been airborne to avoid instant auto-aim on brief ground flickers
    this.airTime = 0;
    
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

    // Update simple airborne timer (uses previous frame's grounded state)
    if (this.fishbowl.isGrounded) {
      this.airTime = 0;
    } else {
      this.airTime += dt;
    }

    // Handle reticle aiming logic based on state
    const isSlowMo = timeScale < 0.98; // Margin for floating point
    const isGroundedNoTentacle = this.fishbowl.isGrounded && !this.tentacle.isActive;
    const canManualAim = isSlowMo || isGroundedNoTentacle;

    if (canManualAim) {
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
    } else {
      // When airborne and not in manual-aim mode, update the reticle to show the
      // auto-aim direction based on current velocity so the player sees where
      // the tentacle would fire.
      if (!this.fishbowl.isGrounded && !this.tentacle.isActive) {
        const facing = this.fishbowl.facingRight ? 1 : -1;
        const vx = this.fishbowl.velocity.x;
        const vy = this.fishbowl.velocity.y;
        const epsilon = 1;

        const velAngle = Math.atan2(-vy, facing * Math.max(Math.abs(vx), epsilon));
        const speed = this.fishbowl.velocity.magnitude();

        const defaultAngleRad = - (AUTO_AIM.DEFAULT_ANGLE_DEG * Math.PI) / 180;
        const biasRad = - (AUTO_AIM.UPWARD_BIAS_DEG * Math.PI) / 180;
        const minAngleRad = - (AUTO_AIM.MAX_ANGLE_DEG * Math.PI) / 180;
        const maxAngleRad = - (AUTO_AIM.MIN_ANGLE_DEG * Math.PI) / 180;

        const tAuto = Math.max(0, Math.min(1, speed / AUTO_AIM.SPEED_FULL));
        let angleAuto = defaultAngleRad + (velAngle - defaultAngleRad) * tAuto;
        angleAuto += biasRad;
        angleAuto = Math.max(minAngleRad, Math.min(maxAngleRad, angleAuto));

        // Smoothly lerp the displayed reticle towards the auto angle for visual stability
        const smooth = 0.2;
        this.reticleAngle += (angleAuto - this.reticleAngle) * smooth;
      }
    }

    // Centralized facing direction logic when not attached. 
    // This prevents competing logic in AirControl/GroundControl from causing jitters.
    if (!this.tentacle.isAttached) {
      if (this.input.isLeft()) {
        this.fishbowl.setFacingDirection(false);
      } else if (this.input.isRight()) {
        this.fishbowl.setFacingDirection(true);
      }
    }

    // Handle input states
    const firePressed = this.input.isFire();
    const jumpPressed = this.input.isJump();

    // Handle tentacle firing
    if (firePressed && !this.prevFirePressed && !this.tentacle.isActive) {
      const facing = this.fishbowl.facingRight ? 1 : -1;
      let localAngle = this.reticleAngle;

      // When firing in mid-air, auto-aim based on current velocity and facing
      if (!this.fishbowl.isGrounded) {
        const vx = this.fishbowl.velocity.x;
        const vy = this.fishbowl.velocity.y;
        const epsilon = 1;

        // Direction of movement relative to facing, with up as positive
        const velAngle = Math.atan2(-vy, facing * Math.max(Math.abs(vx), epsilon));
        const speed = this.fishbowl.velocity.magnitude();

        // NOTE: screen Y is down-positive, so "upwards" is negative radians.
        // Flip sign on base angles and set clamp accordingly so airborne shots always aim upward.
        const defaultAngleRad = - (AUTO_AIM.DEFAULT_ANGLE_DEG * Math.PI) / 180;
        const biasRad = - (AUTO_AIM.UPWARD_BIAS_DEG * Math.PI) / 180;
        // Clamp range: more negative = more upward. minClamp = -MAX_ANGLE, maxClamp = -MIN_ANGLE
        const minAngleRad = - (AUTO_AIM.MAX_ANGLE_DEG * Math.PI) / 180;
        const maxAngleRad = - (AUTO_AIM.MIN_ANGLE_DEG * Math.PI) / 180;

        const t = Math.max(0, Math.min(1, speed / AUTO_AIM.SPEED_FULL));
        // Blend velocity direction toward the default upward-forward angle
        let angle = defaultAngleRad + (velAngle - defaultAngleRad) * t;

        // Upward bias (already negative) and clamp to ensure at least MIN_ANGLE above horizontal
        angle += biasRad;
        angle = Math.max(minAngleRad, Math.min(maxAngleRad, angle));

        localAngle = angle;
      }

      // Save the angle actually used for this shot
      this.savedReticleAngle = localAngle;
      const worldAngle = this.fishbowl.facingRight ? localAngle : Math.PI - localAngle;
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
      if (jumpPressed && !this.prevJumpPressed) {
        TentacleControl.disconnect(this.fishbowl, this.tentacle, false);
      } else if (firePressed && !this.prevFirePressed) {
        TentacleControl.disconnect(this.fishbowl, this.tentacle, true);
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