// Pseudo-API sketch – to be implemented in Phase 1
export class TerrainEdge {
  constructor(p1, p2, normal, material) {
    this.p1 = p1;         // Vector2D (world space)
    this.p2 = p2;         // Vector2D (world space)
    this.normal = normal; // unit Vector2D pointing toward air
    this.material = material; // 'solid' | 'slippery' | 'non_attachable'
  }
}