import { RENDERING, CONTROLS, TERRAIN_TYPES, EDITOR, DEBUG } from '../utils/constants.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.canvas.width = RENDERING.CANVAS_WIDTH;
    this.canvas.height = RENDERING.CANVAS_HEIGHT;
    this.ctx.imageSmoothingEnabled = false;

    // Load Bowlopus sprite
    this.bowlopusSprite = new Image();
    this.bowlopusSprite.src = 'bowlopus.png';

    // Load terrain texture for default solid terrain
    this.terrainTexture = new Image();
    this.terrainTexture.src = 'terrain.jpg';
    this.terrainPattern = null;
    this.terrainTexture.onload = () => {
      this.terrainPattern = this.ctx.createPattern(this.terrainTexture, 'repeat');
    };

    // SDF Render Settings
    this.terrainRenderMode = 'grid'; // 'grid' or 'sdf'

    // Debug: collision mesh overlay
    this.showCollisionMesh = false;
  }

  clear() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  renderTerrain(terrain, camera, showGrid = false, sdfField = null) {
    if (this.terrainRenderMode === 'sdf' && sdfField) {
      this.renderTerrainSDF(sdfField, camera);
      if (showGrid) this.renderGrid(terrain, camera);
      return;
    }

    this.ctx.save();
    if (camera) {
      this.ctx.translate(-camera.position.x, -camera.position.y);
    }

    // Optimization: Calculate visible range
    let startX = 0;
    let endX = terrain.cols;
    if (camera) {
      startX = Math.floor(camera.position.x / terrain.cellSize);
      endX = Math.ceil((camera.position.x + camera.viewport.width) / terrain.cellSize) + 1;
      startX = Math.max(0, startX);
      endX = Math.min(terrain.cols, endX);
    }

    for (let y = 0; y < terrain.rows; y++) {
      for (let x = startX; x < endX; x++) {
        const cellType = terrain.getCell(x, y);

        if (cellType !== TERRAIN_TYPES.AIR) {
          switch (cellType) {
            case TERRAIN_TYPES.SOLID:
              // Use textured fill for default solid terrain if available
              if (this.terrainPattern) {
                this.ctx.fillStyle = this.terrainPattern;
              } else {
                // Fallback to flat color until texture is ready
                this.ctx.fillStyle = RENDERING.TERRAIN_COLOR;
              }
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
            
            // Add a small stroke to cover any tiny sub-pixel gaps between quads
            this.ctx.strokeStyle = this.ctx.fillStyle;
            this.ctx.lineWidth = 1;
            this.ctx.fill();
            this.ctx.stroke();
          }
        }
      }
    }

    this.ctx.restore();
    if (showGrid) this.renderGrid(terrain, camera);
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

  /**
   * Renders the terrain by sampling the SDF at low resolution.
   * This provides a smoother, more organic look than raw grid cells.
   */
  renderTerrainSDF(sdf, camera) {
    this.ctx.save();
    if (camera) this.ctx.translate(-camera.position.x, -camera.position.y);

    const step = 8; // Render resolution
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
            default: this.ctx.fillStyle = this.terrainPattern || RENDERING.TERRAIN_COLOR; break;
          }
          this.ctx.fillRect(x, y, step, step);
        }
      }
    }

    this.ctx.restore();
  }

  renderEntities(level, camera, activeFragments = []) {
    this.ctx.save();
    if (camera) {
      this.ctx.translate(-camera.position.x, -camera.position.y);
    }

    // Render key fragments
    level.keyFragments.forEach((f, i) => {
      // Check if already collected (if game is running)
      if (activeFragments && !activeFragments.includes(f)) return;

      this.ctx.fillStyle = RENDERING.KEY_FRAGMENT_COLOR;
      this.ctx.beginPath();
      // Draw a diamond shape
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

    // Render start position
    this.ctx.fillStyle = RENDERING.START_COLOR;
    this.ctx.beginPath();
    this.ctx.arc(level.startPosition.x, level.startPosition.y, 15, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.strokeStyle = '#000';
    this.ctx.lineWidth = 2;
    this.ctx.stroke();

    // Render finish position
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
    
    // Apply facing flip horizontally
    this.ctx.scale(fishbowl.facingRight ? 1 : -1, 1);
    
    // Apply rotation (tilt)
    this.ctx.rotate(fishbowl.rotation);
    
    if (this.bowlopusSprite.complete) {
      // Scale sprite to be slightly larger than the collision radius for visual weight
      // Aspect ratio of 448x372 is ~1.2
      const drawWidth = fishbowl.radius * 2.6;
      const drawHeight = drawWidth * (372 / 448);
      
      this.ctx.drawImage(this.bowlopusSprite, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
    } else {
      // Fallback during load
      this.ctx.fillStyle = RENDERING.FISHBOWL_COLOR;
      this.ctx.beginPath();
      this.ctx.arc(0, 0, fishbowl.radius, 0, Math.PI * 2);
      this.ctx.fill();
    }
    
    this.ctx.restore();
  }

  renderTentacle(tentacle, fishbowl, camera) {
    if (!tentacle.isActive) return;

    this.ctx.save();
    if (camera) {
      this.ctx.translate(-camera.position.x, -camera.position.y);
    }

    // Build the tentacle polyline once
    const points = [];
    points.push({ x: fishbowl.position.x, y: fishbowl.position.y });

    if (tentacle.isAttached && tentacle.anchorPoint) {
      if (tentacle.wrapPoints && tentacle.wrapPoints.length > 0) {
        for (let i = 0; i < tentacle.wrapPoints.length; i++) {
          const wp = tentacle.wrapPoints[i];
          points.push({ x: wp.x, y: wp.y });
        }
      }
      points.push({ x: tentacle.anchorPoint.x, y: tentacle.anchorPoint.y });
    } else {
      // Flying: just a straight segment from bowl to tip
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

    // Outer dark outline for thickness
    drawPath(RENDERING.TENTACLE_OUTLINE_COLOR, RENDERING.TENTACLE_WIDTH + 2);
    // Inner colored rope
    drawPath(RENDERING.TENTACLE_COLOR, RENDERING.TENTACLE_WIDTH);

    // If attached, draw the final attachment marker and (subtly) the wrap points
    if (tentacle.isAttached && tentacle.anchorPoint) {
      this.ctx.fillStyle = RENDERING.TENTACLE_COLOR;

      // Final anchor marker
      this.ctx.beginPath();
      this.ctx.arc(tentacle.anchorPoint.x, tentacle.anchorPoint.y, 5, 0, Math.PI * 2);
      this.ctx.fill();

      // Optional: small markers at wrap points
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

  /**
   * Rope solver debug overlay.
   * Draws:
   *  - Raw segment from bowl -> base anchor (thin yellow).
   *  - Final polyline bowl -> pivots -> anchor (bold cyan).
   *  - Pivots as numbered circles.
   *  - Collision edges inside the rope AABB as faint lines.
   */
  renderRopeDebug(collisionMesh, debugState, camera) {
    if (!collisionMesh || !debugState) return;
    const { bowlPos, anchor, pivots } = debugState;
    if (!bowlPos || !anchor) return;

    this.ctx.save();
    if (camera) {
      this.ctx.translate(-camera.position.x, -camera.position.y);
    }

    const allPoints = [bowlPos, ...pivots, anchor];

    // Draw AABB edges used for candidate edge selection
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

    // Faint mesh edges near the rope
    this.ctx.lineWidth = 1;
    this.ctx.strokeStyle = 'rgba(120, 120, 255, 0.2)';
    candidateEdges.forEach(edge => {
      this.ctx.beginPath();
      this.ctx.moveTo(edge.p1.x, edge.p1.y);
      this.ctx.lineTo(edge.p2.x, edge.p2.y);
      this.ctx.stroke();
    });

    // Raw solver segment bowl -> anchor
    this.ctx.strokeStyle = 'rgba(255, 255, 0, 0.8)';
    this.ctx.lineWidth = 1.5;
    this.ctx.setLineDash([4, 4]);
    this.ctx.beginPath();
    this.ctx.moveTo(bowlPos.x, bowlPos.y);
    this.ctx.lineTo(anchor.x, anchor.y);
    this.ctx.stroke();
    this.ctx.setLineDash([]);

    // Final rope polyline using pivots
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

    // Pivots as numbered circles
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

    // Draw per-iteration hit markers and normals if available (added for debugging)
    if (debugState.hits && debugState.hits.length > 0) {
      debugState.hits.forEach((h) => {
        if (!h || !h.point || !h.edge) return;

        // small red dot at hit point
        this.ctx.fillStyle = 'rgba(255, 80, 80, 0.95)';
        this.ctx.beginPath();
        this.ctx.arc(h.point.x, h.point.y, 4, 0, Math.PI * 2);
        this.ctx.fill();

        // draw normal vector at hit point
        const normal = h.edge.normal;
        const nx = normal.x;
        const ny = normal.y;
        const len = 18;
        this.ctx.strokeStyle = 'rgba(255, 120, 120, 0.95)';
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.moveTo(h.point.x, h.point.y);
        this.ctx.lineTo(h.point.x + nx * len, h.point.y + ny * len);
        this.ctx.stroke();

        // draw the actual edge in bold for clarity
        this.ctx.strokeStyle = 'rgba(255, 120, 80, 0.7)';
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.moveTo(h.edge.p1.x, h.edge.p1.y);
        this.ctx.lineTo(h.edge.p2.x, h.edge.p2.y);
        this.ctx.stroke();
      });

      // Optionally also print to console if verbose debug is enabled
      if (DEBUG.ROPE_VERBOSE) {
        try {
          console.groupCollapsed('[Renderer] RopeDebug hits');
          debugState.hits.forEach((h, idx) => {
            const mat = h.edge && h.edge.material ? h.edge.material : 'unknown';
            console.log(`hit[${idx}] iter=${h.iter} t=${h.t.toFixed(3)} pt=(${h.point.x.toFixed(1)},${h.point.y.toFixed(1)}) material=${mat}`, h.edge);
          });
          console.groupEnd();
        } catch (e) {}
      }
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
    
    // Crosshair
    this.ctx.beginPath();
    this.ctx.moveTo(reticleX - 12, reticleY);
    this.ctx.lineTo(reticleX + 12, reticleY);
    this.ctx.moveTo(reticleX, reticleY - 12);
    this.ctx.lineTo(reticleX, reticleY + 12);
    this.ctx.stroke();
    
    this.ctx.restore();
  }

  /**
   * Debug rendering for TerrainCollisionMesh.
   * Draws all edges as colored lines over the world.
   */
  renderCollisionMesh(collisionMesh, camera) {
    if (!collisionMesh || !collisionMesh.edges || collisionMesh.edges.length === 0) return;

    this.ctx.save();
    if (camera) {
      this.ctx.translate(-camera.position.x, -camera.position.y);
    }

    this.ctx.lineWidth = 2;

    collisionMesh.edges.forEach(edge => {
      // Color by material to help visualize behavior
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

  renderDebug(info) {
    const debugEl = document.getElementById('debug-info');
    if (debugEl) {
      debugEl.innerHTML = info;
    }
  }
}