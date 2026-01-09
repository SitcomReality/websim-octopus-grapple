export class VoronoiNoise {
  constructor(seed = 12345) {
    this.seed = seed;
  }

  // Simple seeded random
  random(x, y) {
    const n = Math.sin(x * 12.9898 + y * 78.233 + this.seed) * 43758.5453;
    return n - Math.floor(n);
  }

  // Get random point in a cell
  getPoint(cellX, cellY) {
    return {
      x: cellX + this.random(cellX, cellY),
      y: cellY + this.random(cellX + 1, cellY + 1)
    };
  }

  // Voronoi distance field
  getDistance(x, y) {
    const cellX = Math.floor(x);
    const cellY = Math.floor(y);
    
    let minDist = Infinity;
    
    // Check neighboring cells
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const point = this.getPoint(cellX + dx, cellY + dy);
        const dist = Math.sqrt(
          Math.pow(x - point.x, 2) + 
          Math.pow(y - point.y, 2)
        );
        minDist = Math.min(minDist, dist);
      }
    }
    
    return minDist;
  }

  // Apply Voronoi perturbation to terrain edges
  perturb(cellX, cellY, cellSize, terrainType) {
    if (terrainType === 0) return false; // Air cells aren't perturbed
    
    const scale = 0.15; // Scale for Voronoi noise
    const threshold = 0.35; // Threshold for creating organic edges
    
    // Sample multiple points within the cell
    const samples = 4;
    let solidCount = 0;
    
    for (let sy = 0; sy < samples; sy++) {
      for (let sx = 0; sx < samples; sx++) {
        const sampleX = (cellX + (sx + 0.5) / samples) * scale;
        const sampleY = (cellY + (sy + 0.5) / samples) * scale;
        const dist = this.getDistance(sampleX, sampleY);
        
        if (dist < threshold) {
          solidCount++;
        }
      }
    }
    
    // Cell is solid if majority of samples are solid
    return solidCount > (samples * samples) / 2;
  }
}