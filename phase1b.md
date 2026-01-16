### 1.2 `TerrainCollisionMesh`
Responsibilities:

- Hold a flat list of `TerrainEdge` instances.
- Provide query APIs for line/segment tests, initially via simple linear scans.
- Later phases can add spatial hashing or grids if needed.

Planned API:
<CodeExampleMissing \>
---

## 2. Marching Squares over Existing Terrain
We use the current `Terrain` grid (`src/level/Terrain.js`) as the input to a marching-squares-like extraction step that outputs a dense edge list.

### 2.1 New Utility: `MarchingSquares`
Responsibilities:

- Input: `Terrain` instance (using its `cells`, `cellSize`, and `getCell`).
- Output: array of `TerrainEdge` objects forming a continuous contour where terrain transitions from `AIR` to non-`AIR`.

Implementation notes:

- Start with a straightforward “binary field” approach:
  - Consider **solid** where `cellType !== TERRAIN_TYPES.AIR`.
  - Later, we can differentiate materials (`SOLID`, `SLIPPERY`, `NON_ATTACHABLE`) per edge by sampling the dominant material in that cell.
- For each grid square (2x2 cells), compute a 4-bit mask and produce 0–4 segments according to standard marching squares cases.
- Each produced segment:
  - Is represented as two `Vector2D` points interpolated along the grid cell edges.
  - Is given a **normal** that points from solid into air:
    - Compute edge direction `d = p2 - p1`.
    - Normal `n = (−d.y, d.x)` and pick orientation that points into the air side by sampling a small offset.
  - Is given a **material**:
    - For now, take the most “solid” material among the 4 cells (prefer `NON_ATTACHABLE` over `SLIPPERY` over `SOLID` if multiple present).

The public API should look like:
<CodeExampleMissing \>
### 2.2 Hooking into `Terrain`
Add:

- A new property: `collisionMesh` (instance of `TerrainCollisionMesh`).
- A method: `rebuildCollisionMesh()` that:
  - Calls `buildCollisionEdgesFromTerrain(this)` from `MarchingSquares`.
  - Constructs/updates `TerrainCollisionMesh` with the resulting edges.

Lifecycle:

- **Constructor**: after initial grid initialization, call `this.rebuildCollisionMesh()`.
- **`resize` / `regenerateVertices` / `setCell` / `fillRect`**:
  - After any destructive edit to the terrain grid, we **either**:
    - Immediately call `rebuildCollisionMesh()` (simplest, slower).
    - Or defer to a later “dirty flag” system (optimization for later).

For Phase 1, it is acceptable to regenerate the mesh eagerly whenever the level changes.

---

## 3. Integrating with Collision Logic
### 3.1 `CollisionDetector` – switch to edge-based collision for the bowl
Target behavior:

- **Short-term**: keep existing circle–quad logic, add **new** edge-based circle collision methods but *do not remove* the grid-based code immediately.
- **End-of-phase**: rely on `Terrain.collisionMesh` + `TerrainEdge` for circle–terrain collision and tentacle intersection, and eliminate all direct uses of `getCellQuad`/`vertices` in runtime collision checks.

Steps:

1. **Introduce edge-based circle collision helper**:

   - New method: `checkCircleEdge(circlePos, radius, edge: TerrainEdge)`:
     - Compute closest point on segment `edge.p1 -> edge.p2` to the circle center.
     - If distance < radius, create collision info using `edge.normal`.
   - New loop: iterate over `terrain.collisionMesh.edges` (or a subset using a simple bounding-box prefilter) to find the deepest penetration.

2. **Refactor `checkFishbowlTerrain`**:

   - Replace the 3x3 `getCell` / `getCellQuad` neighborhood lookup with a scan over edges near the bowl:
     - Naive: loop over all edges, check bounding-box overlap with bowl.
     - For each candidate edge, run `checkCircleEdge`.
   - Preserve:
     - Position correction.
     - Velocity reflection using the collision normal.
     - Grounding detection based on `normal.y`.

3. **Refactor `checkTentacleSegment`** (temporary):

   - Phase 1 still uses the old tentacle system, but we can already move from grid sampling to edge intersections.
   - Replace stepping through `getCellAtPosition` with:
     - Casting a single segment `p1 -> p2` and checking for intersections with all edges of the collision mesh.
     - Use standard segment–segment intersection.
     - Choose the closest intersection to `p1`.
   - Determine `canAttach` and `isSlippery` from `edge.material`.

4. **Remove grid-dependent helpers** when stable:

   - Once edge-based collision is working:
     - Remove `checkCircleSegment` usage for terrain edges (the method itself can be deleted or moved to a generic geometry helper).
     - Minimize/eliminate uses of `getCellQuad` and `vertices` in `CollisionDetector`.
   - Note: `Terrain.getCellAtPosition` / `getNormalAtPosition` might still be useful for editor UX and may be refactored later to use the collision mesh.

---

## 4. Editor & Level Integration
### 4.1 `Level` hookup
- Ensure that when a `Level` is created or loaded:
  - After the `Terrain` is instantiated (`new Terrain(...)` or `Terrain.fromJSON`), `terrain.rebuildCollisionMesh()` has been called.
- When we change `terrain` via the editor and then re-enter the game using a custom level:
  - The mesh must already be current.

### 4.2 `LevelEditor`
- After terrain editing operations that meaningfully change geometry (e.g., `setCell`, `fillRect`, clearing, resizing):
  - Call `this.level.terrain.rebuildCollisionMesh()` before rendering in-game or before saving.
- For performance, Phase 1 can regenerate the mesh on mouse-up or on specific events; we don’t need to optimize heavily yet.

---

## 5. End-of-Phase 1 Invariants
By the end of Phase 1:

- `Terrain` instances own a `TerrainCollisionMesh` built by a marching-squares-like algorithm.
- `CollisionDetector` uses the collision mesh (edges) for:
  - Circle–terrain collision for the fishbowl.
  - Tentacle “ray” intersection checks.
- The existing grid (`cells`, `getCellQuad`, `vertices`) is still present for the editor and for feeding marching squares, but no wrapping logic or in-game collision code depends directly on it anymore.