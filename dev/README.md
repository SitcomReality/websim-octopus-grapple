# Terrain & Rope Overhaul – Dev Notes

This folder documents a multi-phase refactor to move from the current grid-centric terrain and ad-hoc wrapping to a surface-centric collision mesh and deterministic rope system.

Nothing in the runtime is considered stable yet – these docs prioritize a clean end-state and direct mapping to the current codebase over backwards compatibility.

## Phases

- [`phase1-collision-mesh.md`](./phase1-collision-mesh.md)  
  Replace grid-based collision usage with an explicit `TerrainCollisionMesh` built from `Terrain` using a marching-squares-style extraction step.

- [`phase2-sdf-visuals.md`](./phase2-sdf-visuals.md)  
  Introduce an SDF-based authoring path (optional at first) and wire it into marching squares + rendering.

- [`phase3-rope-rewrite.md`](./phase3-rope-rewrite.md)  
  Replace the existing wrap-point state machine with stateless iterative line clipping over the collision mesh.

- [`phase4-tuning-polish.md`](./phase4-tuning-polish.md)  
  Add mesh inflation, rope “thickness”, friction/slide tuning, and additional UX polish.

Each phase document:

- Identifies **existing files** to modify or delete.
- Specifies **new files / classes** to add.
- Defines **end-of-phase invariants** so we know when a phase is “done enough” to move on.