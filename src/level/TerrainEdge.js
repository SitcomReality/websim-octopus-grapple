import { Vector2D } from '../utils/Vector2D.js';

export class TerrainEdge {
  /**
   * @param {Vector2D} p1
   * @param {Vector2D} p2
   * @param {Vector2D} normal - unit vector pointing toward air
   * @param {'solid' | 'slippery' | 'non_attachable'} material
   */
  constructor(p1, p2, normal, material) {
    this.p1 = p1;
    this.p2 = p2;
    this.normal = normal;
    this.material = material;
  }
}