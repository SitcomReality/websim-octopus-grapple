import { COLLISION, TERRAIN_TYPES } from '../utils/constants.js';
import { Vector2D } from '../utils/Vector2D.js';
import { SeededRandom } from '../utils/SeededRandom.js';
import { TerrainCollisionMesh } from './TerrainCollisionMesh.js';
import { SDFGenerator } from '../terrain/SDFGenerator.js';

export class Terrain {
  constructor(width, height, useOrganic = false) {
    this.cellSize = COLLISION.TERRAIN_CELL_SIZE;
    this.cols = Math.ceil(width / this.cellSize);
    this.rows = Math.ceil(height / this.cellSize);
    this.width = width;
    this.height = height;
    this.cells = [];
    this.useOrganic = useOrganic;
    this.vertices = [];
    this.collisionMesh = null;
    
    // Initialize empty grid
    for (let y = 0; y < this.rows; y++) {
      this.cells[y] = new Uint8Array(this.cols).fill(TERRAIN_TYPES.AIR);
    }

    this.regenerateVertices();
    this.rebuildCollisionMesh();
  }

  resize(newWidth) {
    const oldCols = this.cols;
    this.width = newWidth;
    this.cols = Math.ceil(newWidth / this.cellSize);
    
    // Resize rows
    for (let y = 0; y < this.rows; y++) {
      if (this.cols > oldCols) {
        // Extend: Create new array with more space
        const newRow = new Uint8Array(this.cols);
        newRow.set(this.cells[y]); // Copy old data
        this.cells[y] = newRow;
      } else if (this.cols < oldCols) {
        // Shrink: Slice (creates copy)
        this.cells[y] = this.cells[y].slice(0, this.cols);
      }
    }
    
    this.regenerateVertices();
    this.rebuildCollisionMesh();
  }

  isValidCell(x, y) {
    return x >= 0 && x < this.cols && y >= 0 && y < this.rows;
  }

  regenerateVertices() {
    this.vertices = [];
    const rng = new SeededRandom(12345); // Constant seed for consistency
    const jitter = this.useOrganic ? this.cellSize * 0.35 : 0;

    for (let y = 0; y <= this.rows; y++) {
      this.vertices[y] = [];
      for (let x = 0; x <= this.cols; x++) {
        // Base position
        let vx = x * this.cellSize;
        let vy = y * this.cellSize;

        // Apply jitter to internal vertices (edges stay straight for bounds)
        if (jitter > 0 && x > 0 && x < this.cols && y > 0 && y < this.rows) {
          vx += rng.range(-jitter, jitter);
          vy += rng.range(-jitter, jitter);
        }

        this.vertices[y][x] = new Vector2D(vx, vy);
      }
    }
  }

  rebuildCollisionMesh() {
    this.collisionMesh = TerrainCollisionMesh.fromTerrain(this);
  }

  toSDFField(resolution = 10) {
    return SDFGenerator.fromTerrainGrid(this, resolution);
  }

  setCell(x, y, terrainType) {
    if (this.isValidCell(x, y)) {
      this.cells[y][x] = terrainType;
      // Note: rebuildCollisionMesh is NOT called automatically here for performance.
      // Callers must invoke it after batch updates.
    }
  }

  getCell(x, y) {
    if (!this.isValidCell(x, y)) return TERRAIN_TYPES.AIR;
    return this.cells[y][x];
  }

  // Get the 4 vertices that define the quad for cell x,y
  getCellQuad(x, y) {
    if (!this.isValidCell(x, y)) return null;
    return [
      this.vertices[y][x],         // Top-left
      this.vertices[y][x + 1],     // Top-right
      this.vertices[y + 1][x + 1], // Bottom-right
      this.vertices[y + 1][x]      // Bottom-left
    ];
  }

  // Check if a point is inside a polygon (Ray casting algorithm)
  static isPointInPolygon(point, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y;
      const xj = poly[j].x, yj = poly[j].y;
      
      const intersect = ((yi > point.y) !== (yj > point.y))
          && (point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  // Enhanced getCellAtPosition that respects organic quads
  getCellAtPosition(worldX, worldY) {
    // Optimization: Only check the cell we are roughly in and its neighbors
    const approximateX = Math.floor(worldX / this.cellSize);
    const approximateY = Math.floor(worldY / this.cellSize);
    
    // Check 3x3 neighborhood
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = approximateX + dx;
        const cy = approximateY + dy;
        
        const type = this.getCell(cx, cy);
        if (type !== TERRAIN_TYPES.AIR) {
          const quad = this.getCellQuad(cx, cy);
          if (quad && Terrain.isPointInPolygon({x: worldX, y: worldY}, quad)) {
            return type;
          }
        }
      }
    }
    
    return TERRAIN_TYPES.AIR;
  }

  fillRect(startX, startY, endX, endY, terrainType = TERRAIN_TYPES.SOLID) {
    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        this.setCell(x, y, terrainType);
      }
    }
    this.rebuildCollisionMesh();
  }

  toJSON() {
    const rle = [];
    let currentVal = this.cells[0][0];
    let count = 0;

    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const val = this.cells[y][x];
        if (val === currentVal) {
          count++;
        } else {
          rle.push(count, currentVal);
          currentVal = val;
          count = 1;
        }
      }
    }
    rle.push(count, currentVal);

    return {
      cols: this.cols,
      rows: this.rows,
      cellSize: this.cellSize,
      rleCells: rle,
      useOrganic: this.useOrganic
    };
  }

  static fromJSON(data, width, height) {
    const terrain = new Terrain(width, height, data.useOrganic || false);
    
    if (data.rleCells) {
      let cellIdx = 0;
      const totalCells = terrain.rows * terrain.cols;
      for (let i = 0; i < data.rleCells.length; i += 2) {
        const count = data.rleCells[i];
        const val = data.rleCells[i + 1];
        for (let j = 0; j < count; j++) {
          if (cellIdx < totalCells) {
            const x = cellIdx % terrain.cols;
            const y = Math.floor(cellIdx / terrain.cols);
            terrain.cells[y][x] = val;
            cellIdx++;
          }
        }
      }
    } else if (data.cells) {
      // Legacy support for uncompressed levels
      for (let y = 0; y < terrain.rows && y < data.cells.length; y++) {
        const rowData = data.cells[y];
        for (let x = 0; x < terrain.cols && x < rowData.length; x++) {
          terrain.cells[y][x] = rowData[x];
        }
      }
    }
    
    terrain.rebuildCollisionMesh();
    return terrain;
  }
}