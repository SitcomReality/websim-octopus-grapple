import { RENDERING } from '../../utils/constants.js';

export class EntityRenderer {
  constructor(renderer) {
    this.renderer = renderer;
    this.ctx = renderer.ctx;
  }

  renderEntities(level, camera, activeFragments = []) {
    this.ctx.save();
    if (camera) {
      this.ctx.translate(-camera.position.x, -camera.position.y);
    }

    level.keyFragments.forEach((f) => {
      if (activeFragments && !activeFragments.includes(f)) return;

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

  renderFishbowl(fishbowl, camera) {
    const pos = fishbowl.position;
    
    this.ctx.save();
    if (camera) {
      this.ctx.translate(-camera.position.x, -camera.position.y);
    }
    this.ctx.translate(pos.x, pos.y);
    this.ctx.scale(fishbowl.facingRight ? 1 : -1, 1);
    this.ctx.rotate(fishbowl.rotation);
    
    if (this.renderer.bowlopusSprite.complete) {
      const drawWidth = fishbowl.radius * 2.6;
      const drawHeight = drawWidth * (372 / 448);
      this.ctx.drawImage(this.renderer.bowlopusSprite, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
    } else {
      this.ctx.fillStyle = RENDERING.FISHBOWL_COLOR;
      this.ctx.beginPath();
      this.ctx.arc(0, 0, fishbowl.radius, 0, Math.PI * 2);
      this.ctx.fill();
    }
    
    this.ctx.restore();
  }
}