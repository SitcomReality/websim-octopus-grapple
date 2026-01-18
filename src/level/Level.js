import { Terrain } from './Terrain.js';
import { Vector2D } from '../utils/Vector2D.js';
import { RENDERING, TERRAIN_TYPES } from '../utils/constants.js';

export class Level {
  constructor(width, height, useOrganic = false) {
    this.width = width;
    this.height = height;
    this.terrain = new Terrain(width, height, useOrganic);
    this.startPosition = new Vector2D(100, 100);
    this.finishPosition = new Vector2D(width - 100, 100);
    this.keyFragments = [];
    this.bounds = {
      left: 0,
      right: width,
      top: 0,
      bottom: height
    };
    // Optional SDF representation of terrain for visuals/mesh
    this.terrainSDF = null;
    this.buildSDF();
  }

  static createTestLevel() {
    const width = RENDERING.CANVAS_WIDTH * 2; // Wide test level for long swings
    const height = RENDERING.CANVAS_HEIGHT * 2; // Double the canvas height to add extra rows
    const level = new Level(width, height, true);
    
    const { cols, rows } = level.terrain;

    // -----------------------------------------------------------------------
    // BASE BOUNDARIES
    // -----------------------------------------------------------------------

    // Floor: keep thin and low so there's lots of vertical space for Tarzaning
    level.terrain.fillRect(0, rows - 2, cols, rows, TERRAIN_TYPES.SOLID);

    // Side walls to keep you in-bounds
    level.terrain.fillRect(0, 0, 2, rows, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(cols - 2, 0, cols, rows, TERRAIN_TYPES.SOLID);

    // A light ceiling frame (very thin) so you can still hook near the top
    level.terrain.fillRect(0, 0, cols, 1, TERRAIN_TYPES.SOLID);

    // -----------------------------------------------------------------------
    // HIGH SWING BAND (top third of the level)
    // Big gaps between platforms to force long, arcing swings.
    // -----------------------------------------------------------------------

    // Left high ledge
    level.terrain.fillRect(4, 4, 10, 6, TERRAIN_TYPES.SOLID);

    // Staggered central high ledges
    level.terrain.fillRect(16, 5, 24, 7, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(30, 4, 38, 6, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(44, 5, 52, 7, TERRAIN_TYPES.SOLID);

    // Ceiling-hung "anchor teeth" for aggressive Tarzan swings
    level.terrain.fillRect(12, 1, 14, 5, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(26, 1, 28, 6, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(40, 1, 42, 5, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(56, 1, 58, 6, TERRAIN_TYPES.SOLID);

    // -----------------------------------------------------------------------
    // MID-AIR ISLANDS (middle band)
    // These are intentionally far from the floor to encourage committing to
    // swings rather than short hops.
    // -----------------------------------------------------------------------
    const midYTop = 10;
    const midYBottom = 12;

    level.terrain.fillRect(8, midYTop, 14, midYBottom, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(22, midYTop + 1, 28, midYBottom + 1, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(36, midYTop, 42, midYBottom, TERRAIN_TYPES.SOLID);
    level.terrain.fillRect(50, midYTop + 1, 56, midYBottom + 1, TERRAIN_TYPES.SOLID);

    // A longer mid-air "runway" for building speed
    level.terrain.fillRect(18, midYTop + 4, 34, midYBottom + 4, TERRAIN_TYPES.SOLID);

    // -----------------------------------------------------------------------
    // SLIPPERY CHALLENGES
    // Higher up so you get to test sliding anchors while safely above the floor.
    // -----------------------------------------------------------------------
    level.terrain.fillRect(26, midYTop - 2, 34, midYTop - 1, TERRAIN_TYPES.SLIPPERY);
    level.terrain.fillRect(42, midYTop + 3, 48, midYTop + 4, TERRAIN_TYPES.SLIPPERY);

    // -----------------------------------------------------------------------
    // GROUND-ADJACENT FEATURES
    // Keep these sparse and away from the main swing band to avoid clutter.
    // -----------------------------------------------------------------------
    const groundBandTop = rows - 6;

    // A small "start hill" near the left to get you off the ground quickly
    level.terrain.fillRect(3, groundBandTop, 8, rows - 2, TERRAIN_TYPES.SOLID);

    // A low central pillar that you can wrap around from above
    level.terrain.fillRect(28, groundBandTop + 1, 32, rows - 2, TERRAIN_TYPES.SOLID);

    // A finishing plateau on the right, raised above the base floor
    level.terrain.fillRect(cols - 10, groundBandTop - 1, cols - 3, rows - 2, TERRAIN_TYPES.SOLID);

    // -----------------------------------------------------------------------
    // START / FINISH & KEY FRAGMENTS
    // -----------------------------------------------------------------------

    // Start a bit above the left "hill" so you immediately have space to fire.
    // Moved slightly higher to avoid spawning inside terrain.
    level.startPosition = new Vector2D(
      5 * level.terrain.cellSize,
      (rows - 8) * level.terrain.cellSize
    );

    // Finish high on the right above the raised plateau
    level.finishPosition = new Vector2D(
      width - 220,
      (groundBandTop - 3) * level.terrain.cellSize
    );

    // Keys positioned to encourage long, confident swings through the upper bands
    level.keyFragments = [
      // Early key: encourages you to reach up to the first high band
      new Vector2D(12 * level.terrain.cellSize, (midYTop - 2) * level.terrain.cellSize),

      // Mid-level key: between staggered high platforms
      new Vector2D(32 * level.terrain.cellSize, (midYTop - 3) * level.terrain.cellSize),

      // Late key: above the right-side high platforms, requiring a big traverse
      new Vector2D(50 * level.terrain.cellSize, (midYTop - 4) * level.terrain.cellSize)
    ];
    
    return level;
  }

  isOutOfBounds(position) {
    return position.y > this.bounds.bottom;
  }

  buildSDF() {
    // Rebuild the terrain SDF from the current terrain grid
    this.terrainSDF = this.terrain.toSDFField();
  }

  toJSON() {
    return {
      width: this.width,
      height: this.height,
      terrain: this.terrain.toJSON(),
      startPosition: { x: this.startPosition.x, y: this.startPosition.y },
      finishPosition: { x: this.finishPosition.x, y: this.finishPosition.y },
      keyFragments: this.keyFragments.map(f => ({ x: f.x, y: f.y }))
    };
  }

  static fromJSON(data) {
    // Default to false if property missing
    const useOrganic = data.terrain && data.terrain.useOrganic !== undefined ? data.terrain.useOrganic : false;
    const level = new Level(data.width, data.height, useOrganic);
    level.terrain = Terrain.fromJSON(data.terrain, data.width, data.height);
    level.startPosition = new Vector2D(data.startPosition.x, data.startPosition.y);
    level.finishPosition = new Vector2D(data.finishPosition.x, data.finishPosition.y);
    level.keyFragments = (data.keyFragments || []).map(f => new Vector2D(f.x, f.y));
    level.buildSDF();
    return level;
  }
}