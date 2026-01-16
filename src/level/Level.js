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
    this.keyFragments = [];
    this.bounds = {
      left: 0,
      right: width,
      top: 0,
      bottom: height
    };
    // Optional SDF representation of terrain for visuals/mesh
    this.terrainSDF = null;
    this.buildSDF();
  }

  static createTestLevel() {
    const width = RENDERING.CANVAS_WIDTH * 2; // Double width test level
    const level = new Level(width, RENDERING.CANVAS_HEIGHT, true);
    
    const { cols, rows } = level.terrain;

    // Floor (bottom 3 rows)
    level.terrain.fillRect(0, rows - 3, cols, rows, TERRAIN_TYPES.SOLID);
    
    // Left wall
    level.terrain.fillRect(0, 0, 2, rows, TERRAIN_TYPES.SOLID);
    
    // Right wall
    level.terrain.fillRect(cols - 2, 0, cols, rows, TERRAIN_TYPES.SOLID);
    
    // Ceiling
    level.terrain.fillRect(0, 0, cols, 2, TERRAIN_TYPES.SOLID);
    
    // LOW PLATFORMS (Easy start)
    level.terrain.fillRect(6, 22, 16, 24, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(20, 24, 30, 26, TERRAIN_TYPES.SOLID);

    // MID HEIGHT PLATFORMS
    level.terrain.fillRect(14, 15, 24, 17, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(32, 18, 42, 20, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(48, 22, 56, 24, TERRAIN_TYPES.SOLID);

    // HIGH PLATFORMS (Tarzan swing zones)
    level.terrain.fillRect(8, 8, 14, 10, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(26, 10, 36, 12, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(44, 6, 52, 8, TERRAIN_TYPES.SOLID);
    
    // SMALL SWING ANCHORS (Ceiling hung)
    level.terrain.fillRect(18, 2, 20, 6, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(38, 2, 40, 7, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(54, 2, 56, 6, TERRAIN_TYPES.SOLID);

    // SLIPPERY CHALLENGE
    level.terrain.fillRect(30, 14, 38, 15, TERRAIN_TYPES.SLIPPERY);

    level.startPosition = new Vector2D(120, (rows - 5) * level.terrain.cellSize);
    level.finishPosition = new Vector2D(width - 200, 350);

    // Add some test fragments
    level.keyFragments = [
      new Vector2D(500, 400),
      new Vector2D(1000, 200),
      new Vector2D(1800, 600)
    ];
    
    return level;
  }

  isOutOfBounds(position) {
    return position.y > this.bounds.bottom;
  }

  buildSDF() {
    // Rebuild the terrain SDF from the current terrain grid
    this.terrainSDF = this.terrain.toSDFField();
  }

  toJSON() {
    return {
      width: this.width,
      height: this.height,
      terrain: this.terrain.toJSON(),
      startPosition: { x: this.startPosition.x, y: this.startPosition.y },
      finishPosition: { x: this.finishPosition.x, y: this.finishPosition.y },
      keyFragments: this.keyFragments.map(f => ({ x: f.x, y: f.y }))
    };
  }

  static fromJSON(data) {
    // Default to false if property missing
    const useOrganic = data.terrain && data.terrain.useOrganic !== undefined ? data.terrain.useOrganic : false;
    const level = new Level(data.width, data.height, useOrganic);
    level.terrain = Terrain.fromJSON(data.terrain, data.width, data.height);
    level.startPosition = new Vector2D(data.startPosition.x, data.startPosition.y);
    level.finishPosition = new Vector2D(data.finishPosition.x, data.finishPosition.y);
    level.keyFragments = (data.keyFragments || []).map(f => new Vector2D(f.x, f.y));
    level.buildSDF();
    return level;
  }
}