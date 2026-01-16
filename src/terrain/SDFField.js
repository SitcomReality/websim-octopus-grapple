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
    this.cols = Math.ceil(width / resolution) + 1;
    this.rows = Math.ceil(height / resolution) + 1;
    
    // Float32Array for performance
    this.data = new Float32Array(this.cols * this.rows);
    // Initialize with a large positive value (far from any surface)
    this.data.fill(10000);
    
    // Material data (0: air, 1: solid, 2: slippery, 3: non_attachable)
    this.materials = new Uint8Array(this.cols * this.rows);
  }

  set(i, j, distance, material = 1) {
    if (i < 0 || i >= this.cols || j < 0 || j >= this.rows) return;
    const idx = j * this.cols + i;
    this.data[idx] = distance;
    this.materials[idx] = material;
  }

  get(i, j) {
    if (i < 0 || i >= this.cols || j < 0 || j >= this.rows) return 10000;
    return this.data[j * this.cols + i];
  }

  getMaterial(i, j) {
    if (i < 0 || i >= this.cols || j < 0 || j >= this.rows) return 0;
    return this.materials[j * this.cols + i];
  }

  /**
   * Samples distance at world coordinates (x, y) using bilinear interpolation.
   */
  sample(x, y) {
    const fx = x / this.resolution;
    const fy = y / this.resolution;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const ux = fx - i;
    const uy = fy - j;

    const v00 = this.get(i, j);
    const v10 = this.get(i + 1, j);
    const v01 = this.get(i, j + 1);
    const v11 = this.get(i + 1, j + 1);

    const v0 = v00 * (1 - ux) + v10 * ux;
    const v1 = v01 * (1 - ux) + v11 * ux;

    return v0 * (1 - uy) + v1 * uy;
  }

  /**
   * Computes normal at world coordinates (x, y).
   */
  getNormal(x, y) {
    const eps = 0.5;
    const dx = this.sample(x + eps, y) - this.sample(x - eps, y);
    const dy = this.sample(x, y + eps) - this.sample(x, y - eps);
    return new Vector2D(dx, dy).normalize();
  }
}