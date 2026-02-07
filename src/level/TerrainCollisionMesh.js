import { TerrainEdge } from './TerrainEdge.js';
import { Vector2D } from '../utils/Vector2D.js';
import { TERRAIN_TYPES, COLLISION } from '../utils/constants.js';

const SPATIAL_GRID_SIZE = 200;

export class TerrainCollisionMesh {
  constructor(edges = []) {
    this.edges = edges;
    this.spatialGrid = new Map();
    this.buildSpatialIndex();
  }

  buildSpatialIndex() {
    this.spatialGrid.clear();
    for (const edge of this.edges) {
      const minX = Math.floor(Math.min(edge.p1.x, edge.p2.x) / SPATIAL_GRID_SIZE);
      const maxX = Math.floor(Math.max(edge.p1.x, edge.p2.x) / SPATIAL_GRID_SIZE);
      const minY = Math.floor(Math.min(edge.p1.y, edge.p2.y) / SPATIAL_GRID_SIZE);
      const maxY = Math.floor(Math.max(edge.p1.y, edge.p2.y) / SPATIAL_GRID_SIZE);

      for (let x = minX; x <= maxX; x++) {
        for (let y = minY; y <= maxY; y++) {
          const key = (x << 16) | (y & 0xFFFF); // Simple integer hash key for coordinates
          if (!this.spatialGrid.has(key)) {
            this.spatialGrid.set(key, []);
          }
          this.spatialGrid.get(key).push(edge);
        }
      }
    }
  }

  static getMaterialForType(type) {
    switch (type) {
      case TERRAIN_TYPES.SOLID: return 'solid';
      case TERRAIN_TYPES.SLIPPERY: return 'slippery';
      case TERRAIN_TYPES.NON_ATTACHABLE: return 'non_attachable';
      default: return 'solid';
    }
  }

  /**
   * Optimized edge generation from Grid using a neighbor-check approach.
   */
  static fromTerrain(terrain, inflateRadius = COLLISION.INFLATION_RADIUS) {
    const edges = [];
    const neighbors = [
      { x: 0, y: -1, vertIndex: 0 }, // top
      { x: 1, y: 0, vertIndex: 1 },  // right
      { x: 0, y: 1, vertIndex: 2 },  // bottom
      { x: -1, y: 0, vertIndex: 3 }  // left
    ];

    for (let y = 0; y < terrain.rows; y++) {
      for (let x = 0; x < terrain.cols; x++) {
        const cellType = terrain.getCell(x, y);
        if (cellType === TERRAIN_TYPES.AIR) continue;

        const quad = terrain.getCellQuad(x, y);
        if (!quad) continue;

        const material = TerrainCollisionMesh.getMaterialForType(cellType);

        for (const nb of neighbors) {
          const nx = x + nb.x;
          const ny = y + nb.y;

          if (terrain.getCell(nx, ny) !== TERRAIN_TYPES.AIR) continue;

          // Determine edge vertices based on side
          const vIdx = nb.vertIndex;
          const p1 = quad[vIdx];
          const p2 = quad[(vIdx + 1) % 4];

          const dir = p2.subtract(p1);
          if (dir.magnitude() === 0) continue;

          let normal = new Vector2D(-dir.y, dir.x).normalize();
          
          // Verify normal points to air
          const mid = p1.add(p2).multiply(0.5);
          const checkDist = 2;
          const testPos = mid.add(normal.multiply(checkDist));
          
          if (terrain.getCellAtPosition(testPos.x, testPos.y) !== TERRAIN_TYPES.AIR) {
             normal = normal.multiply(-1);
          }

          // Inflate edge
          const offset = normal.multiply(inflateRadius);
          edges.push(new TerrainEdge(
            p1.add(offset), 
            p2.add(offset), 
            normal, 
            material
          ));
        }
      }
    }
    return new TerrainCollisionMesh(edges);
  }

