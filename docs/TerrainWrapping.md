# Terrain & Tentacle Wrapping — Current Implementation and Notes

Purpose
-------
This document explains the current terrain representation, collision logic, and the tentacle wrapping system used in the codebase, highlights where organic terrain and wrapping conflict, and suggests directions for a future redesign so visuals and physics align.

1) Terrain: data structures & representation
-------------------------------------------
- Grid-based cells:
  - Terrain is stored as a 2D grid of cells `cells[row][col]`. Each cell is an integer terrain type (AIR, SOLID, SLIPPERY, NON_ATTACHABLE).
  - Cell size: COLLISION.TERRAIN_CELL_SIZE (40 px).

- Vertices and quads:
  - `Terrain.vertices` is a (rows+1) x (cols+1) array of Vector2D vertex positions.
  - Each cell's geometry is defined by the quad: [top-left, top-right, bottom-right, bottom-left] = `getCellQuad(x,y)`.
  - Vertices may be jittered (organic mode) by a seeded RNG, controlled by `useOrganic`. Edge vertices remain straight at the level bounds.

- Access helpers:
  - `getCell(x,y)` returns the type for a grid index (safe to call out of bounds).
  - `getCellAtPosition(worldX,worldY)` checks a 3x3 neighborhood of approximate cell and uses point-in-polygon against each quad to determine the terrain type under a world point (respects jittered geometry).
  - `getNormalAtPosition(worldX,worldY)` searches nearby quads' edges that face air and returns the closest edge normal — used for escape nudges and collision correction.

- Construction:
  - `regenerateVertices()` builds the vertex grid with optional jitter for internal vertices when `useOrganic` is true. Jitter is a fraction of cellSize.

2) Collision detection (Fishbowl)
---------------------------------
- Circle-segment collisions:
  - `CollisionDetector.checkFishbowlTerrain` inspects a 3x3 neighborhood of cells around the fishbowl center and for each boundary edge between solid and air, computes circle-segment intersection with `checkCircleSegment`.
  - If collision detected, we resolve penetration by moving the fishbowl along the collision normal and reflect velocity along that normal. Several small iterative passes (4) are done per frame for corner stability.
  - Secondary checks:
    - If the center ends up inside solid, we use `getNormalAtPosition` to nudge out.
    - If no active collision found, we probe a few points just under the bowl to set `isGrounded` (prevents grounding flicker).

3) Tentacle wrapping logic (geometric, not physics)
---------------------------------------------------
- Tentacle state:
  - Flight: tentacle is a straight tip moving out from fishbowl (launchAngle, currentLength, targetLength).
  - Attached: tentacle has `anchorPoint` (initial attach) and `wrapPoints[]` (sequence of wrap vertices between anchor and bowl). `attachPoint` is final anchor.
  - Wrapping is purely geometric and does not add rigid constraints beyond how the tentacle physics uses the "effective attach point" (last wrap point or anchor).

- Wrapping process (`Tentacle.updateWrapping`):
  - Operates only if `isAttached`.
  - Compute the current effective anchor = last wrap point if exists else anchorPoint.
  - Cast along the segment from fishbowl to that effective anchor in small steps (STEP = 4 px), searching for any terrain cell that's not AIR and not NON_ATTACHABLE.
  - If a hit found:
    - Identify the cell's quad and choose the nearest vertex (corner) to the hit point as the candidate wrap vertex.
    - Nudge that chosen vertex slightly outward from the cell center to avoid instant self-occlusion.
    - A new wrap point is pushed only if:
      - The angle change (cosine similarity) between current anchor direction and candidate exceeds MIN_WRAP_ANGLE_COS (i.e., angle change is significant), AND
      - Distances meet MIN_WRAP_DISTANCE checks (to avoid tiny spurious wraps).
  - Unwrapping:
    - If there are wrapPoints, compute the previous reference (either prior wrapPoint or original anchor).
    - Cast from bowl to that previous reference; if segment is clear (no terrain hits) or extremely short, pop the last wrap point.

