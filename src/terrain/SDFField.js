import { Vector2D } from '../utils/Vector2D.js';

/**
 * Represents a signed distance field over world space.
 * Higher resolution = more precise visuals and collision.
 */
export class SDFField {
  constructor(width, height, resolution = 10) {
    this.width = width;
    this.height = height;
    this.resolution = resolution;
    this.invResolution = 1 / resolution; // Optimization: avoid repeated division
    
    // Grid dimensions
    this.cols = Math.ceil(width * this.invResolution) + 1;
    this.rows = Math.ceil(height * this.invResolution) + 1;
    
    // Float32Array for performance (distance values)
    this.data = new Float32Array(this.cols * this.rows);
    this.data.fill(10000); // Initialize with "far" distance
    
    // Material data (0: air, 1: solid, 2: slippery, 3: non_attachable)
    this.materials = new Uint8Array(this.cols * this.rows);
  }

  set(i, j, distance, material = 1) {
    // Optimization: Unsigned shift for faster bounds check
    if ((i >>> 0) < this.cols && (j >>> 0) < this.rows) {
      const idx = j * this.cols + i;
      this.data[idx] = distance;
      this.materials[idx] = material;
    }
  }

  get(i, j) {
    if ((i >>> 0) < this.cols && (j >>> 0) < this.rows) {
      return this.data[j * this.cols + i];
    }
    return 10000;
  }

  getMaterial(i, j) {
    if ((i >>> 0) < this.cols && (j >>> 0) < this.rows) {
      return this.materials[j * this.cols + i];
    }
    return 0;
  }

  /**
   * Samples distance at world coordinates (x, y) using bilinear interpolation.
   */
  sample(x, y) {
    const fx = x * this.invResolution;
    const fy = y * this.invResolution;
    
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    
    // Local coordinates in cell for interpolation weights
    const ux = fx - i;
    const uy = fy - j;

    // Fetch 4 neighbors (get() handles bounds)
    const v00 = this.get(i, j);
    const v10 = this.get(i + 1, j);
    const v01 = this.get(i, j + 1);
    const v11 = this.get(i + 1, j + 1);

    // Bilinear blend
    const v0 = v00 + (v10 - v00) * ux;
    const v1 = v01 + (v11 - v01) * ux;

    return v0 + (v1 - v0) * uy;
  }

  /**
   * Computes normal at world coordinates (x, y).
   */
  getNormal(x, y) {
    const eps = 1.0;
    // Central difference sampling
    const dx = this.sample(x + eps, y) - this.sample(x - eps, y);
    const dy = this.sample(x, y + eps) - this.sample(x, y - eps);
    return new Vector2D(dx, dy).normalize();
  }
}