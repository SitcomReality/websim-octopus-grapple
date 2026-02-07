import { Level } from '../level/Level.js';
import { Renderer } from '../systems/Renderer.js';
import { Camera } from '../systems/Camera.js';
import { RENDERING, TERRAIN_TYPES, COLLISION } from '../utils/constants.js';
import { Vector2D } from '../utils/Vector2D.js';

export class LevelEditor {
  constructor(canvas, onExit, onPlay) {
    this.canvas = canvas;
    this.onExit = onExit;
    this.onPlay = onPlay;
    this.renderer = new Renderer(canvas);
    this.level = new Level(RENDERING.CANVAS_WIDTH, RENDERING.CANVAS_HEIGHT * 2, true);
    
    this.camera = new Camera(canvas.width, canvas.height);
    this.camera.setLevelSize(this.level.width, this.level.height);

    // History and Autosave
    this.history = [];
    this.historyIndex = -1;
    this.storageKey = 'octopus-grapple-autosave';

    this.currentTool = TERRAIN_TYPES.SOLID;
    this.isDrawing = false;
    this.isPanning = false;
    this.lastMouse = { x: 0, y: 0 };
    this.mode = 'terrain'; // 'terrain', 'start', 'finish', 'key'
    this.isInPlay = false; // When true, editor input is ignored (play mode active)
    
    this.setupUI();
    this.setupMouseHandlers();
    this.setupKeyboardHandlers();

    // Load from localstorage if available
    const saved = localStorage.getItem(this.storageKey);
    if (saved) {
      try {
        const data = JSON.parse(saved);
        this.level = Level.fromJSON(data);
        this.camera.setLevelSize(this.level.width, this.level.height);
        this.updateSizeDisplay();
        this.updateSDF();
      } catch (e) {
        console.error("Failed to load autosave", e);
      }
    }

    // Initial state
    this.saveState();
  }

  saveState() {
    const state = JSON.stringify(this.level.toJSON());
    
    // Only save if different from current state
    if (this.historyIndex >= 0 && this.history[this.historyIndex] === state) return;

    // Truncate redo history
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(state);
    
    // Limit history size
    if (this.history.length > 50) {
      this.history.shift();
    } else {
      this.historyIndex++;
    }

    localStorage.setItem(this.storageKey, state);
    this.updateUndoRedoButtons();
  }

  undo() {
    if (this.historyIndex > 0) {
      this.historyIndex--;
      this.loadState(this.history[this.historyIndex]);
    }
  }

  redo() {
    if (this.historyIndex < this.history.length - 1) {
      this.historyIndex++;
      this.loadState(this.history[this.historyIndex]);
    }
  }

  loadState(stateJson) {
    const data = JSON.parse(stateJson);
    this.level = Level.fromJSON(data);
    this.camera.setLevelSize(this.level.width, this.level.height);
    this.updateSizeDisplay();
    this.updateSDF();
    localStorage.setItem(this.storageKey, stateJson);
    this.updateUndoRedoButtons();
  }

