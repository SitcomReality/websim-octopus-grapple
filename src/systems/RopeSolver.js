export class RopeSolver {
  /**
   * Solve rope path Fishbowl -> pivots[] -> baseAnchor using iterative line clipping.
   *
   * @param {Vector2D} start - fishbowl position
   * @param {Vector2D} baseAnchor - raw attach point on terrain
   * @param {TerrainCollisionMesh} collisionMesh
   * @param {number} maxIterations
   * @returns {Vector2D[]} pivots from near-bowl to near-anchor
   */
  static solvePath(start, baseAnchor, collisionMesh, maxIterations = 5) {
    if (!collisionMesh || !collisionMesh.edges || collisionMesh.edges.length === 0) {
      return [];
    }

    const pivots = [];
    let currentStart = start;
    let currentTarget = baseAnchor;

    const EPSILON = 1e-4;

    for (let iter = 0; iter < maxIterations; iter++) {
      let bestT = Infinity;
      let bestPoint = null;
      let bestEdge = null;

      const sx = currentStart.x;
      const sy = currentStart.y;
      const ex = currentTarget.x;
      const ey = currentTarget.y;

      for (let i = 0; i < collisionMesh.edges.length; i++) {
        const edge = collisionMesh.edges[i];

        // Ignore non-attachable edges for rope pathfinding
        if (edge.material === 'non_attachable') continue;

        const res = collisionMesh.constructor._segmentIntersection(
          sx,
          sy,
          ex,
          ey,
          edge.p1.x,
          edge.p1.y,
          edge.p2.x,
          edge.p2.y
        );
        if (!res) continue;

        const t = res.t;
        if (t > EPSILON && t < bestT && t <= 1.0) {
          bestT = t;
          bestPoint = { x: res.x, y: res.y };
          bestEdge = edge;
        }
      }

      if (!bestEdge || !bestPoint) {
        // Path is clear
        break;
      }

      pivots.push(bestPoint);
      // New target is the newly found pivot; we now look for earlier occluders
      currentTarget = { x: bestPoint.x, y: bestPoint.y };
    }

    return pivots;
  }
}