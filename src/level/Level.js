import { Terrain } from './Terrain.js';
import { Vector2D } from '../utils/Vector2D.js';
import { RENDERING } from '../utils/constants.js';

export class Level {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.terrain = new Terrain(width, height);
    this.startPosition = new Vector2D(100, 100);
    this.bounds = {
      left: 0,
      right: width,
      top: 0,
      bottom: height
    };
  }

  static createTestLevel() {
    const level = new Level(RENDERING.CANVAS_WIDTH, RENDERING.CANVAS_HEIGHT);
    
    // Floor
    const floorStartRow = level.terrain.rows - 3;
    level.terrain.fillRect(0, floorStartRow, level.terrain.cols, level.terrain.rows);
    
    // Left wall
    level.terrain.fillRect(0, 0, 2, level.terrain.rows);
    
    // Right wall
    level.terrain.fillRect(level.terrain.cols - 2, 0, level.terrain.cols, level.terrain.rows);
    
    // Ceiling
    level.terrain.fillRect(0, 0, level.terrain.cols, 2);
    
    // Platform (moved left)
    level.terrain.fillRect(6, 10, 16, 12);
    
    // Another platform (moved left)
    level.terrain.fillRect(3, 15, 13, 17);
    
    level.startPosition = new Vector2D(200, 600);
    
    return level;
  }

  isOutOfBounds(position) {
    return position.y > this.bounds.bottom;
  }
}