- Physics usage:
  - Physics uses `getEffectiveAttachPoint()` for the current radial segment (the last segment of rope).
  - For spring/restoration calculations, the code uses the full geometric total length (`getTotalLength`) to compare against the tentacle's `targetLength`. This reduces sudden length jumps when wrapping/unwrapping.
  - Tentacle's `attach()` recalculates currentLength to the actual hit point to avoid slack jumps when initially connecting.

4) Where Organic Terrain and Wrapping conflict (observed problems)
----------------------------------------------------------------
- Jittered vertex geometry vs sampling-based wrapping:
  - The wrapping probe samples cell interiors at small increments and reports any non-air cell as a hit; it then snaps to the nearest quad vertex. With jittered vertices, the visual boundary and the effective polygon used for "is point inside" can differ subtly from the sampled check, producing wrap points that visually appear off-surface (tentacle cutting corners or wrapping at odd spots).
  - Organic jitter creates many shallow concavities and vertices near the rope which are not meaningful obstacles; the wrapping algorithm is sensitive to tiny geometry changes and can create wraps for insignificant features, causing rapid spawn/pop of wrap points and sudden rope-length changes.

- Step-sampling misses thin geometry/rounding:
  - The step-based ray marching (STEP=4) can detect a cell interior hit but the nearest quad vertex chosen might not be the ideal geometric corner for wrapping (especially for large quads or very jagged borders). This yields the tentacle appearing to cut corners (visual mismatch).

- Too many potential wrap vertices:
  - `regenerateVertices` uses seeded jitter across many interior vertices. That increases number of candidate vertices significantly and makes the "nearest vertex" heuristic frequently choose nearby tiny corners.

- Inconsistent collision boundaries:
  - `getCellAtPosition` uses polygon point-in-polygon (accurate for hit detection against the quad), but wrapping uses a simpler `terrain.getCellAtPosition` on sample points. The two checks can disagree when jittered vertices produce quads that are non-rectangular, producing visual vs. logical mismatch.

5) Examples of failure modes
----------------------------
- Dangling beneath a ceiling with nearby jittered vertices: the algorithm sees a nearby cell edge/corner and creates a wrap point, which changes the rope geometry and can permit another wrap/unwrapping on the next frame — causing flicker.
- Wrapping around large blocks: rope snaps to a corner vertex inside the quad shape where the visual surface edge appears elsewhere, so the tentacle appears to cut off a corner.
- Rapid wrap/unwarp cycles when the distance to candidate vertices is near MIN_WRAP_DISTANCE or the similarity threshold edge.

6) Suggested directions for redesign (high level)
--------------------------------------------------
Goal: make visuals and wrap collision share the same authoritative geometry and make wrapping decisions stable and semantically meaningful.

A. Make terrain collision geometry explicit and coarser for wrapping:
   - Keep fine-grained visual “organic” vertex jitter for rendering only.
   - Introduce a separate collision mesh for wrapping and physics that is simpler:
     - Option 1: Axis-aligned cell boundaries (no jitter) for collision/wrapping.
     - Option 2: Polygonal simplified mesh built per region (convex decomposition) where wrapable corners are explicit.
   - Benefits: reduces spurious corners and makes the wrap logic deterministic and visually consistent.

B. Use edge-based wrapping instead of nearest-vertex heuristics:
   - Detect edge intersections and compute exact tangent/bitangent around the contacted edge instead of snapping to vertex.
   - Represent wrap reference points as edge points or true collision points (with an associated edge normal and edge endpoints).
   - This avoids snapping to visually awkward vertices and removes tiny concavity noise.

C. Introduce stability rules and hysteresis:
   - Add cooldown or minimum time before a newly added wrap point can be considered for immediate unwrapping.
   - Require a larger geometric threshold to add a wrap (e.g., minimum angle change and perpendicular distance to edge).
   - When unwrapping, require a robust sample that the straight segment is clear for a small margin beyond the rope width.

