import { Game } from './core/Game.js';
import { MainMenu } from './ui/MainMenu.js';
import { LevelEditor } from './ui/LevelEditor.js';
import { Level } from './level/Level.js';

const canvas = document.getElementById('game-canvas');
let currentMode = null; // 'game', 'editor', 'menu'
let game = null;
let editor = null;
let menu = null;

let lastTime = 0;

function startGame(levelIndex) {
  currentMode = 'game';

  // Load the packaged test level JSON and launch the game with it.
  fetch('src/level/leveltest01.json').then(res => {
    if (!res.ok) throw new Error('Failed to load level JSON');
    return res.json();
  }).then(levelData => {
    const level = Level.fromJSON(levelData);
    game = new Game(canvas);
    game.level = level;
    game.level.buildSDF();

    // Ensure active key fragments come from the loaded level so they render correctly
    game.activeKeyFragments = [...level.keyFragments];

    game.fishbowl.position = level.startPosition.clone();
    game.collisionDetector.terrain = level.terrain;

    // Re-init camera and background for new level size
    game.camera.setLevelSize(level.width, level.height);
    game.backgroundSystem.generate(level.width);

    // Handle ESC to return to menu
    const escHandler = (e) => {
      if (e.key === 'Escape') {
        window.removeEventListener('keydown', escHandler);
        game = null;
        showMenu();
      }
    };
    window.addEventListener('keydown', escHandler);
  }).catch(err => {
    console.error('Could not start game:', err);
    alert('Failed to load Test Level 01. Check console for details.');
    showMenu();
  });
}

function startEditor() {
  currentMode = 'editor';
  // Pass an onPlay callback so the editor can immediately launch the edited level.
  editor = new LevelEditor(canvas, 
    // onExit
    () => {
      editor = null;
      showMenu();
    },
    // onPlay(levelData)
    (levelData) => {
      // Close editor and launch the custom level
      editor = null;
      loadCustomLevel(levelData);
    }
  );
}

function loadCustomLevel(levelData) {
  currentMode = 'game';
  const level = Level.fromJSON(levelData);
  game = new Game(canvas);
  game.level = level;
  game.level.buildSDF();

  // Ensure active key fragments come from the loaded level so they render correctly
  game.activeKeyFragments = [...level.keyFragments];

  game.fishbowl.position = level.startPosition.clone();
  game.collisionDetector.terrain = level.terrain;
  
  // Re-init camera and background for new level size
  game.camera.setLevelSize(level.width, level.height);
  game.backgroundSystem.generate(level.width);
  
  const escHandler = (e) => {
    if (e.key === 'Escape') {
      window.removeEventListener('keydown', escHandler);
      game = null;
      showMenu();
    }
  };
  window.addEventListener('keydown', escHandler);
}

function showMenu() {
  currentMode = 'menu';
  if (!menu) {
    menu = new MainMenu(startGame, startEditor, loadCustomLevel);
  } else {
    menu.show();
  }
}

function gameLoop(currentTime) {
  const dt = Math.min((currentTime - lastTime) / 1000, 0.1);
  lastTime = currentTime;

  if (currentMode === 'game' && game) {
    game.update(dt);
    game.render();
  } else if (currentMode === 'editor' && editor) {
    editor.update();
    editor.render();
  }

  requestAnimationFrame(gameLoop);
}

// Start with menu
showMenu();
requestAnimationFrame(gameLoop);