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
    
    // Define layers with explicit spacing to reduce random clustering
    const layers = [
      { spacing: 250, speed: 0.2, color: '#1a2632', scale: 0.8, yOffset: 50 },
      { spacing: 180, speed: 0.5, color: '#243442', scale: 1.0, yOffset: 20 },
      { spacing: 140, speed: 0.8, color: '#2f4252', scale: 1.2, yOffset: -10 }
    ];

    layers.forEach((layer) => {
      // Use a jittered grid approach to ensure trees are distributed fairly evenly
      for (let xPos = 0; xPos < levelWidth; xPos += layer.spacing) {
        // Add jitter so it's not a perfect grid, but prevent overlapping within same layer
        const x = xPos + rng.range(-layer.spacing * 0.3, layer.spacing * 0.3);
        
        // Doubled tree height range: original 150-250, now 300-500
        const baseHeight = rng.range(300, 500) * layer.scale;
        const width = rng.range(70, 110) * layer.scale;
        
        this.trees.push({
          x: x,
          y: RENDERING.CANVAS_HEIGHT - layer.yOffset,
          width: width,
          height: baseHeight,
          color: layer.color,
          parallax: layer.speed,
          // Small individual phase offset for organic variety
          swayPhase: rng.range(-0.3, 0.3),
          swaySpeed: 1.2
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

      // Calculate sway using a spatial phase based on tree.x 
      // This makes trees near each other move together as if in the same wind gust
      const spatialPhase = tree.x * 0.002;
      const sway = Math.sin(this.time * tree.swaySpeed + spatialPhase + tree.swayPhase) * 25 * (tree.height / 400);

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