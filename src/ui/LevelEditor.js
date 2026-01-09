import { Level } from '../level/Level.js';
import { Renderer } from '../systems/Renderer.js';
import { Camera } from '../systems/Camera.js';
import { RENDERING, TERRAIN_TYPES, COLLISION } from '../utils/constants.js';
import { Vector2D } from '../utils/Vector2D.js';

export class LevelEditor {
  constructor(canvas, onExit) {
    this.canvas = canvas;
    this.onExit = onExit;
    this.renderer = new Renderer(canvas);
    this.level = new Level(RENDERING.CANVAS_WIDTH, RENDERING.CANVAS_HEIGHT, true);
    
    this.camera = new Camera(canvas.width, canvas.height);
    this.camera.setLevelSize(this.level.width, this.level.height);

    this.currentTool = TERRAIN_TYPES.SOLID;
    this.isDrawing = false;
    this.isPanning = false;
    this.lastMouse = { x: 0, y: 0 };
    this.mode = 'terrain'; // 'terrain', 'start', 'finish'
    
    this.setupUI();
    this.setupMouseHandlers();
  }

  setupUI() {
    const container = document.createElement('div');
    container.id = 'editor-ui';
    container.innerHTML = `
      <div class="editor-toolbar">
        <div class="tool-group">
          <label>Mode:</label>
          <button id="mode-terrain" class="active">Terrain</button>
          <button id="mode-start">Set Start</button>
          <button id="mode-finish">Set Finish</button>
        </div>
        <div class="tool-group" id="terrain-tools">
          <label>Terrain Type:</label>
          <button id="tool-air" data-type="${TERRAIN_TYPES.AIR}">Air</button>
          <button id="tool-solid" class="active" data-type="${TERRAIN_TYPES.SOLID}">Solid</button>
          <button id="tool-slippery" data-type="${TERRAIN_TYPES.SLIPPERY}">Slippery</button>
          <button id="tool-non-attachable" data-type="${TERRAIN_TYPES.NON_ATTACHABLE}">No Attach</button>
        </div>
        <div class="tool-group">
          <label>
            <input type="checkbox" id="organic-toggle" ${this.level.terrain.useOrganic ? 'checked' : ''}>
            Organic Terrain
          </label>
        </div>
        <div class="tool-group">
          <label>Size:</label>
          <button id="width-dec">-</button>
          <span id="width-display">${this.level.width}px</span>
          <button id="width-inc">+</button>
        </div>
        <div class="tool-group">
          <button id="clear-btn">Clear All</button>
          <button id="save-btn">Save Level</button>
          <button id="exit-btn">Exit to Menu</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(container);
    
    // Mode buttons
    document.getElementById('mode-terrain').addEventListener('click', () => this.setMode('terrain'));
    document.getElementById('mode-start').addEventListener('click', () => this.setMode('start'));
    document.getElementById('mode-finish').addEventListener('click', () => this.setMode('finish'));
    
    // Tool buttons
    document.querySelectorAll('[data-type]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        document.querySelectorAll('#terrain-tools button').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        this.currentTool = parseInt(e.target.dataset.type);
      });
    });
    
    document.getElementById('organic-toggle').addEventListener('change', (e) => {
      this.level.terrain.useOrganic = e.target.checked;
      this.level.terrain.regenerateVertices();
    });

    document.getElementById('width-inc').addEventListener('click', () => this.changeWidth(COLLISION.TERRAIN_CELL_SIZE * 10));
    document.getElementById('width-dec').addEventListener('click', () => this.changeWidth(-COLLISION.TERRAIN_CELL_SIZE * 10));
    
    document.getElementById('clear-btn').addEventListener('click', () => {
      if (confirm('Clear all terrain?')) {
        const organic = this.level.terrain.useOrganic;
        this.level = new Level(RENDERING.CANVAS_WIDTH, RENDERING.CANVAS_HEIGHT, organic);
        this.camera.setLevelSize(this.level.width, this.level.height);
        this.camera.position.set(0, 0);
        this.updateSizeDisplay();
      }
    });
    
    document.getElementById('save-btn').addEventListener('click', () => this.saveLevel());
    document.getElementById('exit-btn').addEventListener('click', () => this.exit());
  }

  changeWidth(delta) {
    const newWidth = Math.max(RENDERING.CANVAS_WIDTH, this.level.width + delta);
    this.level.width = newWidth;
    this.level.bounds.right = newWidth;
    this.level.terrain.resize(newWidth);
    this.camera.setLevelSize(newWidth, this.level.height);
    this.updateSizeDisplay();
  }

  updateSizeDisplay() {
    document.getElementById('width-display').innerText = `${this.level.width}px`;
  }

  setMode(mode) {
    this.mode = mode;
    document.querySelectorAll('.editor-toolbar button').forEach(b => b.classList.remove('active'));
    document.getElementById(`mode-${mode}`).classList.add('active');
    
    document.getElementById('terrain-tools').style.display = mode === 'terrain' ? 'flex' : 'none';
  }

  setupMouseHandlers() {
    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 1 || e.shiftKey) { // Middle click or shift+click for pan
        this.isPanning = true;
        this.lastMouse = { x: e.clientX, y: e.clientY };
        e.preventDefault();
      } else {
        this.isDrawing = true;
        this.handleMouse(e);
      }
    });
    
    this.canvas.addEventListener('mousemove', (e) => {
      if (this.isPanning) {
        const dx = this.lastMouse.x - e.clientX;
        const dy = this.lastMouse.y - e.clientY;
        this.camera.move(dx, dy);
        this.lastMouse = { x: e.clientX, y: e.clientY };
      } else if (this.isDrawing && this.mode === 'terrain') {
        this.handleMouse(e);
      }
    });
    
    this.canvas.addEventListener('mouseup', () => {
      this.isDrawing = false;
      this.isPanning = false;
    });
    
    this.canvas.addEventListener('mouseleave', () => {
      this.isDrawing = false;
      this.isPanning = false;
    });
  }

  handleMouse(e) {
    const rect = this.canvas.getBoundingClientRect();
    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;
    
    // Convert to world space
    const worldX = screenX + this.camera.position.x;
    const worldY = screenY + this.camera.position.y;
    
    if (this.mode === 'terrain') {
      const cellX = Math.floor(worldX / this.level.terrain.cellSize);
      const cellY = Math.floor(worldY / this.level.terrain.cellSize);
      this.level.terrain.setCell(cellX, cellY, this.currentTool);
    } else if (this.mode === 'start') {
      this.level.startPosition = new Vector2D(worldX, worldY);
      this.setMode('terrain');
    } else if (this.mode === 'finish') {
      this.level.finishPosition = new Vector2D(worldX, worldY);
      this.setMode('terrain');
    }
  }

  saveLevel() {
    const data = this.level.toJSON();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'level.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  exit() {
    document.getElementById('editor-ui').remove();
    this.onExit();
  }

  update() {
    // No update needed for editor
  }

  render() {
    this.renderer.clear();
    this.renderer.renderTerrain(this.level.terrain, this.camera, true);
    this.renderer.renderEntities(this.level, this.camera);
  }
}