D. Reserve organic visuals as decorative layer:
   - Visual jitter should be decoupled from collision; visuals can be a displaced normal map or vertex offset drawn only during rendering.
   - Match the visual material edge with the underlying collision edge by drawing a highlight or shadow to avoid player confusion.

E. Alternative: explicit anchor points in level design:
   - For play-critical levels, designers can place explicit attach anchors or "wrap nodes" (snappable points) on geometry, so tentacle wraps only at intended points. Organic visuals remain but wrapping is limited to designer-intended spots.

F. Use edge padding and rope radius:
   - Account for the rope thickness when testing clear segments. Use a swept-circle segment test (capsule test) to avoid grabbing near-misses.

G. Smoothing and debouncing:
   - When the rope geometry changes (wrap/unwarp), blend displayed tentacle length smoothly or apply a brief physics interpolation so the player doesn't experience instantaneous jumps.

7) Short-term mitigations (quick code/parameter changes)
--------------------------------------------------------
- Increase MIN_WRAP_DISTANCE and MIN_WRAP_ANGLE_COS to reduce small-angle wraps.
- Increase nudge amount away from cell center so wrap points sit clearly outside the quad bounds.
- Delay unwrap by requiring the clear-line test to pass for multiple frames or for a minimum distance margin.
- Use the polygon-aware `getCellQuad` and point-in-polygon instead of raw cell interior sampling for wrapping detection (i.e., when you sample with `terrain.getCellAtPosition` you can directly use that quad/edge info to compute a proper edge hit point rather than nearest vertex).
- Add a "wrap debug" visualization to show considered candidate edges/vertices.

8) Recommended long-term plan
-----------------------------
- Separate visual mesh vs collision/wrapping mesh. Keep organic visuals, but create a simplified collision mesh (either grid-aligned or designer-edited polygons).
- Replace "snap-to-nearest-vertex" with "snap-to-edge-point" or "explicit wrap node".
- Represent wrap references as: { type: 'edge'|'node', edge: {p1,p2}, point: Vector2D } so unwrapping and physics work against consistent geometry.
- Use swept-capsule tests when probing for intersections so thin features and sampling artifacts are eliminated.
- Add hysteresis (time and distance) to prevent toggling of wrap points.
- Provide level-editing tools to mark important wrap nodes where designers want predictable behavior.

9) Summary of actionable steps for engineers
-------------------------------------------
1. Decouple rendering jitter from wrap/collision geometry.
2. Change wrapping hit-resolution to use edge intersection math (segment-segment intersection) rather than cell interior sampling + nearest vertex.
3. Store wrap anchors as edge-based points and include small outward offset computed from edge normal.
4. Implement hysteresis/cooldown for wrap/unwrap to stabilize behavior.
5. Add capsule-based intersection tests for robustness.
6. Expose designer-facing wrap anchors for level control when needed.

Appendix — concrete observations from current code
--------------------------------------------------
- `Terrain.regenerateVertices()` introduces jittered vertices used both for rendering quads and for `getCellAtPosition` tests — this makes wrapping sensitive to visual perturbations.
- `Tentacle.updateWrapping()` uses sampling (STEP loop) and nearest-vertex selection which is the primary cause of spurious wrap points on organic terrain.
- `getCellAtPosition()` uses point-in-polygon per quad and is more accurate than sampling, but current wrapping path does not use quad edge intersection math to derive precise contact points.
- The code already attempts stability (angle similarity, MIN_WRAP_DISTANCE) but constants are small (MIN_WRAP_ANGLE_COS = 0.995, MIN_WRAP_DISTANCE = 25) — these can be tuned or replaced by stronger geometry-based checks.

If you want, I can:
- Propose a specific edge-based wrapping algorithm with code snippets for segment-edge intersection, capsule-sweep tests, and an updated wrap point data structure.
- Implement a refactor that decouples visual jitter from collision meshes and migrate the wrapping logic to use edges instead of vertices.