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
import { CONTROLS, PHYSICS, TENTACLE, AIM, DEBUG } from '../utils/constants.js';

export class Game {
  constructor(canvas) {
    this.renderer = new Renderer(canvas);
    this.input = new InputManager();
    this.physics = new PhysicsEngine();
    this.timeController = new TimeController();
    
    this.level = Level.createTestLevel();
    this.level.buildSDF();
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
    
    this.manualReticleAngle = -Math.PI / 4; // Local angle (-PI/2 up to PI/2 down)
    this.autoLaunchAngle = 0; // World angle used for post-swing airtime
    this.autoLaunchHorizSign = 1; // Stored horizontal sign when auto angle was set (1 or -1)
    this.prevTentacleAttached = false;
    this.gameOver = false;
    this.activeKeyFragments = [...this.level.keyFragments];
    
    this.aimMode = 'MANUAL'; // 'MANUAL' (reticle) | 'AUTO' (fixed trajectory from swing)
    
    this.prevFirePressed = false;
    this.prevJumpPressed = false;

    // Debug toggles
    this.debugFreezeRope = false;
    this.debugTimeScaleIndex = 0;
    this.debugTimeScales = [1, 0.25, 0.05];
    this.prevDebugF1 = false;
    this.prevDebugF2 = false;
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
    // Return to manual mode immediately upon grounding
    if (this.fishbowl.isGrounded) {
      this.aimMode = 'MANUAL';
    }

    // Manual Aiming Input: Only updates while grounded (or in standard manual air)
    if (this.aimMode === 'MANUAL' && !this.tentacle.isAttached) {
      if (this.input.isUp()) {
        this.manualReticleAngle = Math.max(
          CONTROLS.RETICLE_MIN_ANGLE,
          this.manualReticleAngle - CONTROLS.RETICLE_ROTATION_SPEED * scaledDt
        );
      }
      if (this.input.isDown()) {
        this.manualReticleAngle = Math.min(
          CONTROLS.RETICLE_MAX_ANGLE,
          this.manualReticleAngle + CONTROLS.RETICLE_ROTATION_SPEED * scaledDt
        );
      }
    }

    // Centralized facing direction logic.
    const isMovingHorizontal = this.input.isLeft() || this.input.isRight();
    const canChangeFacing = this.fishbowl.isGrounded || (this.aimMode === 'MANUAL' && !this.tentacle.isAttached);
    
    if (canChangeFacing && isMovingHorizontal) {
      const wantRight = this.input.isRight();
      this.fishbowl.setFacingDirection(wantRight);
    }

    // Handle input states
    const firePressed = this.input.isFire();
    const jumpPressed = this.input.isJump();

    // Handle tentacle firing
    if (firePressed && !this.prevFirePressed && !this.tentacle.isActive) {
      let worldLaunchAngle;
      if (this.aimMode === 'MANUAL') {
        // Convert local reticle angle to world angle based on current facing
        worldLaunchAngle = this.fishbowl.facingRight ? this.manualReticleAngle : Math.PI - this.manualReticleAngle;
      } else {
        // Use the automatic trajectory determined when releasing from a swing
        worldLaunchAngle = this.autoLaunchAngle;
      }
      
      this.tentacle.launch(this.fishbowl.position, worldLaunchAngle, TENTACLE.MAX_LENGTH);
    }

    // Update tentacle
    if (this.tentacle.isActive && !this.tentacle.isAttached) {
      const stillFlying = this.tentacle.updateFlying(this.fishbowl.position, scaledDt);
      if (stillFlying) {
        // Check for intersection anywhere along the growing segment, not just the tip,
        // using the edge-based collision mesh instead of grid stepping.
        const mesh = this.level.terrain && this.level.terrain.collisionMesh;
        if (mesh) {
          const hit = mesh.intersectSegment(this.fishbowl.position, this.tentacle.position);
          if (hit && hit.hit && hit.edge) {
            const material = hit.edge.material;
            const canAttach = material === 'solid' || material === 'slippery';
            const isSlippery = material === 'slippery';

            if (canAttach) {
              this.tentacle.attach(hit.point, this.fishbowl.position, this.fishbowl.facingRight, isSlippery);
            } else {
              // Hit non-attachable terrain (like a No-Attach zone), retract immediately
              this.tentacle.detach();
            }
          }
        }
      }
    }

    // Apply controls based on state
    if (this.tentacle.isAttached) {
      TentacleControl.apply(this.fishbowl, this.tentacle, this.input, scaledDt);

      // Handle disconnect
      const doJumpDisconnect = jumpPressed && !this.prevJumpPressed;
      const doFireDisconnect = firePressed && !this.prevFirePressed;

      if (doJumpDisconnect || doFireDisconnect) {
        // Set AUTO mode and calculate fixed launch angle based on release geometry
        this.aimMode = 'AUTO';
        const anchor = this.tentacle.getEffectiveAttachPoint();
        if (anchor) {
          const ropeVec = anchor.subtract(this.fishbowl.position);
          const worldRopeAngle = Math.atan2(ropeVec.y, ropeVec.x);
          const UP = -Math.PI / 2;
          
          let diff = worldRopeAngle - UP;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          
          const limit = AIM.SWING_RELEASE_CLAMP;
          const clampedDiff = Math.max(-limit, Math.min(limit, diff));
          
          // Store the trajectory as a WORLD angle for the next automatic launch,
          // then bias it slightly away from nearby walls using the collision mesh.
          const rawAutoAngle = UP - clampedDiff;
          this.autoLaunchAngle = this.biasAutoLaunchAngle(rawAutoAngle);
          
          // Record horizontal movement sign at the moment of release so we can detect
          // mid-air reversals and mirror the stored auto angle if needed.
          const horizSign = Math.sign(this.fishbowl.velocity.x) || (this.fishbowl.facingRight ? 1 : -1);
          this.autoLaunchHorizSign = horizSign;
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

    // Update physics (tilt logic)
    this.fishbowl.update(scaledDt);

    // Collect fragments
    for (let i = this.activeKeyFragments.length - 1; i >= 0; i--) {
      if (this.fishbowl.position.distance(this.activeKeyFragments[i]) < this.fishbowl.radius + 15) {
        this.activeKeyFragments.splice(i, 1);
      }
    }

    // Integrate linear movement first, so the rope constraint can correct the new position
    this.physics.integrateVelocity(this.fishbowl, scaledDt);

    // --- ROPE UPDATE (GEOMETRIC CONSTRAINT) ---
    // Update the rope vertex chain and enforce its length/terrain constraints.
    // This now runs AFTER integration to ensure the bowl is pulled back to the constraint.
    if (this.tentacle.isAttached) {
      this.tentacle.updateWrapping(
        this.level.terrain.collisionMesh,
        this.fishbowl,
        this.input,
        scaledDt
      );
    }
    this.physics.integrateAngularVelocity(this.fishbowl, scaledDt);

    // Collision detection
    this.collisionDetector.checkFishbowlTerrain(this.fishbowl);

    // Check game over
    if (this.level.isOutOfBounds(this.fishbowl.position)) {
      this.gameOver = true;
    }

    // If we're in AUTO mode while airborne and the player's horizontal movement direction
    // changes, mirror the stored auto-launch angle so the launch direction follows the new horizontal.
    if (this.aimMode === 'AUTO' && !this.tentacle.isActive && !this.fishbowl.isGrounded) {
      const currentHorizSign = Math.sign(this.fishbowl.velocity.x) || (this.fishbowl.facingRight ? 1 : -1);
      if (currentHorizSign !== this.autoLaunchHorizSign) {
        // Mirror across vertical: worldAngle -> PI - worldAngle
        this.autoLaunchAngle = Math.PI - this.autoLaunchAngle;
        this.autoLaunchHorizSign = currentHorizSign;
      }
    }

    // Store input states for next frame
    this.prevFirePressed = firePressed;
    this.prevJumpPressed = jumpPressed;
    // Track tentacle attach state for transition detection
    this.prevTentacleAttached = this.tentacle.isAttached;
  }

  /**
   * Slightly biases the automatic launch angle away from nearby walls.
   * We probe two nearby angles (±delta) and pick the one with the longest
   * unobstructed segment, falling back to the original when both are clear.
   */
  biasAutoLaunchAngle(angle) {
    const mesh = this.level && this.level.terrain && this.level.terrain.collisionMesh;
    if (!mesh || !mesh.edges || mesh.edges.length === 0) return angle;

    const origin = this.fishbowl.position;
    const probeLength = this.fishbowl.radius * 4;
    const delta = 10 * Math.PI / 180; // 10 degrees

    const castDistance = (ang) => {
      const dirX = Math.cos(ang);
      const dirY = Math.sin(ang);
      const target = new Vector2D(
        origin.x + dirX * probeLength,
        origin.y + dirY * probeLength
      );
      const hit = mesh.intersectSegment(origin, target);
      if (!hit || !hit.hit || typeof hit.t !== 'number') {
        return probeLength;
      }
      return hit.t * probeLength;
    };

    const distPlus = castDistance(angle + delta);
    const distMinus = castDistance(angle - delta);
    const distCenter = castDistance(angle);

    // If center path is already as free as the alternatives, keep it
    const bestNeighbor = distPlus > distMinus ? { dist: distPlus, ang: angle + delta } : { dist: distMinus, ang: angle - delta };
    if (distCenter >= bestNeighbor.dist * 0.9) {
      return angle;
    }

    return bestNeighbor.ang;
  }

  render() {
    this.backgroundSystem.render(this.camera);
    
    this.renderer.clear();
    this.renderer.renderTerrain(this.level.terrain, this.camera, false, this.level.terrainSDF);
    this.renderer.renderEntities(this.level, this.camera, this.activeKeyFragments);
    this.renderer.renderTentacle(this.tentacle, this.fishbowl, this.camera);

    // Rope solver debug overlay (raw segment, pivots, nearby edges)
    if (DEBUG.ROPE_SOLVER && this.level.terrain && this.level.terrain.collisionMesh) {
      this.renderer.renderRopeDebug(
        this.level.terrain.collisionMesh,
        this.tentacle.lastSolveDebug,
        this.camera
      );
    }

    this.renderer.renderFishbowl(this.fishbowl, this.camera);
    
    // Show reticle only in manual mode when not currently connected
    if (!this.tentacle.isActive && this.aimMode === 'MANUAL') {
      this.renderer.renderReticle(this.fishbowl, this.manualReticleAngle, this.camera);
    }

    // Check if reached finish
    const distToFinish = this.fishbowl.position.distance(this.level.finishPosition);
    const finishActive = this.activeKeyFragments.length === 0;
    if (distToFinish < 30 && finishActive) {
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
      Keys: ${this.level.keyFragments.length - this.activeKeyFragments.length}/${this.level.keyFragments.length}
      ${this.gameOver ? 'GAME OVER' : ''}
    `;
    this.renderer.renderDebug(debugInfo);
  }
}