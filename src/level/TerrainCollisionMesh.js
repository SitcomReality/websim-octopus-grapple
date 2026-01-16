import { TerrainEdge } from './TerrainEdge.js';
import { Vector2D } from '../utils/Vector2D.js';
import { TERRAIN_TYPES } from '../utils/constants.js';

export class TerrainCollisionMesh {
  constructor(edges = []) {
    this.edges = edges;
  }

  static fromTerrain(terrain) {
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

          // Only generate edge where neighbor is air
          if (terrain.getCell(nx, ny) !== TERRAIN_TYPES.AIR) continue;

          let p1, p2;
          if (nb.vertIndex === 0) {
            p1 = quad[0];
            p2 = quad[1];
          } else if (nb.vertIndex === 1) {
            p1 = quad[1];
            p2 = quad[2];
          } else if (nb.vertIndex === 2) {
            p1 = quad[2];
            p2 = quad[3];
          } else {
            p1 = quad[3];
            p2 = quad[0];
          }

          const dir = p2.subtract(p1);
          if (dir.magnitude() === 0) continue;

          // Initial normal from solid to air guess
          let normal = new Vector2D(-dir.y, dir.x).normalize();

          // Ensure normal points toward air by sampling slightly along the normal
          const mid = new Vector2D((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5);
          const sampleDist = 2;
          const airSample = mid.add(normal.multiply(sampleDist));
          const solidSample = mid.add(normal.multiply(-sampleDist));

          const isAirAhead = terrain.getCellAtPosition(airSample.x, airSample.y) === TERRAIN_TYPES.AIR;
          const isAirBehind = terrain.getCellAtPosition(solidSample.x, solidSample.y) === TERRAIN_TYPES.AIR;

          if (!isAirAhead && isAirBehind) {
            normal = normal.multiply(-1);
          }

          edges.push(new TerrainEdge(p1.clone(), p2.clone(), normal, material));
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

    for (let i = 0; i < this.edges.length; i++) {
      const edge = this.edges[i];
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