# Tentacle Wrap Debugging Notes

This document is a scratchpad for diagnosing why the rope still tunnels/slips through inflated collision edges, and for adding targeted debug tools to make rope/terrain interactions obvious.

---

## 1. Make the Rope Solver Observable

### 1.1. Visualize Rope Segments vs. Collision Mesh

**Goal:** See exactly which segment the solver thinks it is tracing, where it is detecting hits, and which edges it is ignoring.

Suggested additions:

- Add a `RopeDebug` toggle in code (e.g. a constant or a global flag).
- In `Renderer`, add a method like `renderRopeDebug(bowlPos, anchor, pivots, collisionMesh)` that:
  - Draws:
    - The raw segment from bowl → base anchor (thin line).
    - The final polyline bowl → pivots → anchor (bold, colored).
  - Highlights:
    - Each pivot with a numbered circle.
    - Any edges inside the AABB for `solvePath` with a subtle color.
  - Optionally draws the AABB that `TerrainCollisionMesh.getEdgesInAABB` uses for each solver iteration.

**Concrete debug overlay ideas:**

- Color-code:
  - Current solver segment: bright yellow.
  - Hit edge: bright red for that frame.
  - Previously hit edges in last N frames: orange.
- Annotate the current intersection `t` along the segment near the pivot point as text.

> Outcome: You can see whether the solver simply never sees an obstruction, or sees it and then “steps through” on the next iteration.

---

### 1.2. Log Solver Iterations and Hit Choices

**Goal:** Understand the iteration-by-iteration decision-making in `RopeSolver.solvePath`.

Suggested temporary logging (behind a `ROPE_DEBUG_VERBOSE` flag):

- For each `solvePath` call:
  - Log bowl → anchor distance.
  - Per iteration:
    - start and target positions.
    - whether `intersectSegment` found a hit.
    - the hit edge index or hash, material, normal, and `t`.
    - the resulting pivot point and advanced `currentStart`.
- After solving:
  - Log number of pivots, their coordinates, and the final segment’s min distance to nearby edges.

To avoid console spam:

- Only log when:
  - Number of pivots changes from last frame, or
  - A new edge is hit that wasn’t hit in the previous frame’s solution.

> Outcome: You can see when the solver “gives up early” (no hits found), or when pivots oscillate or disappear.

---

## 2. Check Collision Mesh Geometry

### 2.1. Edge Inflation & Normals Sanity

**Goal:** Confirm that inflated edges truly form an “outer shell” that the rope should not be able to pass through.

Debug steps:

1. In `TerrainCollisionMesh.fromTerrain` and `fromSDF`, temporarily:
   - Draw both raw edges and inflated edges:
     - Raw edges: dim gray lines.
     - Inflated edges: bright colored lines (already visualized in editor).
2. Add a small helper:
   - For a given sample point (mouse position or fishbowl center), draw:
     - The nearest edge.
     - A small line along its `normal`.

Sanity checks:

- Normals should always point into air:
  - When the fishbowl is above a floor, the floor normal.y should be negative.
  - When hanging from a ceiling, the ceiling normal.y should be positive.
  - For side walls, normals should point outward horizontally.
- Raw vs. inflated edges should appear as roughly parallel offsets, not crossing the original terrain.

> Outcome: You can verify that the rope is interacting with the intended “thickened” boundary and not with oddly flipped or intersecting edges.

---

### 2.2. Edge Density & Gaps

**Goal:** Ensure there are no gaps between edges large enough for the rope to fit through between frames.

Debug ideas:

- In editor, add a “gap inspector” mode:
  - Sample along each pair of adjacent edges, estimate the closest distance between them.
  - Highlight any gaps larger than some threshold (e.g. 2× `INFLATION_RADIUS`) in bright red.

- Runtime, for a few frames:
  - Around the rope path, sample random positions along the rope and find the nearest edge.
  - Visualize:
    - Each sample point as a dot.
    - A line to the nearest edge.
    - The numeric distance.

If the rope regularly passes through regions where the nearest edge is > `INFLATION_RADIUS`, you’ve found geometric holes in the mesh that need more edges or a different inflation strategy.

---

## 3. Cross-check Segment Intersection

### 3.1. Compare `intersectSegment` vs. `intersectCapsule`

**Goal:** Make sure that line–segment intersection isn’t missing hits that capsule distance would catch.

Debug approach:

- Add a temporary “capsule vs. line” comparison mode in `RopeSolver.solvePath`:
  - For each iteration, compute both:
    - `segmentHit = collisionMesh.intersectSegment(start, target, false)`.
    - `capsuleHit = collisionMesh.intersectCapsule(start, target, ropeRadius, false)` with `ropeRadius ~ INFLATION_RADIUS`.
  - Log when:
    - `segmentHit` is null but `capsuleHit` is not.
    - The hits refer to different edges or very different `t` values.

Next:

- For frames where this disagreement happens, visually draw:
  - The segment hit in one color.
  - The capsule hit in another.
  - The measured distance between rope segment and edge at the closest point.

