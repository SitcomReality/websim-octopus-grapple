import { SDFField } from './SDFField.js';
import { TERRAIN_TYPES } from '../utils/constants.js';

export class SDFGenerator {
  /**
   * Generates an SDFField from a Terrain grid.
   * Optimized to use a smaller kernel radius and pre-calculations.
   */
  static fromTerrainGrid(terrain, resolution = 10) {
    const sdf = new SDFField(terrain.width, terrain.height, resolution);
    const cellSize = terrain.cellSize;
    const halfCell = cellSize * 0.5;
    
    // Optimization: Reduced search radius from 4 to 2 (25 neighbors vs 81).
    // This maintains sufficient accuracy for collision/surface rendering while
    // significantly reducing generation time (O(N) * K).
    const searchRadius = 2;

    const rows = sdf.rows;
    const cols = sdf.cols;
    const res = sdf.resolution;
    const tRows = terrain.rows;
    const tCols = terrain.cols;
    const tCells = terrain.cells;

    for (let j = 0; j < rows; j++) {
      const wy = j * res;
      const gridY = Math.floor(wy / cellSize);
      
      // Pre-calculate vertical bounds for neighbor check
      const startY = Math.max(0, gridY - searchRadius);
      const endY = Math.min(tRows - 1, gridY + searchRadius);

      for (let i = 0; i < cols; i++) {
        const wx = i * res;
        const gridX = Math.floor(wx / cellSize);
        
        let minDistance = 10000;
        let bestMaterial = TERRAIN_TYPES.AIR;

        // Horizontal bounds
        const startX = Math.max(0, gridX - searchRadius);
        const endX = Math.min(tCols - 1, gridX + searchRadius);

        // Iterate over relevant terrain cells
        for (let ty = startY; ty <= endY; ty++) {
          const row = tCells[ty];
          const cy = ty * cellSize + halfCell;
          const dyBase = Math.abs(wy - cy) - halfCell;
          // Optimization tip: dyBase max(0)^2 could be precalculated here if needed,
          // but Math.sqrt dominates cost anyway.

          for (let tx = startX; tx <= endX; tx++) {
            const type = row[tx];
            if (type === TERRAIN_TYPES.AIR) continue;

            const cx = tx * cellSize + halfCell;
            const dxBox = Math.abs(wx - cx) - halfCell;
            
            // Signed distance to 2D Box
            // d < 0 inside, d > 0 outside
            const dOutside = Math.sqrt(Math.max(dxBox, 0)**2 + Math.max(dyBase, 0)**2);
            const dInside = Math.min(Math.max(dxBox, dyBase), 0);
            const d = dOutside + dInside;
            
            if (d < minDistance) {
              minDistance = d;
              bestMaterial = type;
            }
          }
        }
        
        sdf.set(i, j, minDistance, bestMaterial);
      }
    }
    
    return sdf;
  }
}