  updateUndoRedoButtons() {
    const undoBtn = document.getElementById('undo-btn');
    const redoBtn = document.getElementById('redo-btn');
    if (undoBtn) undoBtn.disabled = this.historyIndex <= 0;
    if (redoBtn) redoBtn.disabled = this.historyIndex >= this.history.length - 1;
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
          <button id="mode-key">Add/Remove Key</button>
        </div>
        <div class="tool-group" id="terrain-tools">
          <label>Terrain Type:</label>
          <button id="tool-air" data-type="${TERRAIN_TYPES.AIR}">Air</button>
          <button id="tool-solid" class="active" data-type="${TERRAIN_TYPES.SOLID}">Solid</button>
          <button id="tool-slippery" data-type="${TERRAIN_TYPES.SLIPPERY}">Slippery</button>
          <button id="tool-non-attachable" data-type="${TERRAIN_TYPES.NON_ATTACHABLE}">No Attach</button>
        </div>
        <div class="tool-group">
          <label title="Affects vertex jitter">
            <input type="checkbox" id="organic-toggle" ${this.level.terrain.useOrganic ? 'checked' : ''}>
            Organic (Mesh)
          </label>
          <label title="Toggle SDF Visual Mode">
            <input type="checkbox" id="sdf-toggle">
            SDF Visuals
          </label>
          <label title="Show collision mesh edges">
            <input type="checkbox" id="collision-mesh-toggle">
            Mesh Overlay
          </label>
        </div>
        <div class="tool-group">
          <label>Size:</label>
          <button id="width-dec">-</button>
          <span id="width-display">${this.level.width}px</span>
          <button id="width-inc">+</button>
        </div>
        <div class="tool-group">
          <button id="undo-btn" title="Ctrl+Z">Undo</button>
          <button id="redo-btn" title="Ctrl+Y">Redo</button>
        </div>
        <div class="tool-group">
          <button id="clear-btn">Clear All</button>
          <button id="play-level-btn">Play Level</button>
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
    document.getElementById('mode-key').addEventListener('click', () => this.setMode('key'));
    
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
      this.level.terrain.rebuildCollisionMesh();
      this.updateSDF();
    });

    document.getElementById('sdf-toggle').addEventListener('change', (e) => {
      this.renderer.terrainRenderMode = e.target.checked ? 'sdf' : 'grid';
      this.updateSDF();
    });

    document.getElementById('collision-mesh-toggle').addEventListener('change', (e) => {
      this.renderer.showCollisionMesh = e.target.checked;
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
        this.updateSDF();
        this.saveState();
      }
    });
    
    // Play the current level immediately (autosaves current state before launching)
    const playBtn = document.getElementById('play-level-btn');
    if (playBtn) {
      playBtn.addEventListener('click', () => {
        // Mark that we're entering play so editor input is logically disabled
        this.isInPlay = true;

        // Autosave current state before launching.
        this.saveState();

        // Remove the editor UI element from the DOM so it cannot linger as a stale overlay
        // (which can block or interfere with future editor instances).
        const ui = document.getElementById('editor-ui');
        if (ui) ui.remove();

        if (this.onPlay) {
          try {
            this.onPlay(this.level.toJSON());
          } catch (e) {
            console.error('Play callback failed', e);
            // If launching failed, restore editor usability by recreating the UI.
            this.isInPlay = false;
            this.setupUI();
          }
        }
      });
    }

    document.getElementById('save-btn').addEventListener('click', () => this.saveLevel());
    document.getElementById('exit-btn').addEventListener('click', () => this.exit());

    document.getElementById('undo-btn').addEventListener('click', () => this.undo());
    document.getElementById('redo-btn').addEventListener('click', () => this.redo());
  }

  setupKeyboardHandlers() {
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        e.preventDefault();
        this.undo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
        e.preventDefault();
        this.redo();
      }
    });
  }

  changeWidth(delta) {
    const newWidth = Math.max(RENDERING.CANVAS_WIDTH, this.level.width + delta);
    this.level.width = newWidth;
    this.level.bounds.right = newWidth;
    this.level.terrain.resize(newWidth);
    this.updateSDF();
    this.camera.setLevelSize(newWidth, this.level.height);
    this.updateSizeDisplay();
    this.saveState();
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
    // Helper to convert raw client deltas to canvas-space deltas (accounts for CSS scaling)
    const getCanvasScale = () => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        scaleX: this.canvas.width / rect.width,
        scaleY: this.canvas.height / rect.height,
        rect
      };
    };

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.isInPlay) return; // Ignore editor interactions while playing the level

      if (e.button === 1 || e.shiftKey) { // Middle click or shift+click for pan
        this.isPanning = true;
        // store client coordinates and current canvas rect/scale for correct delta calculation
        const { rect } = getCanvasScale();
        this.lastMouse = { x: e.clientX, y: e.clientY, rect };
        e.preventDefault();
      } else {
        this.isDrawing = true;
        this.handleMouse(e);
      }
    });
    
    this.canvas.addEventListener('mousemove', (e) => {
      if (this.isInPlay) return; // Ignore editor interactions while playing the level

      if (this.isPanning) {
        const { scaleX, scaleY, rect } = getCanvasScale();
        // Use the original stored rect to compute consistent screen deltas
        const last = this.lastMouse;
        const dxClient = last.x - e.clientX;
        const dyClient = last.y - e.clientY;
        // Convert client-space delta into canvas/world-space delta
        const dxCanvas = dxClient * (this.canvas.width / rect.width);
        const dyCanvas = dyClient * (this.canvas.height / rect.height);
        this.camera.move(dxCanvas, dyCanvas);
        this.lastMouse = { x: e.clientX, y: e.clientY, rect };
      } else if (this.isDrawing && this.mode === 'terrain') {
        this.handleMouse(e);
      }
    });
    
    const stopInteraction = () => {
      this.isDrawing = false;
      this.isPanning = false;
    };

    this.canvas.addEventListener('mouseup', () => {
      if (this.isDrawing) this.saveState();
      stopInteraction();
    });
    this.canvas.addEventListener('mouseleave', stopInteraction);
  }

  handleMouse(e) {
    if (this.isInPlay) return; // Prevent any edits while the level is being played

    // Map client coordinates to canvas pixel coordinates, accounting for CSS scaling
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;

    // client -> canvas pixel
    const canvasX = (e.clientX - rect.left) * scaleX;
    const canvasY = (e.clientY - rect.top) * scaleY;

    // canvas pixel -> world (add camera offset)
    const worldX = canvasX + this.camera.position.x;
    const worldY = canvasY + this.camera.position.y;
    
    if (this.mode === 'terrain') {
      const cellX = Math.floor(worldX / this.level.terrain.cellSize);
      const cellY = Math.floor(worldY / this.level.terrain.cellSize);
      this.level.terrain.setCell(cellX, cellY, this.currentTool);
      // Explicitly rebuild mesh after edit
      this.level.terrain.rebuildCollisionMesh();
      this.updateSDF();
    } else if (this.mode === 'start') {
      this.level.startPosition = new Vector2D(worldX, worldY);
      this.saveState();
      this.setMode('terrain');
    } else if (this.mode === 'finish') {
      this.level.finishPosition = new Vector2D(worldX, worldY);
      this.saveState();
      this.setMode('terrain');
    } else if (this.mode === 'key') {
      const clickPos = new Vector2D(worldX, worldY);
      const index = this.level.keyFragments.findIndex(f => f.distance(clickPos) < 30);
      if (index !== -1) {
        this.level.keyFragments.splice(index, 1);
      } else {
        this.level.keyFragments.push(clickPos);
      }
      this.saveState();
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

  updateSDF() {
    if (this.renderer.terrainRenderMode === 'sdf') {
      this.level.buildSDF();
    } else {
      this.level.terrainSDF = null;
    }
  }

  render() {
    this.renderer.clear();
    this.renderer.terrain.render(this.level.terrain, this.camera, {
      showGrid: true,
      sdfField: this.level.terrainSDF,
      pattern: this.renderer.terrainPattern,
      mode: this.renderer.terrainRenderMode
    });
    
    if (this.renderer.showCollisionMesh && this.level.terrain.collisionMesh) {
      this.renderer.terrain.renderCollisionMesh(this.level.terrain.collisionMesh, this.camera);
    }
    this.renderer.entities.renderEntities(this.level, this.camera);
  }
}