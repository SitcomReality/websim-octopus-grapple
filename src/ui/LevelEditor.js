import { Level } from '../level/Level.js';
import { Renderer } from '../core/Renderer.js';
import { Camera } from '../core/Camera.js';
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

    this.history = [];
    this.historyIndex = -1;
    this.storageKey = 'octo-grip-autosave';

    this.currentTool = TERRAIN_TYPES.SOLID;
    this.isDrawing = false;
    this.isPanning = false;
    this.lastMouse = { x: 0, y: 0 };
    this.mode = 'terrain'; 
    this.isInPlay = false;

    // Timer refs for debouncing
    this._saveDebounce = null;
    this._sdfDebounce = null;
    
    this.init();
  }

  init() {
    const saved = localStorage.getItem(this.storageKey);
    if (saved) {
      try {
        this.level = Level.fromJSON(JSON.parse(saved));
        this.camera.setLevelSize(this.level.width, this.level.height);
      } catch (e) { console.error("Autosave load failed", e); }
    }

    this.setupUI();
    this.setupHandlers();
    this.saveState(true); // Initial state
    this.updateSDF(true); // Force initial SDF
  }

  saveState(immediate = false) {
    clearTimeout(this._saveDebounce);
    const performSave = () => {
      const state = JSON.stringify(this.level.toJSON());
      if (this.historyIndex >= 0 && this.history[this.historyIndex] === state) return;

      this.history = this.history.slice(0, this.historyIndex + 1);
      this.history.push(state);
      if (this.history.length > 50) this.history.shift();
      else this.historyIndex++;

      localStorage.setItem(this.storageKey, state);
      this.updateUI();
    };

    if (immediate) performSave();
    else this._saveDebounce = setTimeout(performSave, 500);
  }

  updateSDF(immediate = false) {
    clearTimeout(this._sdfDebounce);
    const rebuild = () => {
      if (this.renderer.terrainRenderMode === 'sdf') this.level.buildSDF();
      else this.level.terrainSDF = null;
    };
    if (immediate) rebuild();
    else this._sdfDebounce = setTimeout(rebuild, 200);
  }

  setupUI() {
    const container = document.createElement('div');
    container.id = 'editor-ui';
    container.innerHTML = `
      <div class="editor-toolbar">
        <div class="tool-group" data-group="mode">
          <label>Mode:</label>
          <button data-mode="terrain" class="active">Terrain</button>
          <button data-mode="start">Start</button>
          <button data-mode="finish">Finish</button>
          <button data-mode="key">Keys</button>
        </div>
        <div class="tool-group" id="terrain-tools">
          <label>Type:</label>
          <button data-type="${TERRAIN_TYPES.AIR}">Air</button>
          <button data-type="${TERRAIN_TYPES.SOLID}" class="active">Solid</button>
          <button data-type="${TERRAIN_TYPES.SLIPPERY}">Slippery</button>
          <button data-type="${TERRAIN_TYPES.NON_ATTACHABLE}">Sticky</button>
        </div>
        <div class="tool-group">
          <label><input type="checkbox" id="organic-toggle" ${this.level.terrain.useOrganic ? 'checked' : ''}> Organic</label>
          <label><input type="checkbox" id="sdf-toggle"> SDF</label>
          <label><input type="checkbox" id="mesh-toggle"> Mesh</label>
        </div>
        <div class="tool-group">
          <label>Width:</label>
          <button id="width-dec">-</button>
          <span id="width-display">${this.level.width}</span>
          <button id="width-inc">+</button>
        </div>
        <div class="tool-group">
          <button id="undo-btn">Undo</button>
          <button id="redo-btn">Redo</button>
        </div>
        <div class="tool-group">
          <button data-action="play">Play</button>
          <button data-action="load">Load</button>
          <button data-action="clear">Clear</button>
          <button data-action="save">Save</button>
          <button data-action="exit">Exit</button>
        </div>
      </div>
      <input type="file" id="load-level-input" accept=".json" style="display:none">
    `;
    document.body.appendChild(container);
  }

  setupHandlers() {
    const ui = document.getElementById('editor-ui');
    
    ui.addEventListener('click', (e) => {
      const t = e.target;
      if (t.dataset.mode) this.setMode(t.dataset.mode);
      if (t.dataset.type) this.setTool(parseInt(t.dataset.type));
      if (t.id === 'undo-btn') this.undo();
      if (t.id === 'redo-btn') this.redo();
      if (t.id === 'width-inc') this.changeWidth(400);
      if (t.id === 'width-dec') this.changeWidth(-400);
      
      const action = t.dataset.action;
      if (action === 'play') this.launchPlay();
      if (action === 'load') {
        const fi = document.getElementById('load-level-input');
        if (fi) fi.click();
      }
      if (action === 'clear') this.clearLevel();
      if (action === 'save') this.exportLevel();
      if (action === 'exit') this.exit();
    });

    // File input handler for loading external level JSON into the editor
    const fileInput = document.getElementById('load-level-input');
    if (fileInput) {
      fileInput.onchange = (ev) => {
        const file = ev.target.files && ev.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (evt) => {
          try {
            const data = JSON.parse(evt.target.result);
            // Load into editor level
            const loaded = Level.fromJSON(data);
            this.level = loaded;
            this.camera.setLevelSize(this.level.width, this.level.height);
            // Ensure renderer state & SDF updated
            this.level.terrain.rebuildCollisionMesh();
            this.updateSDF(true);
            this.saveState(true);
            this.updateUI();
            alert('Level loaded into editor.');
          } catch (err) {
            console.error('Failed to load level file:', err);
            alert('Invalid level file.');
          } finally {
            // clear value so same file can be reselected later
            fileInput.value = '';
          }
        };
        reader.readAsText(file);
      };
    }

    document.getElementById('organic-toggle').onchange = (e) => {
      this.level.terrain.useOrganic = e.target.checked;
      this.level.terrain.regenerateVertices();
      this.level.terrain.rebuildCollisionMesh();
      this.updateSDF(true);
      this.saveState();
    };

    document.getElementById('sdf-toggle').onchange = (e) => {
      this.renderer.terrainRenderMode = e.target.checked ? 'sdf' : 'grid';
      this.updateSDF(true);
    };

    document.getElementById('mesh-toggle').onchange = (e) => {
      this.renderer.showCollisionMesh = e.target.checked;
    };

    this.canvas.onmousedown = (e) => this.onMouseDown(e);
    window.onmousemove = (e) => this.onMouseMove(e);
    window.onmouseup = () => this.onMouseUp();
    
    window.onkeydown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); this.undo(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'y') { e.preventDefault(); this.redo(); }
    };
  }

  getCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX + this.camera.position.x;
    const y = (e.clientY - rect.top) * scaleY + this.camera.position.y;
    return { x, y, scaleX, scaleY, rect };
  }

  onMouseDown(e) {
    if (this.isInPlay) return;
    if (e.button === 1 || e.shiftKey) {
      this.isPanning = true;
      const { rect } = this.getCoords(e);
      this.lastMouse = { x: e.clientX, y: e.clientY, rect };
      e.preventDefault();
    } else {
      this.isDrawing = true;
      this.handleInput(e);
    }
  }

  onMouseMove(e) {
    if (this.isPanning) {
      const rect = this.lastMouse.rect;
      const dx = (this.lastMouse.x - e.clientX) * (this.canvas.width / rect.width);
      const dy = (this.lastMouse.y - e.clientY) * (this.canvas.height / rect.height);
      this.camera.move(dx, dy);
      this.lastMouse = { x: e.clientX, y: e.clientY, rect };
    } else if (this.isDrawing) {
      this.handleInput(e);
    }
  }

  onMouseUp() {
    if (this.isDrawing) this.saveState(true);
    this.isDrawing = this.isPanning = false;
  }

  handleInput(e) {
    const { x, y } = this.getCoords(e);
    if (this.mode === 'terrain') {
      const cx = Math.floor(x / this.level.terrain.cellSize);
      const cy = Math.floor(y / this.level.terrain.cellSize);
      this.level.terrain.setCell(cx, cy, this.currentTool);
      this.level.terrain.rebuildCollisionMesh();
      this.updateSDF();
    } else if (this.mode === 'start') {
      this.level.startPosition.set(x, y);
      this.setMode('terrain');
      this.saveState(true);
    } else if (this.mode === 'finish') {
      this.level.finishPosition.set(x, y);
      this.setMode('terrain');
      this.saveState(true);
    } else if (this.mode === 'key') {
      const clickPos = new Vector2D(x, y);
      const idx = this.level.keyFragments.findIndex(f => f.distance(clickPos) < 30);
      if (idx !== -1) this.level.keyFragments.splice(idx, 1);
      else this.level.keyFragments.push(clickPos);
      this.isDrawing = false; // keys are discrete clicks
      this.saveState(true);
    }
  }

  setMode(mode) {
    this.mode = mode;
    document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
    document.getElementById('terrain-tools').style.display = mode === 'terrain' ? 'flex' : 'none';
  }

  setTool(type) {
    this.currentTool = type;
    document.querySelectorAll('[data-type]').forEach(b => b.classList.toggle('active', parseInt(b.dataset.type) === type));
  }

  changeWidth(delta) {
    this.level.width = Math.max(1200, this.level.width + delta);
    this.level.terrain.resize(this.level.width);
    this.camera.setLevelSize(this.level.width, this.level.height);
    this.updateUI();
    this.updateSDF(true);
    this.saveState(true);
  }

  updateUI() {
    document.getElementById('width-display').innerText = this.level.width;
    document.getElementById('undo-btn').disabled = this.historyIndex <= 0;
    document.getElementById('redo-btn').disabled = this.historyIndex >= this.history.length - 1;
  }

  undo() { if (this.historyIndex > 0) this.loadHistory(--this.historyIndex); }
  redo() { if (this.historyIndex < this.history.length - 1) this.loadHistory(++this.historyIndex); }
  
  loadHistory(idx) {
    this.level = Level.fromJSON(JSON.parse(this.history[idx]));
    this.camera.setLevelSize(this.level.width, this.level.height);
    this.updateUI();
    this.updateSDF(true);
  }

  launchPlay() {
    this.isInPlay = true;
    this.saveState(true);
    document.getElementById('editor-ui').remove();
    this.onPlay(this.level.toJSON());
  }

  clearLevel() {
    if (!confirm('Clear all?')) return;
    this.level.terrain.fillRect(0, 0, this.level.terrain.cols, this.level.terrain.rows, TERRAIN_TYPES.AIR);
    this.updateSDF(true);
    this.saveState(true);
  }

  exportLevel() {
    const blob = new Blob([JSON.stringify(this.level.toJSON())], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'octo-level.json';
    a.click();
  }

  exit() {
    document.getElementById('editor-ui').remove();
    this.onExit();
  }

  update() {}

  render() {
    this.renderer.clear();
    this.renderer.terrain.render(this.level.terrain, this.camera, {
      showGrid: true,
      sdfField: this.level.terrainSDF,
      pattern: this.renderer.terrainPattern,
      mode: this.renderer.terrainRenderMode
    });
    if (this.renderer.showCollisionMesh) this.renderer.terrain.renderCollisionMesh(this.level.terrain.collisionMesh, this.camera);
    this.renderer.entities.renderEntities(this.level, this.camera);
  }
}