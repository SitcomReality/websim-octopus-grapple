import { Level } from './Level.js';
import { TERRAIN_TYPES, RENDERING } from '../utils/constants.js';
import { Vector2D } from '../utils/Vector2D.js';

export class LevelFactory {
  static createTestLevel() {
    const width = RENDERING.CANVAS_WIDTH * 2; // Wide test level for long swings
    const height = RENDERING.CANVAS_HEIGHT * 2; // Double the canvas height to add extra rows
    const level = new Level(width, height, true);
    
    const { cols, rows } = level.terrain;
    const terrain = level.terrain;

    // -----------------------------------------------------------------------
    // BASE BOUNDARIES
    // -----------------------------------------------------------------------

    // Floor: keep thin and low so there's lots of vertical space for Tarzaning
    terrain.fillRect(0, rows - 2, cols, rows, TERRAIN_TYPES.SOLID);

    // Side walls to keep you in-bounds
    terrain.fillRect(0, 0, 2, rows, TERRAIN_TYPES.SOLID);
    terrain.fillRect(cols - 2, 0, cols, rows, TERRAIN_TYPES.SOLID);

    // A light ceiling frame (very thin) so you can still hook near the top
    terrain.fillRect(0, 0, cols, 1, TERRAIN_TYPES.SOLID);

    // -----------------------------------------------------------------------
    // HIGH SWING BAND (top third of the level)
    // Big gaps between platforms to force long, arcing swings.
    // -----------------------------------------------------------------------

    // Left high ledge
    terrain.fillRect(4, 4, 10, 6, TERRAIN_TYPES.SOLID);

    // Staggered central high ledges
    terrain.fillRect(16, 5, 24, 7, TERRAIN_TYPES.SOLID);
    terrain.fillRect(30, 4, 38, 6, TERRAIN_TYPES.SOLID);
    terrain.fillRect(44, 5, 52, 7, TERRAIN_TYPES.SOLID);

    // Ceiling-hung "anchor teeth" for aggressive Tarzan swings
    terrain.fillRect(12, 1, 14, 5, TERRAIN_TYPES.SOLID);
    terrain.fillRect(26, 1, 28, 6, TERRAIN_TYPES.SOLID);
    terrain.fillRect(40, 1, 42, 5, TERRAIN_TYPES.SOLID);
    terrain.fillRect(56, 1, 58, 6, TERRAIN_TYPES.SOLID);

    // -----------------------------------------------------------------------
    // MID-AIR ISLANDS (middle band)
    // These are intentionally far from the floor to encourage committing to
    // swings rather than short hops.
    // -----------------------------------------------------------------------
    const midYTop = 10;
    const midYBottom = 12;

    terrain.fillRect(8, midYTop, 14, midYBottom, TERRAIN_TYPES.SOLID);
    terrain.fillRect(22, midYTop + 1, 28, midYBottom + 1, TERRAIN_TYPES.SOLID);
    terrain.fillRect(36, midYTop, 42, midYBottom, TERRAIN_TYPES.SOLID);
    terrain.fillRect(50, midYTop + 1, 56, midYBottom + 1, TERRAIN_TYPES.SOLID);

    // A longer mid-air "runway" for building speed
    terrain.fillRect(18, midYTop + 4, 34, midYBottom + 4, TERRAIN_TYPES.SOLID);

    // -----------------------------------------------------------------------
    // SLIPPERY CHALLENGES
    // Higher up so you get to test sliding anchors while safely above the floor.
    // -----------------------------------------------------------------------
    terrain.fillRect(26, midYTop - 2, 34, midYTop - 1, TERRAIN_TYPES.SLIPPERY);
    terrain.fillRect(42, midYTop + 3, 48, midYTop + 4, TERRAIN_TYPES.SLIPPERY);

    // -----------------------------------------------------------------------
    // GROUND-ADJACENT FEATURES
    // Keep these sparse and away from the main swing band to avoid clutter.
    // -----------------------------------------------------------------------
    const groundBandTop = rows - 6;

    // A small "start hill" near the left to get you off the ground quickly
    terrain.fillRect(3, groundBandTop, 8, rows - 2, TERRAIN_TYPES.SOLID);

    // A low central pillar that you can wrap around from above
    terrain.fillRect(28, groundBandTop + 1, 32, rows - 2, TERRAIN_TYPES.SOLID);

    // A finishing plateau on the right, raised above the base floor
    terrain.fillRect(cols - 10, groundBandTop - 1, cols - 3, rows - 2, TERRAIN_TYPES.SOLID);

    // -----------------------------------------------------------------------
    // START / FINISH & KEY FRAGMENTS
    // -----------------------------------------------------------------------

    // Start a bit above the left "hill" so you immediately have space to fire.
    // Moved slightly higher to avoid spawning inside terrain.
    level.startPosition = new Vector2D(
      5 * terrain.cellSize,
      (rows - 8) * terrain.cellSize
    );

    // Finish high on the right above the raised plateau
    level.finishPosition = new Vector2D(
      width - 220,
      (groundBandTop - 3) * terrain.cellSize
    );

    // Keys positioned to encourage long, confident swings through the upper bands
    level.keyFragments = [
      // Early key: encourages you to reach up to the first high band
      new Vector2D(12 * terrain.cellSize, (midYTop - 2) * terrain.cellSize),

      // Mid-level key: between staggered high platforms
      new Vector2D(32 * terrain.cellSize, (midYTop - 3) * terrain.cellSize),

      // Late key: above the right-side high platforms, requiring a big traverse
      new Vector2D(50 * terrain.cellSize, (midYTop - 4) * terrain.cellSize)
    ];
    
    return level;
  }
}