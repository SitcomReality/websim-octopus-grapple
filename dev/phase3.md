
# Phase 3 – Rope Rewrite (Iterative Line Clipping)

Goal: Replace the current wrap-point state machine (`Tentacle.updateWrapping` + `Terrain` grid checks) with a stateless, deterministic iterative line-clipping algorithm that works over the new `TerrainCollisionMesh`.

At the end of this phase:

- The tentacle rope is solved every frame using a pure geometry pass over `TerrainEdge` segments.
- The rope path is defined as `Fishbowl -> Pivots[] -> BaseAnchor` with no grid sampling.
- The rope’s *physics* uses only the final effective attach point (last pivot or base anchor).

---

## 1. Existing Code to Replace

### 1.1 Wrapping & Rope Geometry
Key elements:

- `wrapPoints` array.
- `updateWrapping(terrain, fishbowlPos)` – currently uses `terrain.getCellAtPosition` and cell quads.
- `getEffectiveAttachPoint()` – used by physics for the final segment.

In Phase 3:

- **Delete** the existing `updateWrapping` implementation (grid-based stepping and vertex nudging).
- **Stop using** `terrain.getCellAtPosition` / `getCellQuad` inside tentacle logic.
- The tentacle will depend on `TerrainCollisionMesh` instead.

### 1.2 Terrain Collision for Rope
Current usage for rope:

- `checkTentacleSegment(p1, p2)` samples grid cells with `Terrain.getCellAtPosition`.

In Phase 3:

- `CollisionDetector` should no longer perform tentacle raymarching.
- Tentacle attachment and wrapping will query `TerrainCollisionMesh` directly.

Planned changes:

- Remove or stub `checkTentacleSegment` once rope uses mesh intersection only.
- Keep `checkFishbowlTerrain` for bowl/terrain collisions; it can gradually migrate to mesh-based logic in a later subphase.

---

## 2. New Rope / Mesh Interactions

### 2.1 TerrainCollisionMesh Intersection API
Add methods for rope logic:

- `intersectSegment(start, end)`:
  - Input: `Vector2D` start, `Vector2D` end.
  - Output: `{ hit: boolean, point?: Vector2D, edge?: TerrainEdge, t?: number }`, where `t` is param along [0,1] from start.

Implementation outline:

- Query candidate `TerrainEdge` segments via spatial hash (if implemented) or full list.
- For each edge, compute segment–segment intersection with parameter `t` from `start` to `end`.
- Return the hit with the smallest valid `t > ε`.

- Optional optimization:
  - `intersectCapsule(start, end, radius)` if rope thickness is added early; can be introduced in Phase 4 instead.

### 2.2 Rope Solver: Iterative Line Clipping
Responsibilities:

- Implement the “Iterative Line Clipping” algorithm described in your plan.
- Operate purely on geometry & mesh; **no** grid or SDF calls.

API sketch:
<CodeExampleMissing \>
Algorithm spec (per your pseudo-code):

- Initialize:
  - `start = fishbowlPos`
  - `target = baseAnchor`
  - `pivots = []`
- Loop up to `maxIterations`:
  - Cast a segment from `start` to `target` via `collisionMesh.intersectSegment`.
  - Pick the closest intersection to `start` (smallest positive `t` above a small epsilon).
  - Ignore edges flagged `NON_ATTACHABLE`.
  - If hit:
    - Let `P` be the intersection point.
    - Push `P` onto `pivots`.
    - Update `target = P` and repeat (this “wraps around” corners).
  - If no hit:
    - Path is clear; break.

Return value:

- `pivots` array; empty if straight line is unobstructed.

---

## 3. Integrating RopeSolver into Tentacle
Planned changes:

- Store base anchor (same as current `attachPoint`):

  - `this.baseAnchor = null;` (alias of `attachPoint` or a separate property).

- On attach:

  - Set `this.baseAnchor` to the terrain hit point.
  - Clear any previous `wrapPoints`.

- On every update (when attached):

  - Call `RopeSolver.solvePath(fishbowl.position, this.baseAnchor, level.collisionMesh)` or similar.
  - Store `this.wrapPoints = pivots` returned by the solver.
  - `getEffectiveAttachPoint()` becomes:
<CodeExampleMissing \>
- Remove the custom stepping and quad-based intersection code from `updateWrapping`.
- Rename `updateWrapping` to a simple wrapper that:
<CodeExampleMissing \>
---

## 4. Game Loop Wiring
Currently:

- `this.tentacle.updateWrapping(this.level.terrain, this.fishbowl.position);`
- Tentacle firing uses `CollisionDetector.checkTentacleSegment` for initial attach.

Changes:

1. Build / hold `TerrainCollisionMesh` on the `Level`:

   - `Level` gains `this.collisionMesh` and builds it from `Terrain` (Phase 1 work).
   - On load or resize, rebuild the mesh.

2. Tentacle initial attach:

   - Replace use of `CollisionDetector.checkTentacleSegment` with a mesh raycast:

     - Cast a segment in the launch direction up to `TENTACLE.MAX_LENGTH`.
     - Use `collisionMesh.intersectSegment` to find the closest attachable edge.
     - Attach at that point or abort if no hit.

3. Wrapping update:

   - Replace:
<CodeExampleMissing \>
- With:
<CodeExampleMissing \>
4. `CollisionDetector`:

   - Short-term: keep as-is for fishbowl/terrain until you move that to the mesh.
   - Long-term (optional subphase): migrate bowl collision to `TerrainCollisionMesh` too.

---

## 5. Renderer Rope Path
Current approach:

- Tentacle rendering already draws:

  - `Fishbowl -> wrapPoints (reverse) -> attachPoint`.

Post-Phase 3 behavior:

- Ensure the rope renderer uses the `wrapPoints` computed by `RopeSolver`:
  - Semantics remain: `Fishbowl -> Pivots[] -> BaseAnchor`.
- No major changes needed beyond verifying order and using `baseAnchor` instead of `attachPoint` if you rename.

---

## 6. End-of-Phase Checklist
- [ ] `TerrainCollisionMesh.intersectSegment` exists and returns the closest valid intersection along a segment.
- [ ] `RopeSolver.solvePath` implements the iterative line-clipping algorithm over mesh edges.
- [ ] `Tentacle.updateWrapping` is now a thin wrapper around `RopeSolver`.
- [ ] Tentacle firing uses mesh intersection instead of grid stepping.
- [ ] `CollisionDetector.checkTentacleSegment` is no longer used by the tentacle and can be removed or deprecated.
- [ ] Visual rope path matches the physics effective anchor and looks stable when wrapping around corners.