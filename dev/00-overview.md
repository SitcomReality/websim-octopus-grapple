# Terrain & Rope Overhaul – Overview

This folder breaks the terrain + wrapping refactor into implementable phases, wired to the current codebase.

We are moving from:
- **Grid-centric collision & wrapping** (`Terrain`, `CollisionDetector`, tentacle wrapPoints)
to:
- **Surface-centric collision & wrapping** (edge mesh + iterative rope clipping).

## Phases

1. **Phase 1 – Collision Mesh (Geometry)**  
   - Introduce `TerrainEdge` + `TerrainCollisionMesh`.  
   - Adapt existing `Terrain` grid to produce an edge list.  
   - Keep old collision working while we integrate.

2. **Phase 2 – SDF-Based Terrain & Marching Squares (Optional, but recommended)**  
   - Add an SDF pipeline and marching-squares generation.  
   - Optionally decouple visuals from physics resolution.

3. **Phase 3 – Rope Rewrite (Iterative Line Clipping)**  
   - Replace `Tentacle.updateWrapping` with stateless, per-frame clipping against the new edge mesh.  
   - Make rope physics depend on computed pivots instead of persistent wrapPoints.

4. **Phase 4 – Tuning, Friction, and Mesh Expansion**  
   - Expand terrain by rope radius for capsule-like collision.  
   - Add “sliding” pivots, tuning, and debugging views.

Each phase doc below lists:
- **Goals**
- **Impacted files**
- **New files / systems**
- **Migration strategy**
- **Test checklist**