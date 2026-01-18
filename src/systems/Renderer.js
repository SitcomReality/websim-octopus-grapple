import { RENDERING } from '../utils/constants.js';
import { TerrainRenderer } from '../renderer/TerrainRenderer.js';
import { EntityRenderer } from '../renderer/EntityRenderer.js';
import { TentacleRenderer } from '../renderer/TentacleRenderer.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.canvas.width = RENDERING.CANVAS_WIDTH;
    this.canvas.height = RENDERING.CANVAS_HEIGHT;
    this.ctx.imageSmoothingEnabled = false;

    // Load Resources
    this.bowlopusSprite = new Image();
    this.bowlopusSprite.src = 'bowlopus.png';

    this.terrainTexture = new Image();
    this.terrainTexture.src = 'terrain.jpg';
    this.terrainPattern = null;
    this.terrainTexture.onload = () => {
      this.terrainPattern = this.ctx.createPattern(this.terrainTexture, 'repeat');
    };

    // Sub-renderers
    this.terrainRenderer = new TerrainRenderer(this.ctx);
    this.entityRenderer = new EntityRenderer(this.ctx);
    this.tentacleRenderer = new TentacleRenderer(this.ctx);

    // Renderer State
    this.terrainRenderMode = 'grid'; // 'grid' or 'sdf'
    this.showCollisionMesh = false;
  }

  clear() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  renderTerrain(terrain, camera, showGrid = false, sdfField = null) {
    this.terrainRenderer.render(terrain, camera, showGrid, sdfField, this.terrainPattern, this.terrainRenderMode);
  }

  renderTerrainBorders(collisionMesh, camera) {
    this.terrainRenderer.renderBorders(collisionMesh, camera);
  }

  renderGrid(terrain, camera) {
    this.terrainRenderer.renderGrid(terrain, camera);
  }

  renderTerrainSDF(sdf, camera) {
    this.terrainRenderer.renderSDF(sdf, camera, this.terrainPattern);
  }

  renderEntities(level, camera, activeFragments = []) {
    this.entityRenderer.renderEntities(level, camera, activeFragments);
  }

  renderFishbowl(fishbowl, camera) {
    this.entityRenderer.renderFishbowl(fishbowl, camera, this.bowlopusSprite);
  }

  renderTentacle(tentacle, fishbowl, camera) {
    this.tentacleRenderer.render(tentacle, fishbowl, camera);
  }

  renderRopeDebug(collisionMesh, debugState, camera) {
    this.tentacleRenderer.renderRopeDebug(collisionMesh, debugState, camera);
  }

  renderReticle(fishbowl, localAngle, camera) {
    this.entityRenderer.renderReticle(fishbowl, localAngle, camera);
  }

  renderCollisionMesh(collisionMesh, camera) {
    this.terrainRenderer.renderCollisionMesh(collisionMesh, camera);
  }

  renderDebug(info) {
    const debugEl = document.getElementById('debug-info');
    if (debugEl) {
      debugEl.innerHTML = info;
    }
  }
}