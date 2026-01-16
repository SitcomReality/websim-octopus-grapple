# Terrain & Rope Overhaul – Progress Update

### Phase 1: Collision Mesh (Complete)
- **Edge Extraction**: Terrain edges generated from grid using neighbor-checks.
- **Mesh Inflation**: Implemented `COLLISION.INFLATION_RADIUS` (6px) to offset collision edges, providing effective thickness for player and rope.
- **Player Collision**: `CollisionDetector` fully migrated to mesh-based circle-edge resolution.

### Phase 2: SDF Visuals (Complete)
- **SDF Pipeline**: `SDFField` and `SDFGenerator` build signed distance fields from the terrain grid.
- **Visuals**: Optional SDF-based smooth rendering mode added to `Renderer`.
- **Mesh Path**: Alternative `TerrainCollisionMesh.fromSDF` implemented using marching squares.

### Phase 3: Rope Solver (Complete)
- **Iterative Line Clipping**: `RopeSolver` implemented; uses stateless geometric clipping to find rope paths.
- **Wrapping**: `Tentacle` now uses mesh-based pivot points for realistic wrapping around corners.
- **Integration**: Decoupled rope physics and rendering from the underlying grid.

### Phase 4: Tuning & Polish (Ongoing)
- **Completed**: Edge inflation (thickness), SDF-driven visuals, basic material properties.
- **Remaining**: Friction/slide tuning, rope thickness rendering, performance profiling for complex levels.