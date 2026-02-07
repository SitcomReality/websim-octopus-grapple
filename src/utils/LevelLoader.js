import { Level } from '../level/Level.js';

export class LevelLoader {
  /**
   * Loads a level from a JSON file path.
   * @param {string} path 
   * @returns {Promise<Level>}
   */
  static async loadFromFile(path) {
    try {
      const response = await fetch(path);
      if (!response.ok) {
        throw new Error(`Failed to fetch level from ${path}: ${response.status} ${response.statusText}`);
      }
      const data = await response.json();
      return Level.fromJSON(data);
    } catch (error) {
      console.error('LevelLoader failed:', error);
      throw error;
    }
  }

  /**
   * Creates a level from a JSON object.
   * @param {Object} data 
   * @returns {Level}
   */
  static loadFromData(data) {
    return Level.fromJSON(data);
  }
}