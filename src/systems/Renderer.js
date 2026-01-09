import { RENDERING, CONTROLS } from '../utils/constants.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.canvas.width = RENDERING.CANVAS_WIDTH;
    this.canvas.height = RENDERING.CANVAS_HEIGHT;
  }

  clear() {
    this.ctx.fillStyle = RENDERING.BACKGROUND_COLOR;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  renderTerrain(terrain) {
    this.ctx.fillStyle = RENDERING.TERRAIN_COLOR;
    for (let y = 0; y < terrain.rows; y++) {
      for (let x = 0; x < terrain.cols; x++) {
        if (terrain.cells[y][x]) {
          this.ctx.fillRect(
            x * terrain.cellSize,
            y * terrain.cellSize,
            terrain.cellSize,
            terrain.cellSize
          );
        }
      }
    }
  }

  renderFishbowl(fishbowl) {
    const pos = fishbowl.position;
    
    this.ctx.save();
    this.ctx.translate(pos.x, pos.y);
    this.ctx.rotate(fishbowl.rotation);
    
    // Bowl
    this.ctx.fillStyle = RENDERING.FISHBOWL_COLOR;
    this.ctx.beginPath();
    this.ctx.arc(0, 0, fishbowl.radius, 0, Math.PI * 2);
    this.ctx.fill();
    
    // Eye (to show rotation)
    this.ctx.fillStyle = '#fff';
    this.ctx.beginPath();
    this.ctx.arc(fishbowl.radius * 0.3, 0, fishbowl.radius * 0.3, 0, Math.PI * 2);
    this.ctx.fill();
    
    this.ctx.fillStyle = '#000';
    this.ctx.beginPath();
    this.ctx.arc(fishbowl.radius * 0.4, 0, fishbowl.radius * 0.15, 0, Math.PI * 2);
    this.ctx.fill();
    
    this.ctx.restore();
  }

  renderTentacle(tentacle, fishbowl) {
    if (!tentacle.isActive) return;

    this.ctx.strokeStyle = RENDERING.TENTACLE_COLOR;
    this.ctx.lineWidth = 3;

    // Draw the tentacle line first
    this.ctx.beginPath();
    this.ctx.moveTo(fishbowl.position.x, fishbowl.position.y);
    if (tentacle.isAttached) {
      this.ctx.lineTo(tentacle.attachPoint.x, tentacle.attachPoint.y);
    } else {
      this.ctx.lineTo(tentacle.position.x, tentacle.position.y);
    }
    this.ctx.stroke();

    // If attached, draw the attachment marker as a filled circle on top
    if (tentacle.isAttached) {
      this.ctx.fillStyle = RENDERING.TENTACLE_COLOR;
      this.ctx.beginPath();
      this.ctx.arc(tentacle.attachPoint.x, tentacle.attachPoint.y, 5, 0, Math.PI * 2);
      this.ctx.fill();
    }
  }

  renderReticle(fishbowl, reticleAngle) {
    const distance = CONTROLS.RETICLE_DISTANCE;
    const worldAngle = fishbowl.facingRight ? reticleAngle : Math.PI - reticleAngle;
    
    const reticleX = fishbowl.position.x + Math.cos(worldAngle) * distance;
    const reticleY = fishbowl.position.y + Math.sin(worldAngle) * distance;
    
    this.ctx.strokeStyle = RENDERING.RETICLE_COLOR;
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    this.ctx.arc(reticleX, reticleY, 8, 0, Math.PI * 2);
    this.ctx.stroke();
    
    // Crosshair
    this.ctx.beginPath();
    this.ctx.moveTo(reticleX - 12, reticleY);
    this.ctx.lineTo(reticleX + 12, reticleY);
    this.ctx.moveTo(reticleX, reticleY - 12);
    this.ctx.lineTo(reticleX, reticleY + 12);
    this.ctx.stroke();
  }

  renderDebug(info) {
    const debugEl = document.getElementById('debug-info');
    if (debugEl) {
      debugEl.innerHTML = info;
    }
  }
}