import { SDFField } from './SDFField.js';
import { TERRAIN_TYPES } from '../utils/constants.js';

export class SDFGenerator {
  /**
   * Generates an SDFField from a Terrain grid.
   * Currently uses a simple "union of boxes" approach based on the grid cells.
   */
  static fromTerrainGrid(terrain, resolution = 10) {
    const sdf = new SDFField(terrain.width, terrain.height, resolution);
    
    // For every sample point in the SDF field
    for (let j = 0; j < sdf.rows; j++) {
      for (let i = 0; i < sdf.cols; i++) {
        const wx = i * sdf.resolution;
        const wy = j * sdf.resolution;
        
        let minDistance = 10000;
        let bestMaterial = TERRAIN_TYPES.AIR;

        // Iterate through all solid cells in terrain to find the closest one
        // Note: For large levels, this should be optimized using a Jump Flood or brush-based approach.
        // For now, we sample the neighborhood.
        const gridX = Math.floor(wx / terrain.cellSize);
        const gridY = Math.floor(wy / terrain.cellSize);
        
        const searchRadius = 4; // Check nearby cells to find the surface
        for (let dy = -searchRadius; dy <= searchRadius; dy++) {
          for (let dx = -searchRadius; dx <= searchRadius; dx++) {
            const tx = gridX + dx;
            const ty = gridY + dy;
            const type = terrain.getCell(tx, ty);
            
            if (type !== TERRAIN_TYPES.AIR) {
              // Standard AABB SDF for a cell
              const cx = (tx + 0.5) * terrain.cellSize;
              const cy = (ty + 0.5) * terrain.cellSize;
              const hw = terrain.cellSize * 0.5;
              const hh = terrain.cellSize * 0.5;
              
              const dx_box = Math.abs(wx - cx) - hw;
              const dy_box = Math.abs(wy - cy) - hh;
              const d = Math.min(Math.max(dx_box, dy_box), 0.0) + 
                        Math.sqrt(Math.max(dx_box, 0.0)**2 + Math.max(dy_box, 0.0)**2);
              
              if (d < minDistance) {
                minDistance = d;
                bestMaterial = type;
              }
            }
          }
        }
        
        // If we are deep inside air, the distance remains high.
        // We negate the distance if we are "inside" the solid to follow the signed convention.
        // (Positive = Air, Negative = Solid)
        sdf.set(i, j, minDistance, bestMaterial);
      }
    }
    
    return sdf;
  }
}