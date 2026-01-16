# Phase 4 – Tuning, Thickness & Polish

Goal: Refine the new mesh + rope system with thickness, friction, slide tuning, and UX polish, without altering the core algorithms established in Phases 1–3.

At the end of this phase:

- Rope has an effective thickness and behaves robustly around tight corners.
- Mesh and collision feel forgiving (less snagging / tunneling).
- Time dilation, aim, and visuals are tuned around the new behavior.

---

## 1. Rope Thickness & Mesh Inflation

### 1.1 Mesh Inflation (Preferred)
Add support to “inflate” terrain edges outward by a small radius (e.g. rope radius):

- When generating `TerrainEdge` normals in marching squares (Phase 1), create a parallel offset:

  - For each edge, move its line segment along its normal by `inflateRadius`.
  - Effective collision/tentacle queries see a slightly expanded environment.

- Config:

  - Add `INFLATION_RADIUS` in `constants.js`, e.g.:
<CodeExampleMissing \>
- Apply during mesh build:

  - `TerrainCollisionMesh.fromGrid` / `fromSDF` should take an optional `inflate` parameter; default from constants.

This approach makes both bowl and rope “thicker” in an inexpensive, unified way.

### 1.2 Capsule Intersections (Optional Alternative)

If you prefer not to inflate the entire mesh:

- Add `intersectCapsule(start, end, radius)` to `TerrainCollisionMesh` (or a helper module):

  - Treat rope as a capsule (segment with radius).
  - Compute distance from edge to segment; treat intersections where distance < radius as hits.

This method is more precise per-rope but more expensive; keep it optional.

---

## 2. Material Properties & Slide Tuning
### 2.1 Edge-Level Materials

- When building the collision mesh, tag each `TerrainEdge` with:

  - `material: 'solid' | 'slippery' | 'non_attachable'` (from the originating cell type).

- Ensure this material is used consistently:

  - Rope attach:
    - `NON_ATTACHABLE` edges are ignored by `RopeSolver` and initial attach rays.
  - Rope slide:
    - `slippery` edges cause gradual rope extension (`TENTACLE.SLIP_SPEED`) already; update that logic to use edge material if necessary.
  - Bowl collision:
    - Slippery edges reduce friction / bounce differently in `CollisionDetector` once migrated to mesh.

### 2.2 Tuning Constants
Review and adjust:

- `PHYSICS.SWING_STIFFNESS`, `SWING_RADIAL_DAMPING`, `SWING_TANGENTIAL_FORCE`:
  - Re-tune them with the new rope solver to avoid over-stiff or jittery swings.
- `TENTACLE.SPRING_CONSTANT`, `TENTACLE.SLIP_SPEED`:
  - Match the feel of sliding along edges after thickness and inflation changes.
- `TIME_DILATION` thresholds:
  - Ensure slow-mo still feels good with higher or lower maximum swing speeds.

---

## 3. Aim & UX Polish

### 3.1 Aim Integration with New Rope
After the rope rewrite:

- Verify that:
  - The `autoLaunchAngle` (post-release airtime aim) feels consistent around multiple wraps.
  - Mirroring logic on horizontal reversal still holds with the new rope path.

Tuning steps:

- Clamp angles more tightly if necessary when releasing from extreme rope configurations.
- Optionally bias the launch direction slightly away from nearby walls detected by `TerrainCollisionMesh` to reduce “self-bonk” launches.

### 3.2 Visual Feedback
Polish:

- Use thickness in the rope rendering:
  - Increase `lineWidth` slightly and/or add a second darker stroke for a subtle outline.
- Edge debugging (for dev builds):
  - Optional toggle to draw collision mesh edges.
  - Optional toggle to draw inflated edges or rope capsule outlines.

### 3.3 Editor Support
Enhancements:

- Show collision mesh overlay in editor (debug-only):

  - Call a new `Renderer.renderCollisionMesh(level.collisionMesh, camera)` when a checkbox is enabled.

- Material visualization:

  - Use slightly different tints / patterns for solid vs slippery vs non-attachable to match runtime behavior.

---

## 4. Performance & Stability

- Consider adding:

  - A maximum number of edges tested per rope segment per frame (bail-out with last best path if exceeded).
  - A timeout or early exit in `RopeSolver.solvePath` beyond the `maxIterations` if no further progress is made.

- Profile:

  - Long levels with many edges.
  - Stress cases with rapid wrapping/unwrapping and fast movement.

---

## 5. End-of-Phase Checklist

- [ ] Mesh inflation or rope capsule checks are implemented and verified to reduce snagging.
- [ ] Edge materials are consistently used for both rope and bowl collisions.
- [ ] Swing / rope constants are tuned to feel responsive but stable with the new solver.
- [ ] Aim behaviors (manual + auto) continue to work intuitively in complex wrap scenarios.
- [ ] Editor can visualize collision mesh and materials for easier level authoring.
- [ ] The game remains performant on target devices with the new mesh and rope logic active.