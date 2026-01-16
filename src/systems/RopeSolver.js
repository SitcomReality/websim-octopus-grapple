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
    let currentTarget = baseAnchor;

    for (let iter = 0; iter < maxIterations; iter++) {
      // Always cast from the bowl toward the current target
      const hit = collisionMesh.intersectSegment(start, currentTarget);
      if (!hit || !hit.hit || !hit.point) {
        // Path is clear between start and current target
        break;
      }

      // Record pivot in order from bowl outward
      pivots.push({ x: hit.point.x, y: hit.point.y });

      // Next iteration, clip toward the newly found pivot to find earlier occluders
      currentTarget = hit.point;
    }

    return pivots;
  }
}