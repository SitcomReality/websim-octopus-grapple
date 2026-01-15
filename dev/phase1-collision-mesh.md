# Phase 1 – Collision Mesh (Geometry)

## Goals

- Introduce a **surface-centric collision mesh** built from edges instead of relying on cell adjacency for rope logic.
- Keep existing **grid-based terrain + fishbowl collision** functioning while we derive edges from the current `Terrain` implementation.
- Prepare a reusable edge query API for both fishbowl collision (later) and rope wrapping.

---

## Existing Systems & Files Involved

**Core terrain & collision:**
- `src/level/Terrain.js`  
  - Currently stores `cells[y][x]`, organic `vertices`, `getCellQuad`, and point queries.
- `src/systems/CollisionDetector.js`  
  - Uses terrain cell neighbors and `getCellQuad` to detect bowl-terrain collision.
  - Uses `getCellAtPosition` for tentacle segment hits.
- `src/utils/Vector2D.js`  
  - Used for points, distances, and normals.
- `src/utils/constants.js`  
  - `TERRAIN_TYPES`, `COLLISION.TERRAIN_CELL_SIZE` etc.

**Rope / wrapping (for later phases but relevant context):**
- `src/entities/Tentacle.js`  
  - Has `wrapPoints`, `updateWrapping`, `getEffectiveAttachPoint`, etc.
- `src/core/Game.js`  
  - Calls `tentacle.updateWrapping(this.level.terrain, this.fishbowl.position);`

---

## New Data Structures

### TerrainEdge

**New file:**
- `src/terrain/TerrainEdge.js` (new)

**Responsibility:**
- Represents a single collision edge (line segment) with a precomputed outward normal and material.

**Structure (conceptual):**
```js
export class TerrainEdge {
  constructor(p1, p2, normal, material) {
    this.p1 = p1;         // Vector2D
    this.p2 = p2;         // Vector2D
    this.normal = normal; // Vector2D (points toward AIR)
    this.material = material; // 'solid' | 'slippery' | 'non_attachable'
  }
}