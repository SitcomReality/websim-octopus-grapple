# Terrain & Rope Overhaul – Progress Update

_Last updated: current refactor state at time of this file._

This document summarizes how far along you are on the multi‑phase plan described in the `/dev` docs, and clarifies the current behavior of the rope wrapping system.

---

## High‑Level Status

- **Phase 1 – Collision Mesh (Geometry)**  
  **Mostly complete and in active use.**

- **Phase 2 – SDF Visuals & Mesh Generation**  
  **Core SDF pipeline implemented; used for visuals and alternative mesh path.**

- **Phase 3 – Rope Rewrite (Iterative Line Clipping)**  
  **Implemented and wired into gameplay; may still need tuning / debugging and some checklist cleanup.**

- **Phase 4 – Tuning, Thickness & Polish**  
  **Not started yet (no thickness / inflation / high‑level tuning beyond what was needed to get things functioning).**

---

## Phase 1 – Collision Mesh

**Planned:** introduce `TerrainCollisionMesh` + `TerrainEdge`, build edges from the grid (marching‑squares style), migrate bowl and tentacle collision off the raw grid.

**Implemented:**

- `TerrainEdge`  
  - Exists at `src/level/TerrainEdge.js` with `p1`, `p2`, `normal`, `material`.

- `TerrainCollisionMesh`  
  - Exists at `src/level/TerrainCollisionMesh.js`.
  - Built from `Terrain` via `static fromTerrain(terrain)` using a neighbor‑check approach over `cells` + `getCellQuad`.
  - Also supports `static fromSDF(sdf)` for SDF‑driven marching squares.
  - Provides:
    - `edges` array (flat list of `TerrainEdge`).
    - `getEdgesInAABB(minX, minY, maxX, maxY)` for broadphase.
    - `intersectSegment(start, end)` for rope / ray‑like queries (ignores `non_attachable` edges for rope).
    - Internal `_segmentIntersection` helper.

- `Terrain` integration  
  - `Terrain` (`src/level/Terrain.js`) owns:
    - `collisionMesh` property.
    - `rebuildCollisionMesh()` which calls `TerrainCollisionMesh.fromTerrain(this)`.
  - Terrain editing APIs (`setCell`, `resize`, `fillRect`) all call `rebuildCollisionMesh()` so the mesh stays up‑to‑date.
  - Level creation & loading:
    - `Level` (`src/level/Level.js`) creates a `Terrain`, which in turn builds its collision mesh in the constructor.
    - `Terrain.fromJSON` calls `rebuildCollisionMesh()` after restoring `cells`.

- **Fishbowl terrain collision – migrated to mesh**
  - `CollisionDetector.checkFishbowlTerrain` (`src/systems/CollisionDetector.js`) now:
    - Uses only `terrain.collisionMesh` edges (via `getEdgesInAABB`).
    - Uses `checkCircleEdge` against each candidate `TerrainEdge`.
    - Uses the edge’s stored `normal` for resolution and grounding checks.
  - No more `getCellQuad` usage in the runtime bowl collision path.

- **Tentacle collision – partially migrated**
  - Initial attach now uses the collision mesh:
    - In `Game.update`, during tentacle flight, you call  
      `mesh.intersectSegment(this.fishbowl.position, this.tentacle.position)`  
      and attach based on `hit.edge.material`.
  - This replaces the old grid stepping / `checkTentacleSegment` path in practice.

**Notable leftovers from Phase 1 checklist:**

- `CollisionDetector.checkTentacleSegment` has been effectively **superseded** by direct mesh queries in `Game`, but the doc still talks about it; any remaining references can be cleaned up or the method can be deleted if it’s no longer needed.
- Marching‑squares from the grid is implemented in spirit (via `fromTerrain` + organic vertices), though the implementation is tailored to your jittered grid rather than a classical “mask‑based” marching squares table.

---

## Phase 2 – SDF Visuals & Mesh Generation

**Planned:** introduce an SDF representation, generate it from the grid, allow SDF‑based rendering, and allow mesh generation from SDF.

**Implemented:**

