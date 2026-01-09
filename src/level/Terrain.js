import { COLLISION, RENDERING } from '../utils/constants.js';

export class Terrain {
  constructor(width, height) {
    this.cellSize = COLLISION.TERRAIN_CELL_SIZE;
    this.cols = Math.ceil(width / this.cellSize);
    this.rows = Math.ceil(height / this.cellSize);
    this.cells = [];
    
    // Initialize empty grid
    for (let y = 0; y < this.rows; y++) {
      this.cells[y] = [];
      for (let x = 0; x < this.cols; x++) {
        this.cells[y][x] = false; // false = air, true = solid
      }
    }
  }

  setCell(x, y, solid) {
    if (x >= 0 && x < this.cols && y >= 0 && y < this.rows) {
      this.cells[y][x] = solid;
    }
  }

  getCell(x, y) {
    if (x < 0 || x >= this.cols || y < 0 || y >= this.rows) return false;
    return this.cells[y][x];
  }

  getCellAtPosition(worldX, worldY) {
    const x = Math.floor(worldX / this.cellSize);
    const y = Math.floor(worldY / this.cellSize);
    return this.getCell(x, y);
  }

  fillRect(startX, startY, endX, endY, solid = true) {
    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        this.setCell(x, y, solid);
      }
    }
  }
}