  static fromSDF(sdf, inflateRadius = COLLISION.INFLATION_RADIUS) {
    const edges = [];
    const res = sdf.resolution;

    const getVal = (i, j) => sdf.get(i, j);

    for (let j = 0; j < sdf.rows - 1; j++) {
      for (let i = 0; i < sdf.cols - 1; i++) {
        const v0 = getVal(i, j) <= 0 ? 1 : 0;
        const v1 = getVal(i + 1, j) <= 0 ? 1 : 0;
        const v2 = getVal(i + 1, j + 1) <= 0 ? 1 : 0;
        const v3 = getVal(i, j + 1) <= 0 ? 1 : 0;

        const mask = v0 | (v1 << 1) | (v2 << 2) | (v3 << 3);
        if (mask === 0 || mask === 15) continue;

        const p0 = new Vector2D(i * res + res * 0.5, j * res);
        const p1 = new Vector2D((i + 1) * res, j * res + res * 0.5);
        const p2 = new Vector2D(i * res + res * 0.5, (j + 1) * res);
        const p3 = new Vector2D(i * res, j * res + res * 0.5);

        const material = TerrainCollisionMesh.getMaterialForType(sdf.getMaterial(i, j));

        const addEdge = (a, b) => {
          const mid = a.add(b).multiply(0.5);
          const normal = sdf.getNormal(mid.x, mid.y).multiply(-1);
          const offset = normal.multiply(inflateRadius);
          edges.push(new TerrainEdge(a.add(offset), b.add(offset), normal, material));
        };

        switch (mask) {
          case 1: case 14: addEdge(p3, p0); break;
          case 2: case 13: addEdge(p0, p1); break;
          case 3: case 12: addEdge(p3, p1); break;
          case 4: case 11: addEdge(p1, p2); break;
          case 5: addEdge(p3, p0); addEdge(p1, p2); break;
          case 6: case 9:  addEdge(p0, p2); break;
          case 7: case 8:  addEdge(p3, p2); break;
          case 10: addEdge(p0, p1); addEdge(p2, p3); break;
        }
      }
    }
    return new TerrainCollisionMesh(edges);
  }

  getEdgesInAABB(minX, minY, maxX, maxY) {
    const startX = Math.floor(minX / SPATIAL_GRID_SIZE);
    const endX = Math.floor(maxX / SPATIAL_GRID_SIZE);
    const startY = Math.floor(minY / SPATIAL_GRID_SIZE);
    const endY = Math.floor(maxY / SPATIAL_GRID_SIZE);

    const candidates = new Set();

    for (let x = startX; x <= endX; x++) {
      for (let y = startY; y <= endY; y++) {
        const key = (x << 16) | (y & 0xFFFF);
        const bucket = this.spatialGrid.get(key);
        if (bucket) {
          for (const edge of bucket) {
            candidates.add(edge);
          }
        }
      }
    }

    // Precise AABB check on candidates to handle edges crossing multiple buckets correctly
    const result = [];
    for (const edge of candidates) {
      const exMinX = Math.min(edge.p1.x, edge.p2.x);
      const exMaxX = Math.max(edge.p1.x, edge.p2.x);
      const exMinY = Math.min(edge.p1.y, edge.p2.y);
      const exMaxY = Math.max(edge.p1.y, edge.p2.y);
      
      if (exMaxX >= minX && exMinX <= maxX && exMaxY >= minY && exMinY <= maxY) {
        result.push(edge);
      }
    }
    
    return result;
  }

  // ... rest of intersection methods (getClosestEdge, intersectSegment, etc.) 
  // can remain as is, they will benefit from the optimized getEdgesInAABB call.

