### 1.2 `SDFGenerator`
Responsibilities:

- Generate an `SDFField` from high-level inputs (existing grid blocks / rectangles).
- Provide both:
  - A rectangle-based SDF for current blocky levels.
  - A hook for more organic SDF in later phases (noise, metaballs).

Sketch:
Code
---

## 2. Marching Squares from SDF
We already plan to introduce a `TerrainCollisionMesh` in Phase 1, extracted from `Terrain.cells[][]`.

In Phase 2 we connect SDF → marching squares:

### 2.1 Extend / Implement `TerrainCollisionMesh`
In Phase 2:

- Ensure `TerrainCollisionMesh` can be constructed either:

  1. From `Terrain.cells` (Phase 1 path), or  
  2. From an `SDFField` (this phase).

- The marching squares algorithm should be implemented only once and accept a generic sampling callback (either grid occupancy or SDF sign).

Sketch (for the mesh class, defined in Phase 1 file):
Code
Modification targets (in Phase 2):

- **`dev/phase1-collision-mesh.md`**: update to reference SDF-based generation as an alternative input.
- **`src/level/Terrain.js`**: add a helper method:
  - `toSDFField()` which calls `SDFGenerator.fromTerrainGrid(this)`.

---

## 3. Renderer Integration
### 3.1 Renderer Update Hooks
Add capability to draw terrain via SDF:

- Add an optional render mode flag (e.g. `'grid' | 'sdf'`) or a boolean toggle.
- When in SDF mode:
  - Sample the SDF at a reasonable resolution (e.g. every few pixels).
  - Draw a shaded band around the zero level-set (distance near 0).
  - Keep the current quad rendering as the default fallback.

Planned changes:

- Add a new configuration property to `Renderer`:
Code
- Add a new method:
Code
- Extend `renderTerrain(terrain, camera, showGrid)` to:

  - Decide between `renderTerrain` (grid/quad) and `renderTerrainSDF` based on `terrainRenderMode`.
  - Maintain current behavior by default.

### 3.2 Level / Game Wiring
- `src/level/Level.js`
- `src/core/Game.js`
- `src/ui/LevelEditor.js`

Add SDF awareness:

- `Level`:
  - Hold an optional reference or configuration for SDF generation:
Code
- Provide a method `buildSDF()` that calls `this.terrain.toSDFField()` and stores it.

- `Game`:
  - Once the level is created or loaded, call `level.buildSDF()` if SDF is enabled.
  - Pass `level.terrainSDF` into `Renderer` after construction.

- `LevelEditor`:
  - Optionally expose a simple toggle (checkbox) “Use SDF visuals” which flips `renderer.terrainRenderMode`.
  - You can keep the terrain editing grid-based; no changes to authoring at this phase.

---

## 4. Serialization & Backwards Compatibility
Add:

- New (optional) field `terrainSDFMode` to level JSON.
- When absent, default to `'grid'` for visuals.

No SDF samples themselves are stored; they are regenerated on load from `Terrain`.

---

## 5. End-of-Phase Checklist
- [ ] `SDFField` and `SDFGenerator` exist and can build a signed-distance grid from current `Terrain` blocks.
- [ ] `TerrainCollisionMesh` can be created from either grid occupancy or SDF sign via a shared marching-squares implementation.
- [ ] `Renderer` can optionally draw terrain using an SDF visualization path.
- [ ] `Level` and `Game` know how to build and pass an SDF to the renderer.
- [ ] All existing levels load without changes; SDF visuals are opt-in and do not break current quad-based terrain rendering.