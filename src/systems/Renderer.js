import { RENDERING } from '../utils/constants.js';
import { TerrainRenderer } from '../renderer/TerrainRenderer.js';
import { EntityRenderer } from '../renderer/EntityRenderer.js';
import { TentacleRenderer } from '../renderer/TentacleRenderer.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false }); // Optimize for opaque background
    this.canvas.width = RENDERING.CANVAS_WIDTH;
    this.canvas.height = RENDERING.CANVAS_HEIGHT;
    this.ctx.imageSmoothingEnabled = false;

    // Load Resources
    this._loadResources();

    // Sub-renderers (exposed publicly to remove pass-through boilerplate)
    this.terrain = new TerrainRenderer(this.ctx);
    this.entities = new EntityRenderer(this.ctx);
    this.tentacle = new TentacleRenderer(this.ctx);

    // Renderer State
    this.terrainRenderMode = 'grid'; // 'grid' or 'sdf'
    this.showCollisionMesh = false;
  }

  _loadResources() {
    this.bowlopusSprite = new Image();
    this.bowlopusSprite.src = 'bowlopus.png';

    this.terrainTexture = new Image();
    this.terrainTexture.src = 'terrain.jpg';
    this.terrainPattern = null;
    this.terrainTexture.onload = () => {
      this.terrainPattern = this.ctx.createPattern(this.terrainTexture, 'repeat');
    };
  }

  clear() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  renderDebug(info) {
    const debugEl = document.getElementById('debug-info');
    if (debugEl) {
      debugEl.textContent = info;
    }
  }
}