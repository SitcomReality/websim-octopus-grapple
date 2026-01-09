import { COLLISION, TERRAIN_TYPES } from '../utils/constants.js';
import { Vector2D } from '../utils/Vector2D.js';
import { SeededRandom } from '../utils/SeededRandom.js';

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
    
    // Initialize empty grid
    for (let y = 0; y < this.rows; y++) {
      this.cells[y] = [];
      for (let x = 0; x < this.cols; x++) {
        this.cells[y][x] = TERRAIN_TYPES.AIR;
      }
    }

    this.regenerateVertices();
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
        if (x > 0 && x < this.cols && y > 0 && y < this.rows) {
          vx += rng.range(-jitter, jitter);
          vy += rng.range(-jitter, jitter);
        }

        this.vertices[y][x] = new Vector2D(vx, vy);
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

  // Get the 4 vertices that define the quad for cell x,y
  getCellQuad(x, y) {
    if (x < 0 || x >= this.cols || y < 0 || y >= this.rows) return null;
    return [
      this.vertices[y][x],         // Top-left
      this.vertices[y][x + 1],     // Top-right
      this.vertices[y + 1][x + 1], // Bottom-right
      this.vertices[y + 1][x]      // Bottom-left
    ];
  }

  // Check if a point is inside a polygon (Ray casting algorithm)
  isPointInPolygon(point, poly) {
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
    // Because of jitter, we might be physically inside a neighbor's quad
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
          if (quad && this.isPointInPolygon({x: worldX, y: worldY}, quad)) {
            return type;
          }
        }
      }
    }
    
    return TERRAIN_TYPES.AIR;
  }

  // Get the collision normal for a point inside the terrain
  // Returns vector pointing OUT of the terrain
  getNormalAtPosition(worldX, worldY) {
    const approximateX = Math.floor(worldX / this.cellSize);
    const approximateY = Math.floor(worldY / this.cellSize);
    const pos = new Vector2D(worldX, worldY);

    let bestDist = Infinity;
    let bestNormal = new Vector2D(0, -1);

    // Check 3x3 neighborhood
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = approximateX + dx;
        const cy = approximateY + dy;
        
        const type = this.getCell(cx, cy);
        if (type !== TERRAIN_TYPES.AIR) {
          const quad = this.getCellQuad(cx, cy);
          if (!quad) continue;

          // Check each edge of the quad
          // If the neighbor across that edge is AIR, it's a boundary edge
          // If the neighbor is SOLID, it's internal, ignore it
          
          const neighbors = [
             { x: 0, y: -1 }, // Top edge neighbor
             { x: 1, y: 0 },  // Right edge neighbor
             { x: 0, y: 1 },  // Bottom edge neighbor
             { x: -1, y: 0 }  // Left edge neighbor
          ];

          for (let i = 0; i < 4; i++) {
            const nx = cx + neighbors[i].x;
            const ny = cy + neighbors[i].y;
            
            // If neighbor is air (or boundary), this edge is collidable
            if (this.getCell(nx, ny) === TERRAIN_TYPES.AIR) {
              const p1 = quad[i];
              const p2 = quad[(i + 1) % 4];
              
              // Distance from point to line segment
              const dist = this.pointToSegmentDistance(pos, p1, p2);
              
              if (dist < bestDist) {
                bestDist = dist;
                // Normal is perpendicular to edge (p2 - p1)
                const edge = p2.subtract(p1);
                // We want normal pointing OUT of the cell.
                // Polygon winding is Clockwise (TopLeft -> TopRight -> BotRight -> BotLeft)? 
                // Let's check: (0,0) -> (1,0) -> (1,1) -> (0,1). Yes, CW.
                // Normal for CW edge (dx, dy) pointing out is (-dy, dx).
                bestNormal = new Vector2D(-edge.y, edge.x).normalize();
              }
            }
          }
        }
      }
    }
    
    return bestNormal;
  }

  pointToSegmentDistance(p, v, w) {
    const l2 = Math.pow(v.x - w.x, 2) + Math.pow(v.y - w.y, 2);
    if (l2 === 0) return p.distance(v);
    let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
    t = Math.max(0, Math.min(1, t));
    const projection = new Vector2D(
      v.x + t * (w.x - v.x),
      v.y + t * (w.y - v.y)
    );
    return p.distance(projection);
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
    // Vertices generated in constructor
    return terrain;
  }
}