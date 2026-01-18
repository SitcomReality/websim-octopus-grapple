import { RENDERING, TERRAIN_TYPES, EDITOR } from '../../utils/constants.js';

export class TerrainRenderer {
  constructor(renderer) {
    this.renderer = renderer;
    this.ctx = renderer.ctx;
  }

  render(terrain, camera, showGrid = false, sdfField = null, mode = 'grid') {
    if (mode === 'sdf' && sdfField) {
      this.renderSDF(sdfField, camera);
      if (terrain.collisionMesh) {
        this.renderBorders(terrain.collisionMesh, camera);
      }
      if (showGrid) this.renderGrid(terrain, camera);
      return;
    }

    this.ctx.save();
    if (camera) {
      this.ctx.translate(-camera.position.x, -camera.position.y);
    }

    let startX = 0;
    let endX = terrain.cols;
    if (camera) {
      startX = Math.max(0, Math.floor(camera.position.x / terrain.cellSize));
      endX = Math.min(terrain.cols, Math.ceil((camera.position.x + camera.viewport.width) / terrain.cellSize) + 1);
    }

    for (let y = 0; y < terrain.rows; y++) {
      for (let x = startX; x < endX; x++) {
        const cellType = terrain.getCell(x, y);

        if (cellType !== TERRAIN_TYPES.AIR) {
          switch (cellType) {
            case TERRAIN_TYPES.SOLID:
              this.ctx.fillStyle = this.renderer.terrainPattern || RENDERING.TERRAIN_COLOR;
              break;
            case TERRAIN_TYPES.SLIPPERY:
              this.ctx.fillStyle = RENDERING.TERRAIN_SLIPPERY_COLOR;
              break;
            case TERRAIN_TYPES.NON_ATTACHABLE:
              this.ctx.fillStyle = RENDERING.TERRAIN_NON_ATTACHABLE_COLOR;
              break;
          }

          const quad = terrain.getCellQuad(x, y);
          if (quad) {
            this.ctx.beginPath();
            this.ctx.moveTo(quad[0].x, quad[0].y);
            this.ctx.lineTo(quad[1].x, quad[1].y);
            this.ctx.lineTo(quad[2].x, quad[2].y);
            this.ctx.lineTo(quad[3].x, quad[3].y);
            this.ctx.closePath();
            
            this.ctx.strokeStyle = this.ctx.fillStyle;
            this.ctx.lineWidth = 1;
            this.ctx.fill();
            this.ctx.stroke();
          }
        }
      }
    }

    this.ctx.restore();

    if (terrain.collisionMesh) {
      this.renderBorders(terrain.collisionMesh, camera);
    }

    if (showGrid) this.renderGrid(terrain, camera);
  }

  renderBorders(collisionMesh, camera) {
    if (!collisionMesh || !collisionMesh.edges) return;

    this.ctx.save();
    if (camera) {
      this.ctx.translate(-camera.position.x, -camera.position.y);
    }

    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';

    const viewportPadding = 30;

    collisionMesh.edges.forEach(edge => {
      if (camera) {
        const minX = Math.min(edge.p1.x, edge.p2.x);
        const maxX = Math.max(edge.p1.x, edge.p2.x);
        const minY = Math.min(edge.p1.y, edge.p2.y);
        const maxY = Math.max(edge.p1.y, edge.p2.y);
        if (maxX < camera.position.x - viewportPadding || 
            minX > camera.position.x + camera.viewport.width + viewportPadding ||
            maxY < camera.position.y - viewportPadding || 
            minY > camera.position.y + camera.viewport.height + viewportPadding) {
          return;
        }
      }

      const n = edge.normal;
      const p1 = edge.p1;
      const p2 = edge.p2;

      const fillWidth = Math.abs(n.y) * 16 + 4;
      const isTop = n.y < -0.1;
      const color = isTop ? RENDERING.TERRAIN_BORDER_TOP : RENDERING.TERRAIN_BORDER_BOTTOM;

      this.ctx.lineWidth = fillWidth;
      this.ctx.strokeStyle = color;
      this.ctx.beginPath();
      this.ctx.moveTo(p1.x - n.x * fillWidth / 2, p1.y - n.y * fillWidth / 2);
      this.ctx.lineTo(p2.x - n.x * fillWidth / 2, p2.y - n.y * fillWidth / 2);
      this.ctx.stroke();

      this.ctx.lineWidth = 2;
      this.ctx.strokeStyle = RENDERING.TERRAIN_BORDER_OUTLINE;
      this.ctx.beginPath();
      this.ctx.moveTo(p1.x, p1.y);
      this.ctx.lineTo(p2.x, p2.y);
      this.ctx.stroke();

      this.ctx.lineWidth = 2;
      this.ctx.strokeStyle = RENDERING.TERRAIN_BORDER_INNER;
      this.ctx.beginPath();
      this.ctx.moveTo(p1.x - n.x * (fillWidth - 1), p1.y - n.y * (fillWidth - 1));
      this.ctx.lineTo(p2.x - n.x * (fillWidth - 1), p2.y - n.y * (fillWidth - 1));
      this.ctx.stroke();
    });

    this.ctx.restore();
  }

