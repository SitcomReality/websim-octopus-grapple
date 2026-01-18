import { RENDERING, CONTROLS } from '../utils/constants.js';

export class EntityRenderer {
  constructor(ctx) {
    this.ctx = ctx;
  }

  renderEntities(level, camera, activeFragments = null) {
    this.ctx.save();
    if (camera) this.ctx.translate(-camera.position.x, -camera.position.y);

    level.keyFragments.forEach((f) => {
      // Only filter fragments when an explicit non-empty activeFragments array is provided.
      if (Array.isArray(activeFragments) && activeFragments.length > 0 && !activeFragments.includes(f)) return;
      this.ctx.fillStyle = RENDERING.KEY_FRAGMENT_COLOR;
      this.ctx.beginPath();
      this.ctx.moveTo(f.x, f.y - 15);
      this.ctx.lineTo(f.x + 15, f.y);
      this.ctx.lineTo(f.x, f.y + 15);
      this.ctx.lineTo(f.x - 15, f.y);
      this.ctx.closePath();
      this.ctx.fill();
      this.ctx.strokeStyle = '#000';
      this.ctx.lineWidth = 2;
      this.ctx.stroke();
    });

    this.ctx.fillStyle = RENDERING.START_COLOR;
    this.ctx.beginPath();
    this.ctx.arc(level.startPosition.x, level.startPosition.y, 15, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.strokeStyle = '#000';
    this.ctx.lineWidth = 2;
    this.ctx.stroke();

    const isFinished = activeFragments.length === 0;
    this.ctx.fillStyle = isFinished ? RENDERING.FINISH_COLOR : RENDERING.FINISH_INACTIVE_COLOR;
    this.ctx.beginPath();
    this.ctx.arc(level.finishPosition.x, level.finishPosition.y, 20, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.strokeStyle = '#000';
    this.ctx.lineWidth = 2;
    this.ctx.stroke();

    this.ctx.restore();
  }

  renderFishbowl(fishbowl, camera, sprite) {
    this.ctx.save();
    if (camera) this.ctx.translate(-camera.position.x, -camera.position.y);
    this.ctx.translate(fishbowl.position.x, fishbowl.position.y);
    this.ctx.scale(fishbowl.facingRight ? 1 : -1, 1);
    this.ctx.rotate(fishbowl.rotation);
    
    if (sprite && sprite.complete) {
      const drawWidth = fishbowl.radius * 2.6;
      const drawHeight = drawWidth * (372 / 448);
      this.ctx.drawImage(sprite, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
    } else {
      this.ctx.fillStyle = RENDERING.FISHBOWL_COLOR;
      this.ctx.beginPath();
      this.ctx.arc(0, 0, fishbowl.radius, 0, Math.PI * 2);
      this.ctx.fill();
    }
    this.ctx.restore();
  }

  renderReticle(fishbowl, localAngle, camera) {
    const distance = CONTROLS.RETICLE_DISTANCE;
    const worldAngle = fishbowl.facingRight ? localAngle : Math.PI - localAngle;
    const reticleX = fishbowl.position.x + Math.cos(worldAngle) * distance;
    const reticleY = fishbowl.position.y + Math.sin(worldAngle) * distance;
    
    this.ctx.save();
    if (camera) this.ctx.translate(-camera.position.x, -camera.position.y);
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