> Outcome: If capsule hits terrain where segment doesn’t, then the rope “thickness” is still not being respected and `solvePath` might need to lean on capsule tests instead of pure line intersection.

---

### 3.2. Unit-style Tests for Intersection

**Goal:** Remove ambiguity in math functions by testing them in controlled scenarios.

Suggested small test harness (can be a hidden in-game debug scene):

- Place:
  - A single horizontal edge.
  - A single vertical edge.
  - A 45° diagonal edge.
- Fire a variety of segments and capsules through them with known expected intersections.

Test cases:

- Straight-on hits from above, below, left, right.
- Grazing hits at endpoints.
- Nearly parallel segments where precision issues matter.

Log and draw:

- The parametric `t` and the world-space hit point for both line and capsule.
- A red marker where the code thinks the intersection is.

> Outcome: You verify that `_segmentIntersection` and `_segmentSegmentClosestPoints` behave as expected before blaming them for runtime wrapping issues.

---

## 4. Rope Path vs. Physics Forces

### 4.1. Freeze Rope Path, Inspect Physics

**Goal:** Separate “rope path is wrong” from “physics is pushing the bowl through terrain despite a correct path”.

Debug mode:

- Add a keybind (e.g. `F1`) to **freeze the rope pivots**:
  - Once toggled, `RopeSolver.solvePath` is not called; instead, the last computed pivot chain is reused each frame.
- While frozen:
  - Visualize the rope path prominently.
  - Continue applying physics and collision.

Check:

- Does the bowl still manage to move in a way that implies the rope is “cutting through” terrain, even though pivots are stable?
  - If yes, the problem is in rope physics / spring / collision resolution.
  - If no, the problem is in rope path recomputation.

---

### 4.2. Inspect Spring Magnitude and Direction

**Goal:** Ensure the spring force is not pushing the fishbowl into terrain or overpowering collision resolution.

Debug steps:

- Log per frame when swinging:
  - `currentTotalLength`, `targetLength`, and their difference.
  - Computed springMagnitude before and after clamping.
  - Dot product between the spring force direction and the nearest edge normal.

Visual overlays:

- Draw the spring force vector at the bowl:
  - Color it red if it points into terrain (aligned with negative edge normal).
- Also draw the bowl’s velocity vector and the edge normal at the closest collision point.

> Outcome: You can see if forces are repeatedly pushing the bowl into terrain faster than the collision resolution can resolve, which would make the rope appear to tunnel through despite a good wrap path.

---

## 5. Frame-by-frame Repro Tools

### 5.1. Rewindable Input / Deterministic Seeds

**Goal:** Make a flaky bug reproducible frame-by-frame.

Suggestions:

- Turn on deterministic RNG:
  - You already have `SeededRandom`; ensure any randomness that affects terrain or background is seeded once at level load.
- Add a debug recorder:
  - Every frame, record:
    - Input state (keys pressed).
    - Bowl position, velocity, rotation.
    - Tentacle state (isActive, isAttached, anchor, pivots).
- Add a replay mode that:
  - Replays recorded inputs and steps the simulation deterministically frame-by-frame.
  - Allows stepping one frame forward/back with buttons.

> Outcome: You can capture a specific “rope slides through this corner” run and replay it until you understand exactly which frame the path or forces go wrong.

---

### 5.2. “Slow Motion Debug” Separate from Time Dilation

**Goal:** Decouple debug speed from gameplay time dilation so you can slow everything way down during tricky moments.

Suggestions:

- Add a debug-only multiplier (e.g. `DEBUG_TIME_SCALE`) that multiplies `dt` or multiplies the `timeScale` returned by `TimeController`.
- Toggle with a key: e.g. `F2` cycles between 1×, 0.25×, 0.05×.
- Combine with:
  - Pivots labeling.
  - Force vector visualization.

> Outcome: You can see the exact moment where the rope either fails to create a pivot or the bowl is pushed across the inflated edge.

---

## 6. Checklist: What to Verify in Practice

When you next test rope wrapping, run through this checklist:

1. **Geometry:**
   - [ ] Inflated collision mesh matches the visible terrain without obvious gaps.
   - [ ] Edge normals point consistently toward air.

2. **Intersection:**
   - [ ] `intersectSegment` and `intersectCapsule` agree on simple test setups.
   - [ ] Rope solver is not getting “no hit” when capsule sees one in real gameplay.

3. **Rope Path:**
   - [ ] Pivots appear at both near and far terrain corners when wrapping around an obstacle.
   - [ ] Pivots don’t flicker or disappear frame-to-frame when swinging near edges.

4. **Physics:**
   - [ ] Spring forces are not overwhelmingly large relative to collision resolution.
   - [ ] The bowl is not being pushed into terrain along the edge normal frame after frame.

5. **Stability:**
   - [ ] With rope path frozen, physics keeps the bowl outside terrain.
   - [ ] With fixed inputs replayed, the wrap behaves consistently on each run.

Once the above is instrumented and checked, it should be much clearer whether you need to:
- Adjust mesh inflation or intersection logic, or
- Tame physics forces / damping / collision iterations to keep the rope and bowl outside the terrain.