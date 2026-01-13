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

    // Floor (keep a deeper floor to match taller level)
    const floorStartRow = level.terrain.rows - 4;
    level.terrain.fillRect(0, floorStartRow, level.terrain.cols, level.terrain.rows, TERRAIN_TYPES.SOLID);

    // Walls and ceiling
    level.terrain.fillRect(0, 0, 2, level.terrain.rows, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(level.terrain.cols - 2, 0, level.terrain.cols, level.terrain.rows, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(0, 0, level.terrain.cols, 2, TERRAIN_TYPES.SOLID);

    // Start area platforms (clustered low)
    level.terrain.fillRect(6, Math.max(6, level.terrain.rows - 18), 16, Math.max(8, level.terrain.rows - 14), TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(10, Math.max(4, level.terrain.rows - 28), 14, Math.max(6, level.terrain.rows - 26), TERRAIN_TYPES.SOLID);

    // A vertical stagger of platforms for Tarzan-style chaining with varied heights
    level.terrain.fillRect(18, Math.max(8, level.terrain.rows - 32), 26, Math.max(10, level.terrain.rows - 30), TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(24, Math.max(4, level.terrain.rows - 46), 29, Math.max(6, level.terrain.rows - 44), TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(30, Math.max(2, level.terrain.rows - 64), 36, Math.max(4, level.terrain.rows - 62), TERRAIN_TYPES.SOLID);

    // Central bridging platforms at different vertical levels
    level.terrain.fillRect(34, Math.max(12, level.terrain.rows - 80), 40, Math.max(14, level.terrain.rows - 78), TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(38, Math.max(20, level.terrain.rows - 100), 46, Math.max(22, level.terrain.rows - 98), TERRAIN_TYPES.SOLID);

    // High small platforms for advanced swings
    level.terrain.fillRect(26, Math.max(1, level.terrain.rows - 140), 29, Math.max(2, level.terrain.rows - 138), TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(40, Math.max(1, level.terrain.rows - 120), 44, Math.max(2, level.terrain.rows - 118), TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(50, Math.max(2, level.terrain.rows - 160), 54, Math.max(4, level.terrain.rows - 158), TERRAIN_TYPES.SOLID);

    // Approaching finish: mid-height platform cluster
    level.terrain.fillRect(48, Math.max(30, level.terrain.rows - 90), 56, Math.max(32, level.terrain.rows - 88), TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(60, Math.max(24, level.terrain.rows - 70), 66, Math.max(26, level.terrain.rows - 68), TERRAIN_TYPES.SOLID);

    // Small decorative/stepping ledges across the map to add vertical variety
    for (let x = 12; x < 68; x += 8) {
      const yOffset = Math.floor((Math.sin(x * 0.5) + 1) * 8); // vary heights
      const yRow = Math.max(4, level.terrain.rows - (40 + yOffset));
      level.terrain.fillRect(x, yRow, x + 1, yRow + 1, TERRAIN_TYPES.SOLID);
    }

    // Start/finish positions adjusted for taller world
    // Place the start a bit to the right and a couple of cells above the first platform
    const startOffsetCols = 2; // shift slightly to the right
    const abovePlatformRows = 2; // number of cells above the first platform
    const firstPlatformRow = Math.max(6, level.terrain.rows - 18);
    level.startPosition = new Vector2D(
      120 + startOffsetCols * level.terrain.cellSize,
      (firstPlatformRow - abovePlatformRows) * level.terrain.cellSize
    );
    level.finishPosition = new Vector2D(width - 200, Math.max(200, level.terrain.cellSize * 6));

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