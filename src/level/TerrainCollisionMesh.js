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
   * Find the closest edge to a point within a search radius.
   * Returns: { edge, closestPoint, distance } or null.
   */
  getClosestEdge(point, searchRadius = 80) {
    const { x, y } = point;
    const minX = x - searchRadius;
    const maxX = x + searchRadius;
    const minY = y - searchRadius;
    const maxY = y + searchRadius;

    const candidateEdges = this.getEdgesInAABB(minX, minY, maxX, maxY);
    let best = null;
    let bestDistSq = Infinity;

    for (let i = 0; i < candidateEdges.length; i++) {
      const edge = candidateEdges[i];
      const p1 = edge.p1;
      const p2 = edge.p2;
      const vx = p2.x - p1.x;
      const vy = p2.y - p1.y;
      const lenSq = vx * vx + vy * vy;
      if (lenSq === 0) continue;

      let t =
        ((x - p1.x) * vx + (y - p1.y) * vy) /
        lenSq;
      t = Math.max(0, Math.min(1, t));

      const cx = p1.x + t * vx;
      const cy = p1.y + t * vy;
      const dx = x - cx;
      const dy = y - cy;
      const distSq = dx * dx + dy * dy;

      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        best = {
          edge,
          closestPoint: { x: cx, y: cy },
          distance: Math.sqrt(distSq)
        };
      }
    }

    return best;
  }

  /**
   * Intersect a segment with all edges and return closest hit from start.
   * Returns: { hit, point?, edge?, t? }
   */
  intersectSegment(start, end, ignoreNonAttachable = true) {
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

    // Simple AABB prefilter with small padding to catch grazing/adjacent edges
    const padding = 1.0;
    const minX = Math.min(sx, ex) - padding;
    const maxX = Math.max(sx, ex) + padding;
    const minY = Math.min(sy, ey) - padding;
    const maxY = Math.max(sy, ey) + padding;

    const candidateEdges = this.getEdgesInAABB(minX, minY, maxX, maxY);

    for (let i = 0; i < candidateEdges.length; i++) {
      const edge = candidateEdges[i];

      if (ignoreNonAttachable && edge.material === 'non_attachable') continue;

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
   * Capsule-style intersection between a rope segment and terrain edges.
   * Treats the rope as a segment with radius and finds the closest edge
   * whose distance to the rope is < radius. Returns the closest hit along
   * the rope centerline:
   *   { hit, point, edge, t }
   * Where `point` lies on the rope segment and `t` is the param in [0,1].
   *
   * Capsule-style intersection between a rope segment and terrain edges.
   */
  intersectCapsule(start, end, radius, ignoreNonAttachable = true) {
    const sx = start.x;
    const sy = start.y;
    const ex = end.x;
    const ey = end.y;

    // AABB prefilter with radius + small padding
    const padding = 1.0;
    const minX = Math.min(sx, ex) - radius - padding;
    const maxX = Math.max(sx, ex) + radius + padding;
    const minY = Math.min(sy, ey) - radius - padding;
    const maxY = Math.max(sy, ey) + radius + padding;

    const candidateEdges = this.getEdgesInAABB(minX, minY, maxX, maxY);

    let closestT = Infinity;
    let hitPoint = null;
    let hitEdge = null;

    for (let i = 0; i < candidateEdges.length; i++) {
      const edge = candidateEdges[i];

      if (ignoreNonAttachable && edge.material === 'non_attachable') continue;

      const cp = TerrainCollisionMesh._segmentSegmentClosestPoints(
        sx, sy, ex, ey,
        edge.p1.x, edge.p1.y, edge.p2.x, edge.p2.y
      );
      if (!cp) continue;

      const distSq = (cp.r1x - cp.r2x) * (cp.r1x - cp.r2x) +
                     (cp.r1y - cp.r2y) * (cp.r1y - cp.r2y);
      if (distSq > radius * radius) continue;

      // We only care about hits along the rope segment (s in [0,1])
      const t = cp.s;
      if (t > 0.0001 && t < closestT && t <= 1.0) {
        closestT = t;
        hitPoint = new Vector2D(cp.r1x, cp.r1y);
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
   * Compute closest points between two segments:
   *   R1(s) = P1 + s*(P2-P1), s in [0,1]
   *   R2(t) = P3 + t*(P4-P3), t in [0,1]
   * Returns { s, t, r1x, r1y, r2x, r2y } or null if degenerate.
   */
  static _segmentSegmentClosestPoints(x1, y1, x2, y2, x3, y3, x4, y4) {
    const ux = x2 - x1;
    const uy = y2 - y1;
    const vx = x4 - x3;
    const vy = y4 - y3;
    const wx = x1 - x3;
    const wy = y1 - y3;

    const a = ux * ux + uy * uy; // |u|^2
    const b = ux * vx + uy * vy; // u·v
    const c = vx * vx + vy * vy; // |v|^2
    const d = ux * wx + uy * wy; // u·w
    const e = vx * wx + vy * wy; // v·w
    const D = a * c - b * b;     // Always >= 0

    const SMALL_NUM = 1e-6;
    let sc, sN, sD = D;
    let tc, tN, tD = D;

    // Compute the line parameters of the two closest points
    if (D < SMALL_NUM) {
      // The lines are almost parallel
      sN = 0.0;
      sD = 1.0;
      tN = e;
      tD = c;
    } else {
      sN = (b * e - c * d);
      tN = (a * e - b * d);
      if (sN < 0) {
        sN = 0;
        tN = e;
        tD = c;
      } else if (sN > sD) {
        sN = sD;
        tN = e + b;
        tD = c;
      }
    }

    if (tN < 0) {
      tN = 0;
      if (-d < 0) {
        sN = 0;
      } else if (-d > a) {
        sN = sD;
      } else {
        sN = -d;
        sD = a;
      }
    } else if (tN > tD) {
      tN = tD;
      if (-d + b < 0) {
        sN = 0;
      } else if (-d + b > a) {
        sN = sD;
      } else {
        sN = -d + b;
        sD = a;
      }
    }

    sc = Math.abs(sN) < SMALL_NUM ? 0.0 : sN / sD;
    tc = Math.abs(tN) < SMALL_NUM ? 0.0 : tN / tD;

    const r1x = x1 + sc * ux;
    const r1y = y1 + sc * uy;
    const r2x = x3 + tc * vx;
    const r2y = y3 + tc * vy;

    return { s: sc, t: tc, r1x, r1y, r2x, r2y };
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