import { Fishbowl } from '../entities/Fishbowl.js';
import { Tentacle } from '../entities/Tentacle.js';
import { Level } from '../level/Level.js';
import { LevelFactory } from '../level/LevelFactory.js';
import { PhysicsEngine } from './PhysicsEngine.js';
import { TimeController } from './TimeController.js';
import { CollisionDetector } from '../systems/CollisionDetector.js';
import { Renderer } from '../systems/Renderer.js';
import { Camera } from '../systems/Camera.js';
import { BackgroundSystem } from '../systems/BackgroundSystem.js';
import { InputManager } from '../systems/InputManager.js';
import { AimController } from '../systems/AimController.js';
import { GameState } from '../systems/GameState.js';
import { GroundControl } from '../controls/GroundControl.js';
import { AirControl } from '../controls/AirControl.js';
import { TentacleControl } from '../controls/TentacleControl.js';
import { RopeSolver } from '../systems/RopeSolver.js';
import { PHYSICS, TENTACLE } from '../utils/constants.js';

export class Game {
  constructor(canvas, level = null) {
    this.renderer = new Renderer(canvas);
    this.input = new InputManager();
    this.physics = new PhysicsEngine();
    this.timeController = new TimeController();
    this.aimController = new AimController();
    
    // Use injected level or fallback to test level
    this.level = level || LevelFactory.createTestLevel();
    
    // Ensure critical data is ready
    if (!this.level.terrainSDF) {
      this.level.buildSDF();
    }
    
    this.gameState = new GameState(this.level);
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
    
    this.prevFirePressed = false;
    this.prevJumpPressed = false;
  }

  update(dt) {
    if (this.gameState.gameOver) return;

    // Update time dilation
    this.timeController.update(this.fishbowl.velocity, this.fishbowl.angularVelocity, this.tentacle.isAttached);
    const timeScale = this.timeController.getTimeScale();
    const scaledDt = dt * timeScale;

    this.camera.follow(this.fishbowl, dt);
    this.backgroundSystem.update(dt, timeScale);
    this.aimController.update(this.fishbowl, this.tentacle, this.input, scaledDt);

    // Facing direction logic
    const isMovingHorizontal = this.input.isLeft() || this.input.isRight();
    const canChangeFacing = this.fishbowl.isGrounded || (this.aimController.mode === 'MANUAL' && !this.tentacle.isAttached);
    
    if (canChangeFacing && isMovingHorizontal) {
      this.fishbowl.setFacingDirection(this.input.isRight());
    }

    const firePressed = this.input.isFire();
    const jumpPressed = this.input.isJump();

    // Tentacle firing
    if (firePressed && !this.prevFirePressed && !this.tentacle.isActive) {
      const worldLaunchAngle = this.aimController.getWorldLaunchAngle(this.fishbowl);
      this.tentacle.launch(this.fishbowl.position, worldLaunchAngle, TENTACLE.MAX_LENGTH);
    }

    // Tentacle flying update
    if (this.tentacle.isActive && !this.tentacle.isAttached) {
      const stillFlying = this.tentacle.updateFlying(this.fishbowl.position, scaledDt);
      if (stillFlying) {
        const mesh = this.level.terrain && this.level.terrain.collisionMesh;
        if (mesh) {
          const hit = mesh.intersectSegment(this.fishbowl.position, this.tentacle.position);
          if (hit && hit.hit && hit.edge) {
            const material = hit.edge.material;
            const canAttach = material === 'solid' || material === 'slippery';
            if (canAttach) {
              this.tentacle.attach(hit.point, this.fishbowl.position, this.fishbowl.facingRight, material === 'slippery');
            } else {
              this.tentacle.detach();
            }
          }
        }
      }
    }

    // Apply controls
    if (this.tentacle.isAttached) {
      TentacleControl.apply(this.fishbowl, this.tentacle, this.input, scaledDt);

      const doJumpDisconnect = jumpPressed && !this.prevJumpPressed;
      const doFireDisconnect = firePressed && !this.prevFirePressed;

      if (doJumpDisconnect || doFireDisconnect) {
        this.aimController.setAutoAimFromSwingRelease(
          this.fishbowl, 
          this.tentacle, 
          this.level.terrain.collisionMesh
        );
        TentacleControl.disconnect(this.fishbowl, this.tentacle, doFireDisconnect);
      }
      
      this.physics.applyFriction(this.fishbowl, PHYSICS.TENTACLE_FRICTION);
      this.physics.applyAngularFriction(this.fishbowl, PHYSICS.SWING_ANGULAR_FRICTION);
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

    this.fishbowl.update(scaledDt, this.physics);
    this.gameState.update(this.fishbowl);
    this.physics.integrateVelocity(this.fishbowl, scaledDt);

    if (this.tentacle.isAttached) {
      RopeSolver.update(
        this.tentacle,
        this.level.terrain.collisionMesh,
        this.fishbowl,
        this.input,
        scaledDt
      );
    }

    this.physics.integrateAngularVelocity(this.fishbowl, scaledDt);
    this.collisionDetector.checkFishbowlTerrain(this.fishbowl);

    this.prevFirePressed = firePressed;
    this.prevJumpPressed = jumpPressed;
  }

  render() {
    this.backgroundSystem.render(this.camera);
    
    this.renderer.clear();
    
    this.renderer.terrain.render(this.level.terrain, this.camera, {
      sdfField: this.level.terrainSDF,
      pattern: this.renderer.terrainPattern,
      mode: this.renderer.terrainRenderMode
    });

    this.renderer.entities.renderEntities(this.level, this.camera, this.gameState.activeKeyFragments);
    this.renderer.tentacle.render(this.tentacle, this.fishbowl, this.camera);
    this.renderer.entities.renderFishbowl(this.fishbowl, this.camera, this.renderer.bowlopusSprite);
    
    if (this.aimController.shouldShowReticle(this.tentacle)) {
      this.renderer.entities.renderReticle(this.fishbowl, this.aimController.getReticleAngle(), this.camera);
    }

    const debugInfo = this.gameState.getDebugInfo(this.fishbowl, this.tentacle, this.timeController.timeScale);
    this.renderer.renderDebug(debugInfo);
  }
}