  renderGrid(terrain, camera) {
    this.ctx.save();
    if (camera) this.ctx.translate(-camera.position.x, -camera.position.y);
    
    this.ctx.strokeStyle = `rgba(255, 255, 255, ${EDITOR.GRID_OPACITY})`;
    this.ctx.lineWidth = 1;

    let startX = 0, endX = terrain.cols;
    if (camera) {
      startX = Math.max(0, Math.floor(camera.position.x / terrain.cellSize));
      endX = Math.min(terrain.cols, Math.ceil((camera.position.x + camera.viewport.width) / terrain.cellSize) + 1);
    }

    for (let x = startX; x <= endX; x++) {
      this.ctx.beginPath();
      this.ctx.moveTo(x * terrain.cellSize, 0);
      this.ctx.lineTo(x * terrain.cellSize, terrain.rows * terrain.cellSize);
      this.ctx.stroke();
    }
    const viewLeft = camera ? camera.position.x : 0;
    const viewRight = camera ? camera.position.x + camera.viewport.width : terrain.width;
    for (let y = 0; y <= terrain.rows; y++) {
      this.ctx.beginPath();
      this.ctx.moveTo(viewLeft, y * terrain.cellSize);
      this.ctx.lineTo(viewRight, y * terrain.cellSize);
      this.ctx.stroke();
    }
    this.ctx.restore();
  }

  renderSDF(sdf, camera) {
    this.ctx.save();
    if (camera) this.ctx.translate(-camera.position.x, -camera.position.y);

    const step = 8;
    const viewportX = camera ? camera.position.x : 0;
    const viewportY = camera ? camera.position.y : 0;
    const width = camera ? camera.viewport.width : sdf.width;
    const height = camera ? camera.viewport.height : sdf.height;

    const startX = Math.floor(viewportX / step) * step;
    const startY = Math.floor(viewportY / step) * step;

    for (let y = startY; y < startY + height + step; y += step) {
      for (let x = startX; x < startX + width + step; x += step) {
        const dist = sdf.sample(x, y);
        if (dist <= 0) {
          const type = sdf.getMaterial(Math.floor(x / sdf.resolution), Math.floor(y / sdf.resolution));
          switch (type) {
            case TERRAIN_TYPES.SLIPPERY: this.ctx.fillStyle = RENDERING.TERRAIN_SLIPPERY_COLOR; break;
            case TERRAIN_TYPES.NON_ATTACHABLE: this.ctx.fillStyle = RENDERING.TERRAIN_NON_ATTACHABLE_COLOR; break;
            default: this.ctx.fillStyle = this.renderer.terrainPattern || RENDERING.TERRAIN_COLOR; break;
          }
          this.ctx.fillRect(x, y, step, step);
        }
      }
    }

    this.ctx.restore();
  }

  renderCollisionMesh(collisionMesh, camera) {
    if (!collisionMesh || !collisionMesh.edges || collisionMesh.edges.length === 0) return;

    this.ctx.save();
    if (camera) {
      this.ctx.translate(-camera.position.x, -camera.position.y);
    }

    this.ctx.lineWidth = 2;

    collisionMesh.edges.forEach(edge => {
      switch (edge.material) {
        case 'slippery':
          this.ctx.strokeStyle = 'rgba(80, 200, 255, 0.9)';
          break;
        case 'non_attachable':
          this.ctx.strokeStyle = 'rgba(200, 80, 80, 0.9)';
          break;
        default:
          this.ctx.strokeStyle = 'rgba(120, 255, 160, 0.9)';
          break;
      }

      this.ctx.beginPath();
      this.ctx.moveTo(edge.p1.x, edge.p1.y);
      this.ctx.lineTo(edge.p2.x, edge.p2.y);
      this.ctx.stroke();
    });

    this.ctx.restore();
  }
}