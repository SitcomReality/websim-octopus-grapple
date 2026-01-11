import { Terrain } from './Terrain.js';
import { Vector2D } from '../utils/Vector2D.js';
import { RENDERING, TERRAIN_TYPES } from '../utils/constants.js';

export class Level {
  constructor(width, height, useOrganic = false) {
    this.width = width;
    this.height = height;
    this.terrain = new Terrain(width, height, useOrganic);
    this.startPosition = new Vector2D(100, 100);
    this.finishPosition = new Vector2D(width - 100, 100);
    this.bounds = {
      left: 0,
      right: width,
      top: 0,
      bottom: height
    };
  }

  static createTestLevel() {
    const width = RENDERING.CANVAS_WIDTH * 2; // Double width test level
    const level = new Level(width, RENDERING.CANVAS_HEIGHT, true);
    
    // Floor
    const floorStartRow = level.terrain.rows - 3;
    level.terrain.fillRect(0, floorStartRow, level.terrain.cols, level.terrain.rows, TERRAIN_TYPES.SOLID);
    
    // Left wall
    level.terrain.fillRect(0, 0, 2, level.terrain.rows, TERRAIN_TYPES.SOLID);
    
    // Right wall
    level.terrain.fillRect(level.terrain.cols - 2, 0, level.terrain.cols, level.terrain.rows, TERRAIN_TYPES.SOLID);
    
    // Ceiling
    level.terrain.fillRect(0, 0, level.terrain.cols, 2, TERRAIN_TYPES.SOLID);
    
    // Platform (start area, screen 1)
    level.terrain.fillRect(6, 10, 16, 12, TERRAIN_TYPES.SOLID);
    // Replaced slippery with solid to simplify testing space
    level.terrain.fillRect(3, 15, 13, 17, TERRAIN_TYPES.SOLID);
    
    // Additional horizontal platforms across the level to connect screens
    // Mid-left platforms
    level.terrain.fillRect(18, 9, 28, 11, TERRAIN_TYPES.SOLID);
    // Replaced slippery with solid
    level.terrain.fillRect(22, 13, 30, 14, TERRAIN_TYPES.SOLID);
    
    // Central bridging platforms
    level.terrain.fillRect(30, 6, 36, 8, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(32, 11, 42, 12, TERRAIN_TYPES.SOLID);
    // Replaced slippery with solid
    level.terrain.fillRect(38, 14, 46, 15, TERRAIN_TYPES.SOLID);
    
    // Platform (screen 2 / near finish)
    level.terrain.fillRect(48, 8, 56, 10, TERRAIN_TYPES.SOLID);
    // Replaced non-attachable with solid so attachments are allowed
    level.terrain.fillRect(44, 13, 50, 14, TERRAIN_TYPES.SOLID);

    // Small high platforms for chaining swings
    level.terrain.fillRect(26, 3, 29, 4, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(40, 2, 44, 3, TERRAIN_TYPES.SOLID);

    level.startPosition = new Vector2D(120, 140);
    level.finishPosition = new Vector2D(width - 200, 200);
    
    return level;
  }

  isOutOfBounds(position) {
    return position.y > this.bounds.bottom;
  }

  toJSON() {
    return {
      width: this.width,
      height: this.height,
      terrain: this.terrain.toJSON(),
      startPosition: { x: this.startPosition.x, y: this.startPosition.y },
      finishPosition: { x: this.finishPosition.x, y: this.finishPosition.y }
    };
  }

  static fromJSON(data) {
    // Default to false if property missing
    const useOrganic = data.terrain && data.terrain.useOrganic !== undefined ? data.terrain.useOrganic : false;
    const level = new Level(data.width, data.height, useOrganic);
    level.terrain = Terrain.fromJSON(data.terrain, data.width, data.height);
    level.startPosition = new Vector2D(data.startPosition.x, data.startPosition.y);
    level.finishPosition = new Vector2D(data.finishPosition.x, data.finishPosition.y);
    return level;
  }
}