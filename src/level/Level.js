import { Terrain } from './Terrain.js';
import { Vector2D } from '../utils/Vector2D.js';

export class Level {
  constructor(width, height, useOrganic = false) {
    this.width = width;
    this.height = height;
    this.terrain = new Terrain(width, height, useOrganic);
    this.startPosition = new Vector2D(100, 100);
    this.finishPosition = new Vector2D(width - 100, 100);
    this.keyFragments = [];
    this.bounds = {
      bottom: height
    };
    // Optional SDF representation of terrain for visuals/mesh
    this.terrainSDF = null;
    this.buildSDF();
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
    const useOrganic = data.terrain?.useOrganic ?? false;
    const level = new Level(data.width, data.height, useOrganic);
    level.terrain = Terrain.fromJSON(data.terrain, data.width, data.height);
    level.startPosition = new Vector2D(data.startPosition.x, data.startPosition.y);
    level.finishPosition = new Vector2D(data.finishPosition.x, data.finishPosition.y);
    level.keyFragments = (data.keyFragments || []).map(f => new Vector2D(f.x, f.y));
    level.buildSDF();
    return level;
  }
}