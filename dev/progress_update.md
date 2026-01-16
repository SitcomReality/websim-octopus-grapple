# Terrain & Rope Overhaul – Progress Update

### Phase 1: Collision Mesh (Complete)
- Terrain edges generated from the grid via neighbor checks into `TerrainCollisionMesh`.
- Mesh inflation (`COLLISION.INFLATION_RADIUS`) offsets edges to give bowl + rope effective thickness.
- Fishbowl/terrain collision fully migrated to mesh-based circle–edge resolution.

### Phase 2: SDF Visuals (Complete)
- `SDFField` / `SDFGenerator` build signed distance fields from the terrain grid.
- Renderer supports optional SDF-based terrain rendering alongside the original quad path.
- `TerrainCollisionMesh.fromSDF` added as an alternate marching-squares input.

### Phase 3: Rope Solver (Complete)
- `RopeSolver` implements iterative line clipping over `TerrainCollisionMesh`.
- `Tentacle` uses mesh-based pivots (`wrapPoints`) for wrapping; physics reads only the effective attach point.
- Tentacle launch and attach use `collisionMesh.intersectSegment` instead of grid stepping.

### Phase 4: Tuning & Polish (Ongoing)
- Done so far: edge inflation for rope thickness, thicker outlined rope rendering, collision-mesh debug overlay in editor, swing/time-dilation tuning, AABB-prefiltered segment tests for rope intersections, and wall-avoidant auto-launch aim bias on swing release.
- Still to do: finer friction/slide tuning, optional rope capsule checks, aim biasing away from nearby walls, and performance profiling on large/complex levels.