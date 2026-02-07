import { Game } from './Game.js';
import { MainMenu } from '../ui/MainMenu.js';
import { LevelEditor } from '../ui/LevelEditor.js';
import { LevelLoader } from '../utils/LevelLoader.js';

/**
 * Main application controller.
 * Manages the high-level state machine (Menu <-> Game <-> Editor) and the main loop.
 */
export class App {
  constructor(canvas) {
    this.canvas = canvas;
    this.lastTime = 0;
    this.activeSystem = null;
    this.mode = 'menu'; // 'menu' | 'game' | 'editor'

    // Instantiate persistent menu
    this.menu = new MainMenu(
      (levelIndex) => this.startGame(levelIndex),
      () => this.startEditor(),
      (levelData) => this.loadCustomLevel(levelData)
    );

    // Bind loop
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  async startGame(levelIndex) {
    const levelFiles = [
      'src/level/leveltest01.json',
      'src/level/level02_cavern.json',
      'src/level/level03_gauntlet.json'
    ];
    
    try {
      const level = await LevelLoader.loadFromFile(levelFiles[levelIndex] || levelFiles[0]);
      this.launchGame(level);
    } catch (err) {
      console.error('Failed to start game:', err);
      alert('Error loading level. See console for details.');
      this.showMenu();
    }
  }

  startEditor() {
    this.setMode('editor');
    
    // Initialize Editor
    // Note: The editor handles its own UI injection/removal
    this.activeSystem = new LevelEditor(
      this.canvas,
      // onExit
      () => this.showMenu(),
      // onPlay (Launch directly from editor)
      (levelData) => {
        const level = LevelLoader.loadFromData(levelData);
        this.launchGame(level);
      }
    );
  }

  loadCustomLevel(levelData) {
    const level = LevelLoader.loadFromData(levelData);
    this.launchGame(level);
  }

  launchGame(level) {
    this.setMode('game');
    this.activeSystem = new Game(this.canvas, level);
    
    // Add global ESC handler to return to menu
    const escHandler = (e) => {
      if (e.key === 'Escape') {
        window.removeEventListener('keydown', escHandler);
        this.exitGame();
      }
    };
    window.addEventListener('keydown', escHandler);
  }

  exitGame() {
    this.activeSystem = null;
    this.showMenu();
  }

  showMenu() {
    this.setMode('menu');
    this.menu.show();
  }

  setMode(newMode) {
    this.mode = newMode;
    // Clear active system reference when switching (cleanup handled by garbage collector mostly)
    if (newMode === 'menu') {
      this.activeSystem = null;
    }
  }

  loop(currentTime) {
    // Limit delta time to avoid physics explosions on lag spikes
    const dt = Math.min((currentTime - this.lastTime) / 1000, 0.1);
    this.lastTime = currentTime;

    switch (this.mode) {
      case 'game':
        if (this.activeSystem) {
          this.activeSystem.update(dt);
          this.activeSystem.render();
        }
        break;
      case 'editor':
        if (this.activeSystem) {
          this.activeSystem.update();
          this.activeSystem.render();
        }
        break;
      case 'menu':
        // Menu updates via DOM events, no canvas render loop needed
        break;
    }

    requestAnimationFrame(this.loop);
  }
}