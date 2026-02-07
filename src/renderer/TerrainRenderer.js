import { RENDERING, TERRAIN_TYPES, EDITOR } from '../utils/constants.js';
import { RenderUtils } from './RenderUtils.js';

export class TerrainRenderer {
  constructor(ctx) {
    this.ctx = ctx;
  }

  render(terrain, camera, options = {}) {
    const { 
      showGrid = false, 
      sdfField = null, 
      pattern = null, 
      mode = 'grid' 
    } = options;

    if (mode === 'sdf' && sdfField) {
      this.renderSDF(sdfField, camera, pattern);
      if (terrain.collisionMesh) {
        this.renderBorders(terrain.collisionMesh, camera);
      }
      if (showGrid) this.renderGrid(terrain, camera);
      return;
    }

    // Grid/Cell Mode
    RenderUtils.withCamera(this.ctx, camera, () => {
      this.renderCells(terrain, camera, pattern);
    });

    if (terrain.collisionMesh) {
      this.renderBorders(terrain.collisionMesh, camera);
    }
    if (showGrid) this.renderGrid(terrain, camera);
  }

  renderCells(terrain, camera, pattern) {
    let startX = 0, endX = terrain.cols;
    let startY = 0, endY = terrain.rows;

    if (camera) {
      const pad = 1;
      startX = Math.max(0, Math.floor(camera.position.x / terrain.cellSize) - pad);
      endX = Math.min(terrain.cols, Math.ceil((camera.position.x + camera.viewport.width) / terrain.cellSize) + pad);
      startY = Math.max(0, Math.floor(camera.position.y / terrain.cellSize) - pad);
      endY = Math.min(terrain.rows, Math.ceil((camera.position.y + camera.viewport.height) / terrain.cellSize) + pad);
    }

    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        const cellType = terrain.getCell(x, y);
        if (cellType === TERRAIN_TYPES.AIR) continue;

        switch (cellType) {
          case TERRAIN_TYPES.SOLID:
            this.ctx.fillStyle = pattern || RENDERING.TERRAIN_COLOR;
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
          this.ctx.fill();
          this.ctx.stroke();
        }
      }
    }
  }

  renderBorders(collisionMesh, camera) {
    if (!collisionMesh) return;

    RenderUtils.withCamera(this.ctx, camera, () => {
      this.ctx.lineCap = 'round';
      this.ctx.lineJoin = 'round';
      
      const padding = 50;
      // Optimization: Use spatial query if available (Phase 1/3 feature)
      // This drastically reduces iteration count on large levels
      const edges = camera && collisionMesh.getEdgesInAABB
        ? collisionMesh.getEdgesInAABB(
            camera.position.x - padding, 
            camera.position.y - padding, 
            camera.position.x + camera.viewport.width + padding, 
            camera.position.y + camera.viewport.height + padding
          )
        : collisionMesh.edges;

      edges.forEach(edge => {
        const { p1, p2, normal } = edge;
        const fillWidth = Math.abs(normal.y) * 16 + 4;
        const isTop = normal.y < -0.1;
        
        // Draw Fill
        this.ctx.lineWidth = fillWidth;
        this.ctx.strokeStyle = isTop ? RENDERING.TERRAIN_BORDER_TOP : RENDERING.TERRAIN_BORDER_BOTTOM;
        this.ctx.beginPath();
        this.ctx.moveTo(p1.x - normal.x * fillWidth / 2, p1.y - normal.y * fillWidth / 2);
        this.ctx.lineTo(p2.x - normal.x * fillWidth / 2, p2.y - normal.y * fillWidth / 2);
        this.ctx.stroke();

        // Draw Outline
        this.ctx.lineWidth = 2;
        this.ctx.strokeStyle = RENDERING.TERRAIN_BORDER_OUTLINE;
        this.ctx.beginPath();
        this.ctx.moveTo(p1.x, p1.y);
        this.ctx.lineTo(p2.x, p2.y);
        this.ctx.stroke();

        // Draw Inner Detail
        this.ctx.strokeStyle = RENDERING.TERRAIN_BORDER_INNER;
        this.ctx.beginPath();
        this.ctx.moveTo(p1.x - normal.x * (fillWidth - 1), p1.y - normal.y * (fillWidth - 1));
        this.ctx.lineTo(p2.x - normal.x * (fillWidth - 1), p2.y - normal.y * (fillWidth - 1));
        this.ctx.stroke();
      });
    });
  }

  renderGrid(terrain, camera) {
    RenderUtils.withCamera(this.ctx, camera, () => {
      this.ctx.strokeStyle = `rgba(255, 255, 255, ${EDITOR.GRID_OPACITY})`;
      this.ctx.lineWidth = 1;

      // Calculate visible grid area
      const viewLeft = camera ? camera.position.x : 0;
      const viewTop = camera ? camera.position.y : 0;
      const viewRight = camera ? camera.position.x + camera.viewport.width : terrain.width;
      const viewBottom = camera ? camera.position.y + camera.viewport.height : terrain.height;

      const startCol = Math.max(0, Math.floor(viewLeft / terrain.cellSize));
      const endCol = Math.min(terrain.cols, Math.ceil(viewRight / terrain.cellSize));
      const startRow = Math.max(0, Math.floor(viewTop / terrain.cellSize));
      const endRow = Math.min(terrain.rows, Math.ceil(viewBottom / terrain.cellSize));

      this.ctx.beginPath();
      // Vertical lines
      for (let x = startCol; x <= endCol; x++) {
        this.ctx.moveTo(x * terrain.cellSize, viewTop);
        this.ctx.lineTo(x * terrain.cellSize, viewBottom);
      }
      // Horizontal lines
      for (let y = startRow; y <= endRow; y++) {
        this.ctx.moveTo(viewLeft, y * terrain.cellSize);
        this.ctx.lineTo(viewRight, y * terrain.cellSize);
      }
      this.ctx.stroke();
    });
  }

  renderSDF(sdf, camera, pattern) {
    RenderUtils.withCamera(this.ctx, camera, () => {
      const step = 8;
      const viewX = camera ? camera.position.x : 0;
      const viewY = camera ? camera.position.y : 0;
      const viewW = camera ? camera.viewport.width : sdf.width;
      const viewH = camera ? camera.viewport.height : sdf.height;

      const startX = Math.floor(viewX / step) * step;
      const startY = Math.floor(viewY / step) * step;

      for (let y = startY; y < startY + viewH + step; y += step) {
        for (let x = startX; x < startX + viewW + step; x += step) {
          const dist = sdf.sample(x, y);
          if (dist > 0) continue; // Skip air

          // Determine material
          const mat = sdf.getMaterial(Math.floor(x / sdf.resolution), Math.floor(y / sdf.resolution));
          
          if (mat === TERRAIN_TYPES.SLIPPERY) {
            this.ctx.fillStyle = RENDERING.TERRAIN_SLIPPERY_COLOR;
          } else if (mat === TERRAIN_TYPES.NON_ATTACHABLE) {
            this.ctx.fillStyle = RENDERING.TERRAIN_NON_ATTACHABLE_COLOR;
          } else {
            this.ctx.fillStyle = pattern || RENDERING.TERRAIN_COLOR;
          }
          
          this.ctx.fillRect(x, y, step, step);
        }
      }
    });
  }

  renderCollisionMesh(collisionMesh, camera) {
    if (!collisionMesh || !collisionMesh.edges) return;
    
    RenderUtils.withCamera(this.ctx, camera, () => {
      this.ctx.lineWidth = 2;
      collisionMesh.edges.forEach(edge => {
        switch (edge.material) {
          case 'slippery': this.ctx.strokeStyle = 'rgba(80, 200, 255, 0.9)'; break;
          case 'non_attachable': this.ctx.strokeStyle = 'rgba(200, 80, 80, 0.9)'; break;
          default: this.ctx.strokeStyle = 'rgba(120, 255, 160, 0.9)'; break;
        }
        this.ctx.beginPath();
        this.ctx.moveTo(edge.p1.x, edge.p1.y);
        this.ctx.lineTo(edge.p2.x, edge.p2.y);
        this.ctx.stroke();
      });
    });
  }
}