  getClosestEdge(point, searchRadius = 80) {
    const { x, y } = point;
    const minX = x - searchRadius, maxX = x + searchRadius;
    const minY = y - searchRadius, maxY = y + searchRadius;

    const candidateEdges = this.getEdgesInAABB(minX, minY, maxX, maxY);
    let best = null;
    let bestDistSq = Infinity;

    for (const edge of candidateEdges) {
      const p1 = edge.p1;
      const p2 = edge.p2;
      const vx = p2.x - p1.x;
      const vy = p2.y - p1.y;
      const lenSq = vx * vx + vy * vy;
      
      let t = 0;
      if (lenSq > 0) {
        t = ((x - p1.x) * vx + (y - p1.y) * vy) / lenSq;
        t = Math.max(0, Math.min(1, t));
      }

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

  intersectSegment(start, end, ignoreNonAttachable = true) {
    const sx = start.x, sy = start.y;
    const ex = end.x, ey = end.y;

    const padding = 1.0;
    const minX = Math.min(sx, ex) - padding;
    const maxX = Math.max(sx, ex) + padding;
    const minY = Math.min(sy, ey) - padding;
    const maxY = Math.max(sy, ey) + padding;

    const candidateEdges = this.getEdgesInAABB(minX, minY, maxX, maxY);

    let closestT = Infinity;
    let hitPoint = null;
    let hitEdge = null;

    for (const edge of candidateEdges) {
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
    return { hit: true, point: hitPoint, edge: hitEdge, t: closestT };
  }

  intersectCapsule(start, end, radius, ignoreNonAttachable = true) {
    const sx = start.x, sy = start.y;
    const ex = end.x, ey = end.y;

    const padding = 1.0;
    const minX = Math.min(sx, ex) - radius - padding;
    const maxX = Math.max(sx, ex) + radius + padding;
    const minY = Math.min(sy, ey) - radius - padding;
    const maxY = Math.max(sy, ey) + radius + padding;

    const candidateEdges = this.getEdgesInAABB(minX, minY, maxX, maxY);

    let closestT = Infinity;
    let hitPoint = null;
    let hitEdge = null;
    const radiusSq = radius * radius;

    for (const edge of candidateEdges) {
      if (ignoreNonAttachable && edge.material === 'non_attachable') continue;

      const cp = TerrainCollisionMesh._segmentSegmentClosestPoints(
        sx, sy, ex, ey,
        edge.p1.x, edge.p1.y, edge.p2.x, edge.p2.y
      );
      if (!cp) continue;

      const distSq = (cp.r1x - cp.r2x) * (cp.r1x - cp.r2x) +
                     (cp.r1y - cp.r2y) * (cp.r1y - cp.r2y);
      if (distSq > radiusSq) continue;

      const t = cp.s;
      if (t > 0.0001 && t < closestT && t <= 1.0) {
        closestT = t;
        hitPoint = new Vector2D(cp.r1x, cp.r1y);
        hitEdge = edge;
      }
    }

    if (!hitEdge) return { hit: false };
    return { hit: true, point: hitPoint, edge: hitEdge, t: closestT };
  }

  static _segmentSegmentClosestPoints(x1, y1, x2, y2, x3, y3, x4, y4) {
    const ux = x2 - x1, uy = y2 - y1;
    const vx = x4 - x3, vy = y4 - y3;
    const wx = x1 - x3, wy = y1 - y3;
    const a = ux * ux + uy * uy;
    const b = ux * vx + uy * vy;
    const c = vx * vx + vy * vy;
    const d = ux * wx + uy * wy;
    const e = vx * wx + vy * wy;
    const D = a * c - b * b;

    let sN, sD = D, tN, tD = D;

    if (D < 1e-6) { sN = 0.0; sD = 1.0; tN = e; tD = c; }
    else {
      sN = (b * e - c * d);
      tN = (a * e - b * d);
      if (sN < 0) { sN = 0; tN = e; tD = c; }
      else if (sN > sD) { sN = sD; tN = e + b; tD = c; }
    }

    if (tN < 0) {
      tN = 0;
      if (-d < 0) sN = 0;
      else if (-d > a) sN = sD;
      else { sN = -d; sD = a; }
    } else if (tN > tD) {
      tN = tD;
      if (-d + b < 0) sN = 0;
      else if (-d + b > a) sN = sD;
      else { sN = -d + b; sD = a; }
    }

    const sc = Math.abs(sN) < 1e-6 ? 0.0 : sN / sD;
    const tc = Math.abs(tN) < 1e-6 ? 0.0 : tN / tD;

    return { 
      s: sc, t: tc, 
      r1x: x1 + sc * ux, r1y: y1 + sc * uy, 
      r2x: x3 + tc * vx, r2y: y3 + tc * vy 
    };
  }

  static _segmentIntersection(x1, y1, x2, y2, x3, y3, x4, y4) {
    const dx1 = x2 - x1, dy1 = y2 - y1;
    const dx2 = x4 - x3, dy2 = y4 - y3;
    const denom = dx1 * dy2 - dy1 * dx2;
    if (Math.abs(denom) < 1e-6) return null;

    const dx3 = x3 - x1, dy3 = y3 - y1;
    const t = (dx3 * dy2 - dy3 * dx2) / denom;
    const u = (dx3 * dy1 - dy3 * dx1) / denom;

    if (t < 0 || t > 1 || u < 0 || u > 1) return null;
    return { t, u, x: x1 + t * dx1, y: y1 + t * dy1 };
  }
}