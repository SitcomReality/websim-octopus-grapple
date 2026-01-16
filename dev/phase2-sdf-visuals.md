# Phase 2 – SDF Visuals & Mesh Generation

Goal: Introduce an SDF-based visual path for terrain and wire it into marching-squares mesh extraction, while keeping the current grid authoring/editor UX.

At the end of this phase:

- Terrain *physics* edges are still generated from the existing `Terrain` grid via marching squares.
- A new SDF pipeline exists that can drive both visuals and mesh generation in later phases.
- The renderer can optionally draw SDF-based terrain, but the existing quad rendering remains as a fallback.

---

## 1. New Core Types & Files

### 1.1 `SDFField`

**New file**: `src/terrain/SDFField.js`

Responsibilities:

- Represent a scalar field over world space (`distance(x, y)`), backing both visuals and mesh extraction.
- Provide simple composable primitives and combinators.

Sketch:

```js
// Not implemented yet – API target for this phase.
export class SDFField {
  constructor(width, height, resolution) {
    this.width = width;       // world width in px
    this.height = height;     // world height in px
    this.resolution = resolution; // px per sample
    this.samples = [];        // 2D scalar array: distance to surface
  }

  sample(i, j) {
    // returns signed distance at sample grid index (i, j)
  }

  worldToIndex(x, y) {
    // converts world coords -> sample indices
  }

  indexToWorld(i, j) {
    // converts sample indices -> world coords
  }
}