- `SDFField`  
  - Implemented in `src/terrain/SDFField.js`.
  - Holds a sampled signed distance field at configurable resolution.
  - Provides:
    - `sample(x, y)` with bilinear interpolation.
    - `getNormal(x, y)` from finite differences.
    - `getMaterial(i, j)` to retrieve per‑sample material.

- `SDFGenerator`  
  - Implemented in `src/terrain/SDFGenerator.js`.
  - `fromTerrainGrid(terrain, resolution)` builds an SDF by sampling around grid cells (union‑of‑boxes style) and writes distance + material into `SDFField`.

- `Terrain` → SDF  
  - `Terrain.toSDFField()` calls `SDFGenerator.fromTerrainGrid(this, resolution)`, giving you a bridge from the existing grid to an SDF.

- `Level` / game wiring  
  - `Level` has `terrainSDF` and `buildSDF()` which calls `this.terrain.toSDFField()`.
  - `Game` constructor calls `this.level.buildSDF();`.
  - `Game.loadCustomLevel` path also calls `level.buildSDF()` after loading.

- Renderer integration  
  - `Renderer` (`src/systems/Renderer.js`) has:
    - `terrainRenderMode = 'grid' | 'sdf'`.
    - `renderTerrain(terrain, camera, showGrid, sdfField)` which delegates to `renderTerrainSDF` when in `'sdf'` mode and an SDF is present.
    - `renderTerrainSDF(sdf, camera)` which samples the SDF to draw terrain blocks, tinting by material.
  - `LevelEditor` exposes:
    - Checkbox “SDF Visuals” toggling `renderer.terrainRenderMode`.
    - Checkbox “Mesh Overlay” drawing `Renderer.renderCollisionMesh(...)`.

- `TerrainCollisionMesh.fromSDF`  
  - Implemented and uses an SDF‑driven marching squares mask to generate edges with normals from the SDF gradient.

**Remaining / optional Phase 2 work:**

- There’s no heavy reuse of the *same* marching‑squares implementation for both grid and SDF; instead you have:
  - A grid‑driven edge builder (`fromTerrain`).
  - An SDF‑driven builder (`fromSDF`).
- This is functionally fine; a later clean‑up could unify them behind a single generic marching‑squares helper if desired.

---

## Phase 3 – Rope Rewrite (Iterative Line Clipping)

**Planned:** remove the old wrap‑point state machine and grid sampling, and replace it with a stateless “iterative line clipping” solver over `TerrainCollisionMesh`.

**Current implementation & wiring:**

- `RopeSolver`  
  - Implemented at `src/systems/RopeSolver.js`.
  - API:  
    `RopeSolver.solvePath(start, baseAnchor, collisionMesh, maxIterations = 8)`.
  - Behavior:
    - Uses `collisionMesh.intersectSegment(currentStart, target)` to find the **closest** intersection to the current start along the segment toward the base anchor.
    - For each hit:
      - Adds the intersection point as a pivot.
      - Advances `currentStart` slightly along the hit edge’s normal (into free space).
      - Repeats until no intersection or `maxIterations` is reached.
    - Returns pivots ordered **from bowl toward anchor**.
  - This matches the Phase 3 “iterative line clipping” design: always consider the nearest hit from the current rope start; the geometry around corners emerges from repeated clipping.

- `TerrainCollisionMesh.intersectSegment`  
  - Already implemented and used directly by `RopeSolver` and by the initial attach logic.
  - Ignores `non_attachable` edges for rope logic (but not for bowl collision).

