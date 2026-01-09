import { COLLISION, TERRAIN_TYPES } from '../utils/constants.js';
import { VoronoiNoise } from '../utils/VoronoiNoise.js';

export class Terrain {
  constructor(width, height, useOrganic = false) {
    this.cellSize = COLLISION.TERRAIN_CELL_SIZE;
    this.cols = Math.ceil(width / this.cellSize);
    this.rows = Math.ceil(height / this.cellSize);
    this.cells = [];
    this.useOrganic = useOrganic;
    this.voronoi = new VoronoiNoise();
    
    // Initialize empty grid - now stores terrain type instead of boolean
    for (let y = 0; y < this.rows; y++) {
      this.cells[y] = [];
      for (let x = 0; x < this.cols; x++) {
        this.cells[y][x] = TERRAIN_TYPES.AIR;
      }
    }
  }

  setCell(x, y, terrainType) {
    if (x >= 0 && x < this.cols && y >= 0 && y < this.rows) {
      this.cells[y][x] = terrainType;
    }
  }

  getCell(x, y) {
    if (x < 0 || x >= this.cols || y < 0 || y >= this.rows) return TERRAIN_TYPES.AIR;
    return this.cells[y][x];
  }

  getCellAtPosition(worldX, worldY) {
    const x = Math.floor(worldX / this.cellSize);
    const y = Math.floor(worldY / this.cellSize);
    const terrainType = this.getCell(x, y);
    
    // If organic mode is enabled and cell is solid, check Voronoi perturbation
    if (this.useOrganic && terrainType !== TERRAIN_TYPES.AIR) {
      const isSolid = this.voronoi.perturb(x, y, this.cellSize, terrainType);
      return isSolid ? terrainType : TERRAIN_TYPES.AIR;
    }
    
    return terrainType;
  }

  fillRect(startX, startY, endX, endY, terrainType = TERRAIN_TYPES.SOLID) {
    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        this.setCell(x, y, terrainType);
      }
    }
  }

  toJSON() {
    return {
      cols: this.cols,
      rows: this.rows,
      cellSize: this.cellSize,
      cells: this.cells,
      useOrganic: this.useOrganic
    };
  }

  static fromJSON(data, width, height) {
    const terrain = new Terrain(width, height, data.useOrganic || false);
    terrain.cells = data.cells;
    return terrain;
  }
}