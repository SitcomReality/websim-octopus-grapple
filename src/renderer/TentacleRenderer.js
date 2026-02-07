import { RENDERING } from '../utils/constants.js';
import { RenderUtils } from './RenderUtils.js';

export class TentacleRenderer {
  constructor(ctx) {
    this.ctx = ctx;
  }

  render(tentacle, fishbowl, camera) {
    if (!tentacle.isActive) return;

    RenderUtils.withCamera(this.ctx, camera, () => {
      const points = this._getPoints(tentacle, fishbowl);
      if (points.length < 2) return;

      // Draw Outline
      this._drawPath(points, RENDERING.TENTACLE_OUTLINE_COLOR, RENDERING.TENTACLE_WIDTH + 2);
      // Draw Core
      this._drawPath(points, RENDERING.TENTACLE_COLOR, RENDERING.TENTACLE_WIDTH);

      // Draw Anchor/Pivots
      if (tentacle.isAttached && tentacle.anchorPoint) {
        this._drawAnchor(tentacle);
      }
    });
  }

  _getPoints(tentacle, fishbowl) {
    if (tentacle.isAttached && tentacle.points && tentacle.points.length >= 2) {
      return tentacle.points;
    }
    return [fishbowl.position, tentacle.position];
  }

  _drawPath(points, color, width) {
    this.ctx.beginPath();
    this.ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      this.ctx.lineTo(points[i].x, points[i].y);
    }
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = width;
    this.ctx.lineJoin = 'round';
    this.ctx.lineCap = 'round';
    this.ctx.stroke();
  }

  _drawAnchor(tentacle) {
    this.ctx.fillStyle = RENDERING.TENTACLE_COLOR;
    
    // Main Anchor
    this.ctx.beginPath();
    this.ctx.arc(tentacle.anchorPoint.x, tentacle.anchorPoint.y, 5, 0, Math.PI * 2);
    this.ctx.fill();

    // Pivot points
    if (tentacle.wrapPoints?.length > 0) {
      this.ctx.globalAlpha = 0.8;
      for (const wp of tentacle.wrapPoints) {
        this.ctx.beginPath();
        this.ctx.arc(wp.x, wp.y, 3, 0, Math.PI * 2);
        this.ctx.fill();
      }
      this.ctx.globalAlpha = 1.0;
    }
  }

  renderRopeDebug(collisionMesh, debugState, camera) {
    if (!collisionMesh || !debugState || !debugState.bowlPos) return;

    RenderUtils.withCamera(this.ctx, camera, () => {
      const { bowlPos, anchor, pivots } = debugState;
      
      const allPoints = [bowlPos, ...pivots, anchor];
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      
      allPoints.forEach(p => {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      });

      const padding = 10;
      // Optimization: use spatial hash
      const edges = collisionMesh.getEdgesInAABB(minX - padding, minY - padding, maxX + padding, maxY + padding);

      this.ctx.lineWidth = 1;
      this.ctx.strokeStyle = 'rgba(120, 120, 255, 0.2)';
      edges.forEach(edge => {
        this.ctx.beginPath();
        this.ctx.moveTo(edge.p1.x, edge.p1.y);
        this.ctx.lineTo(edge.p2.x, edge.p2.y);
        this.ctx.stroke();
      });

      this.ctx.strokeStyle = 'rgba(255, 255, 0, 0.8)';
      this.ctx.lineWidth = 1.5;
      this.ctx.setLineDash([4, 4]);
      this.ctx.beginPath();
      this.ctx.moveTo(bowlPos.x, bowlPos.y);
      this.ctx.lineTo(anchor.x, anchor.y);
      this.ctx.stroke();
      this.ctx.setLineDash([]);
    });
  }
}