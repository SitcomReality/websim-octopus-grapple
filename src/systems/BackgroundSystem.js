import { SeededRandom } from '../utils/SeededRandom.js';
import { RENDERING } from '../utils/constants.js';

export class BackgroundSystem {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.canvas.width = RENDERING.CANVAS_WIDTH;
    this.canvas.height = RENDERING.CANVAS_HEIGHT;
    this.trees = [];
    this.time = 0;
  }

  generate(levelWidth) {
    const rng = new SeededRandom(42);
    this.trees = [];
    
    // Generate multiple layers
    const layers = [
      { count: levelWidth / 150, speed: 0.2, color: '#1a2632', scale: 0.8, yOffset: 50 },
      { count: levelWidth / 100, speed: 0.5, color: '#243442', scale: 1.0, yOffset: 20 },
      { count: levelWidth / 80, speed: 0.8, color: '#2f4252', scale: 1.2, yOffset: -10 }
    ];

    layers.forEach((layer, layerIndex) => {
      for (let i = 0; i < layer.count; i++) {
        const x = rng.range(0, levelWidth);
        // Make max tree height much larger so close layers can approach the canvas height.
        // Scale the maximum by layer.scale so closer layers (larger scale) produce taller trees.
        const maxPossible = Math.max(250, RENDERING.CANVAS_HEIGHT * 0.9 * layer.scale);
        const baseHeight = rng.range(150, maxPossible);
        // Widen possible trunk width so larger trees feel substantial.
        const width = rng.range(40, 120) * layer.scale;
        
        this.trees.push({
          x: x,
          y: RENDERING.CANVAS_HEIGHT - layer.yOffset,
          width: width,
          height: baseHeight,
          color: layer.color,
          parallax: layer.speed,
          swayPhase: rng.range(0, Math.PI * 2),
          swaySpeed: rng.range(0.5, 1.5)
        });
      }
    });
  }

  update(dt, timeScale) {
    this.time += dt * timeScale;
  }

  render(camera) {
    // Clear with sky color
    this.ctx.fillStyle = '#090910';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    this.trees.forEach(tree => {
      // Calculate parallax position
      const parallaxX = tree.x - (camera.position.x * tree.parallax);
      
      // Optimization: visible check
      if (parallaxX + tree.width < 0 || parallaxX - tree.width > this.canvas.width) return;

      // Calculate sway
      const sway = Math.sin(this.time * tree.swaySpeed + tree.swayPhase) * 15 * ((tree.height/150) * 0.5);

      this.ctx.fillStyle = tree.color;
      this.ctx.beginPath();
      // Trunk base
      const halfWidth = tree.width / 2;
      this.ctx.moveTo(parallaxX - halfWidth, tree.y);
      this.ctx.lineTo(parallaxX + halfWidth, tree.y);
      // Tip (swaying)
      this.ctx.lineTo(parallaxX + sway, tree.y - tree.height);
      this.ctx.closePath();
      this.ctx.fill();
    });
  }
}