- `Tentacle` integration  
  - `Tentacle` now has:
    - `attachPoint` (base terrain anchor) and `anchorPoint` (currently same as `attachPoint`).
    - `wrapPoints` array (ordered from near bowl to near anchor).
    - `getEffectiveAttachPoint()` which returns the last pivot if any, otherwise `anchorPoint`.
  - `Tentacle.attach`:
    - Called with the terrain hit from the initial segment cast.
    - Sets `attachPoint` and `anchorPoint` to the hit point.
    - Clears `wrapPoints`.
    - Sets `currentLength` and `targetLength` based on actual attach distance (avoids slack jumps).
  - `Tentacle.updateWrapping(collisionMesh, fishbowlPos)`:
    - A thin wrapper around `RopeSolver.solvePath(fishbowlPos, this.anchorPoint, collisionMesh)`.
    - Stores the returned pivots (as `Vector2D` instances) into `this.wrapPoints`.
  - `Tentacle.getTotalLength`:
    - Uses the full polyline `fishbowl -> wrapPoints -> anchorPoint` for physics length calculations, as per the Phase 3 plan.

- **Game loop wiring**
  - Initial attach:
    - In `Game.update`, when the tentacle is flying, you cast  
      `mesh.intersectSegment(this.fishbowl.position, this.tentacle.position)`  
      to detect first terrain hit.
    - Material is read from `hit.edge.material`:
      - `solid` / `slippery` can attach.
      - `non_attachable` causes an immediate detach.
  - Wrapping update:
    - While attached, after swing physics, `Game.update` calls:  
      `this.tentacle.updateWrapping(this.level.terrain.collisionMesh, this.fishbowl.position);`
  - Renderer:
    - `Renderer.renderTentacle` draws `fishbowl -> wrapPoints -> anchorPoint`, which matches the solver output.

**About your current observation: “pivots only near the fishbowl”**

- The solver *deliberately* always takes the **closest intersection to the current rope start** on each iteration.
- Wrapping around a second (further) corner happens in subsequent iterations: once the first pivot is added and the start is nudged around that obstacle, the next cast from the new `currentStart` to the same `baseAnchor` can hit another edge and create a second pivot.
- So the fact that each individual iteration chooses the nearest hit is **expected**; however, if you are only ever seeing a single pivot and never additional wraps:
  - It likely means that, from the post‑pivot position, the straight segment to the base anchor is clear in your current test geometry.
  - That’s more about level shape / test cases than missing algorithm steps; the core multi‑pivot logic is present.

**Remaining Phase 3 items / polish:**

- Old grid‑based wrapping logic has effectively been replaced, but any stale functions or comments referring to `terrain.getCellAtPosition` for rope should be cleaned up where they still exist.
- Hardening:
  - Add extra safety checks for degenerate geometries (tiny edges, overlapping edges).
  - Possibly add iteration/time guards for extreme edge counts.

---

## Phase 4 – Tuning, Thickness & Polish

**Planned:** introduce rope thickness via mesh inflation or capsule tests, tune swing constants, and refine UX.

**Not yet implemented:**

- No explicit **mesh inflation** or **rope thickness**:
  - `TerrainCollisionMesh` edges are not offset by a radius.
  - No `intersectCapsule` for the rope; all rope tests are infinitely thin segments.
- No dedicated Phase 4 tuning pass:
  - Physics constants have been adjusted to work with the new solver, but there’s no separate “thickness‑aware” tuning yet.
- No additional “inflated edge” debug visualization.

---

## Summary of What’s Left

1. **Clarify / test wrapping behavior**
   - The iterative solver is implemented and integrated, but you may want:
     - Targeted test geometries (e.g., deliberate “C” or “S” shaped obstacles) to verify multiple pivots and tight wraps.
     - Additional debug drawing (e.g., edge normals, pivot indices) if wrap behavior is still confusing.

2. **Cleanup / doc alignment**
   - Remove any dead legacy rope methods that are no longer used (e.g., old `checkTentacleSegment` if still present anywhere).
   - Ensure comments and docs match the current mesh‑first implementation (no lingering references to grid‑based raymarching for the rope).

3. **Phase 4 work (future)**
   - Implement mesh inflation or rope capsule logic to give the rope thickness and reduce snagging.
   - Tune swing / slide / time dilation constants around the final geometry behavior.
   - Improve editor UX and debugging for materials and mesh.

In short: you now have a mesh‑based collision system, SDF visuals, and a functioning iterative rope solver wired into gameplay; remaining work is mostly clean‑up, testing specific wrap scenarios, and future “thickness + polish” improvements from Phase 4.