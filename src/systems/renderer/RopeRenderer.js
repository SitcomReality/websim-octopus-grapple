import { RENDERING, CONTROLS } from '../../utils/constants.js';

export class RopeRenderer {
  constructor(renderer) {
    this.renderer = renderer;
    this.ctx = renderer.ctx;
  }

  renderTentacle(tentacle, fishbowl, camera) {
    if (!tentacle.isActive) return;

    this.ctx.save();
    if (camera) {
      this.ctx.translate(-camera.position.x, -camera.position.y);
    }

    let points = [];
    if (tentacle.isAttached && tentacle.points && tentacle.points.length >= 2) {
      points = tentacle.points.map(p => ({ x: p.x, y: p.y }));
    } else {
      points.push({ x: fishbowl.position.x, y: fishbowl.position.y });
      points.push({ x: tentacle.position.x, y: tentacle.position.y });
    }

    const drawPath = (color, width) => {
      if (points.length < 2) return;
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
    };

    drawPath(RENDERING.TENTACLE_OUTLINE_COLOR, RENDERING.TENTACLE_WIDTH + 2);
    drawPath(RENDERING.TENTACLE_COLOR, RENDERING.TENTACLE_WIDTH);

    if (tentacle.isAttached && tentacle.anchorPoint) {
      this.ctx.fillStyle = RENDERING.TENTACLE_COLOR;
      this.ctx.beginPath();
      this.ctx.arc(tentacle.anchorPoint.x, tentacle.anchorPoint.y, 5, 0, Math.PI * 2);
      this.ctx.fill();

      if (tentacle.wrapPoints && tentacle.wrapPoints.length > 0) {
        this.ctx.globalAlpha = 0.8;
        for (let i = 0; i < tentacle.wrapPoints.length; i++) {
          const wp = tentacle.wrapPoints[i];
          this.ctx.beginPath();
          this.ctx.arc(wp.x, wp.y, 3, 0, Math.PI * 2);
          this.ctx.fill();
        }
        this.ctx.globalAlpha = 1.0;
      }
    }

    this.ctx.restore();
  }

  renderRopeDebug(collisionMesh, debugState, camera) {
    if (!collisionMesh || !debugState) return;
    const { bowlPos, anchor, pivots } = debugState;
    if (!bowlPos || !anchor) return;

    this.ctx.save();
    if (camera) {
      this.ctx.translate(-camera.position.x, -camera.position.y);
    }

    const allPoints = [bowlPos, ...pivots, anchor];

    let minX = allPoints[0].x;
    let maxX = allPoints[0].x;
    let minY = allPoints[0].y;
    let maxY = allPoints[0].y;
    for (let i = 1; i < allPoints.length; i++) {
      const p = allPoints[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    const padding = 10;
    minX -= padding;
    maxX += padding;
    minY -= padding;
    maxY += padding;

    const candidateEdges = collisionMesh.getEdgesInAABB(minX, minY, maxX, maxY);

    this.ctx.lineWidth = 1;
    this.ctx.strokeStyle = 'rgba(120, 120, 255, 0.2)';
    candidateEdges.forEach(edge => {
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

    this.ctx.strokeStyle = 'rgba(0, 255, 255, 0.9)';
    this.ctx.lineWidth = 3;
    this.ctx.beginPath();
    this.ctx.moveTo(bowlPos.x, bowlPos.y);
    for (let i = 0; i < pivots.length; i++) {
      const p = pivots[i];
      this.ctx.lineTo(p.x, p.y);
    }
    this.ctx.lineTo(anchor.x, anchor.y);
    this.ctx.stroke();

    this.ctx.fillStyle = 'rgba(0, 255, 255, 0.8)';
    this.ctx.strokeStyle = '#002020';
    this.ctx.lineWidth = 1;
    this.ctx.font = '10px monospace';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';

    for (let i = 0; i < pivots.length; i++) {
      const p = pivots[i];
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.stroke();
      this.ctx.fillStyle = '#001010';
      this.ctx.fillText(String(i + 1), p.x, p.y);
      this.ctx.fillStyle = 'rgba(0, 255, 255, 0.8)';
    }

    this.ctx.restore();
  }

  renderReticle(fishbowl, localAngle, camera) {
    const distance = CONTROLS.RETICLE_DISTANCE;
    const worldAngle = fishbowl.facingRight ? localAngle : Math.PI - localAngle;
    
    const reticleX = fishbowl.position.x + Math.cos(worldAngle) * distance;
    const reticleY = fishbowl.position.y + Math.sin(worldAngle) * distance;
    
    this.ctx.save();
    if (camera) {
      this.ctx.translate(-camera.position.x, -camera.position.y);
    }

    this.ctx.strokeStyle = RENDERING.RETICLE_COLOR;
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    this.ctx.arc(reticleX, reticleY, 8, 0, Math.PI * 2);
    this.ctx.stroke();
    
    this.ctx.beginPath();
    this.ctx.moveTo(reticleX - 12, reticleY);
    this.ctx.lineTo(reticleX + 12, reticleY);
    this.ctx.moveTo(reticleX, reticleY - 12);
    this.ctx.lineTo(reticleX, reticleY + 12);
    this.ctx.stroke();
    
    this.ctx.restore();
  }
}