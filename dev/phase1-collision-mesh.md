# Phase 1 – Collision Mesh (Geometry)

Goal: Introduce an explicit edge-based terrain collision mesh and decouple wrapping/collision from the jittered grid representation.

We keep the existing `Terrain` grid only as a *source* for mesh generation and for editor authoring – not for rope collision or detailed physics.

---

## 1. New Core Types

### 1.1 `TerrainEdge`
**New file**: `src/level/TerrainEdge.js`
Represents a single directed line segment in the world that blocks motion and/or anchors ropes.

```js
export class TerrainEdge {
  constructor(p1, p2, normal, material) {
    this.p1 = p1;         // Vector2D
    this.p2 = p2;         // Vector2D
    this.normal = normal; // unit Vector2D pointing toward air
    this.material = material; // 'solid' | 'slippery' | 'non_attachable'
  }
}