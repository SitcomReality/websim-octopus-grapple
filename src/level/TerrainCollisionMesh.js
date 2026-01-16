import { TerrainEdge } from './TerrainEdge.js';
import { Vector2D } from '../utils/Vector2D.js';
import { TERRAIN_TYPES, COLLISION } from '../utils/constants.js';

export class TerrainCollisionMesh {
  constructor(edges = []) {
    this.edges = edges;
  }

  /**
   * Optimized edge generation from Grid using a neighbor-check approach.
   * This is the Phase 1 path.
   * Edges are optionally inflated along their normal by a small radius so both
   * rope and bowl effectively have thickness.
   */
  static fromTerrain(terrain, inflateRadius = COLLISION.INFLATION_RADIUS) {
    const edges = [];
    const neighbors = [
      { x: 0, y: -1, vertIndex: 0 }, // top: between v0 and v1
      { x: 1, y: 0, vertIndex: 1 },  // right: between v1 and v2
      { x: 0, y: 1, vertIndex: 2 },  // bottom: between v2 and v3
      { x: -1, y: 0, vertIndex: 3 }  // left: between v3 and v0
    ];

    const materialForType = (type) => {
      switch (type) {
        case TERRAIN_TYPES.SOLID: return 'solid';
        case TERRAIN_TYPES.SLIPPERY: return 'slippery';
        case TERRAIN_TYPES.NON_ATTACHABLE: return 'non_attachable';
        default: return 'solid';
      }
    };

    for (let y = 0; y < terrain.rows; y++) {
      for (let x = 0; x < terrain.cols; x++) {
        const cellType = terrain.getCell(x, y);
        if (cellType === TERRAIN_TYPES.AIR) continue;

        const quad = terrain.getCellQuad(x, y);
        if (!quad) continue;

        const material = materialForType(cellType);

        for (let n = 0; n < neighbors.length; n++) {
          const nb = neighbors[n];
          const nx = x + nb.x;
          const ny = y + nb.y;

          if (terrain.getCell(nx, ny) !== TERRAIN_TYPES.AIR) continue;

          let p1, p2;
          if (nb.vertIndex === 0) {
            p1 = quad[0]; p2 = quad[1];
          } else if (nb.vertIndex === 1) {
            p1 = quad[1]; p2 = quad[2];
          } else if (nb.vertIndex === 2) {
            p1 = quad[2]; p2 = quad[3];
          } else {
            p1 = quad[3]; p2 = quad[0];
          }

          const dir = p2.subtract(p1);
          if (dir.magnitude() === 0) continue;

          let normal = new Vector2D(-dir.y, dir.x).normalize();
          const mid = new Vector2D((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5);
          const sampleDist = 2;
          const airSample = mid.add(normal.multiply(sampleDist));
          const solidSample = mid.add(normal.multiply(-sampleDist));

          if (terrain.getCellAtPosition(airSample.x, airSample.y) !== TERRAIN_TYPES.AIR && 
              terrain.getCellAtPosition(solidSample.x, solidSample.y) === TERRAIN_TYPES.AIR) {
            normal = normal.multiply(-1);
          }

          // Inflate edge outward along its normal to approximate a shared collision radius
          const offset = normal.multiply(inflateRadius);
          const ip1 = p1.add(offset);
          const ip2 = p2.add(offset);

          edges.push(new TerrainEdge(ip1.clone(), ip2.clone(), normal, material));
        }
      }
    }
    return new TerrainCollisionMesh(edges);
  }

  /**
   * Alternative: Build collision mesh from an SDFField using Marching Squares.
   * This is the Phase 2 path.
   * Edges are also inflated along their normal for thickness.
   */
  static fromSDF(sdf, inflateRadius = COLLISION.INFLATION_RADIUS) {
    const edges = [];
    const res = sdf.resolution;

    const getVal = (i, j) => sdf.get(i, j);
    const getMaterial = (i, j) => {
      const type = sdf.getMaterial(i, j);
      switch(type) {
        case TERRAIN_TYPES.SLIPPERY: return 'slippery';
        case TERRAIN_TYPES.NON_ATTACHABLE: return 'non_attachable';
        default: return 'solid';
      }
    };

    for (let j = 0; j < sdf.rows - 1; j++) {
      for (let i = 0; i < sdf.cols - 1; i++) {
        // Sample 4 corners (0: air, negative: solid)
        // We invert for marching squares: > 0 means solid
        const v0 = getVal(i, j) <= 0 ? 1 : 0;
        const v1 = getVal(i + 1, j) <= 0 ? 1 : 0;
        const v2 = getVal(i + 1, j + 1) <= 0 ? 1 : 0;
        const v3 = getVal(i, j + 1) <= 0 ? 1 : 0;

        const mask = v0 | (v1 << 1) | (v2 << 2) | (v3 << 3);
        if (mask === 0 || mask === 15) continue;

        // Simplified Marching Squares: midpoints of edges
        const p0 = new Vector2D(i * res + res * 0.5, j * res);
        const p1 = new Vector2D((i + 1) * res, j * res + res * 0.5);
        const p2 = new Vector2D(i * res + res * 0.5, (j + 1) * res);
        const p3 = new Vector2D(i * res, j * res + res * 0.5);

        const material = getMaterial(i, j);

        // Map cases to edge segments
        const addEdge = (a, b) => {
          const normal = sdf.getNormal((a.x + b.x) * 0.5, (a.y + b.y) * 0.5).multiply(-1);
          const offset = normal.multiply(inflateRadius);
          const ip1 = a.add(offset);
          const ip2 = b.add(offset);
          edges.push(new TerrainEdge(ip1, ip2, normal, material));
        };

        switch (mask) {
          case 1: case 14: addEdge(p3, p0); break;
          case 2: case 13: addEdge(p0, p1); break;
          case 3: case 12: addEdge(p3, p1); break;
          case 4: case 11: addEdge(p1, p2); break;
          case 5: addEdge(p3, p0); addEdge(p1, p2); break; // saddle
          case 6: case 9:  addEdge(p0, p2); break;
          case 7: case 8:  addEdge(p3, p2); break;
          case 10: addEdge(p0, p1); addEdge(p2, p3); break; // saddle
        }
      }
    }
    return new TerrainCollisionMesh(edges);
  }

  /**
   * Naive AABB filter for edges overlapping a bounding box.
   */
  getEdgesInAABB(minX, minY, maxX, maxY) {
    return this.edges.filter((e) => {
      const exMinX = Math.min(e.p1.x, e.p2.x);
      const exMaxX = Math.max(e.p1.x, e.p2.x);
      const exMinY = Math.min(e.p1.y, e.p2.y);
      const exMaxY = Math.max(e.p1.y, e.p2.y);
      return exMaxX >= minX && exMinX <= maxX && exMaxY >= minY && exMinY <= maxY;
    });
  }

  /**
   * Intersect a segment with all edges and return closest hit from start.
   * For rope/attach logic, NON_ATTACHABLE edges are ignored here.
   * Returns: { hit, point?, edge?, t? }
   */
  intersectSegment(start, end) {
    const dir = end.subtract(start);
    const segLen = dir.magnitude();
    if (segLen === 0) return { hit: false };

    let closestT = Infinity;
    let hitPoint = null;
    let hitEdge = null;

    const sx = start.x;
    const sy = start.y;
    const ex = end.x;
    const ey = end.y;

    // Simple AABB prefilter to avoid testing every edge in the mesh
    const minX = Math.min(sx, ex);
    const maxX = Math.max(sx, ex);
    const minY = Math.min(sy, ey);
    const maxY = Math.max(sy, ey);

    const candidateEdges = this.getEdgesInAABB(minX, minY, maxX, maxY);

    for (let i = 0; i < candidateEdges.length; i++) {
      const edge = candidateEdges[i];

      // Rope attach / pathfinding ignores non-attachable edges
      if (edge.material === 'non_attachable') continue;

      const result = TerrainCollisionMesh._segmentIntersection(
        sx, sy, ex, ey,
        edge.p1.x, edge.p1.y, edge.p2.x, edge.p2.y
      );
      if (!result) continue;

      const t = result.t;
      if (t > 0.0001 && t < closestT && t <= 1.0) {
        closestT = t;
        hitPoint = new Vector2D(result.x, result.y);
        hitEdge = edge;
      }
    }

    if (!hitEdge) return { hit: false };

    return {
      hit: true,
      point: hitPoint,
      edge: hitEdge,
      t: closestT
    };
  }

  /**
   * Segment/segment intersection; returns { t, u, x, y } or null.
   * (start1 + t*(end1-start1)) = (start2 + u*(end2-start2))
   */
  static _segmentIntersection(x1, y1, x2, y2, x3, y3, x4, y4) {
    const dx1 = x2 - x1;
    const dy1 = y2 - y1;
    const dx2 = x4 - x3;
    const dy2 = y4 - y3;

    const denom = dx1 * dy2 - dy1 * dx2;
    if (Math.abs(denom) < 1e-6) return null; // Parallel or degenerate

    const dx3 = x3 - x1;
    const dy3 = y3 - y1;

    const t = (dx3 * dy2 - dy3 * dx2) / denom;
    const u = (dx3 * dy1 - dy3 * dx1) / denom;

    if (t < 0 || t > 1 || u < 0 || u > 1) return null;

    return {
      t,
      u,
      x: x1 + t * dx1,
      y: y1 + t * dy1
    };
  }
}