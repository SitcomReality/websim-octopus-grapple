import { SeededRandom } from '../utils/SeededRandom.js';
import { RENDERING, BACKGROUND } from '../utils/constants.js';

export class Background {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.canvas.width = RENDERING.CANVAS_WIDTH;
    this.canvas.height = RENDERING.CANVAS_HEIGHT;
    this.trees = [];
    this.rain = [];
    this.time = 0;
    this.initPrecipitation();
  }

  initPrecipitation() {
    this.rain = new Array(BACKGROUND.RAIN_COUNT);
    for (let i = 0; i < BACKGROUND.RAIN_COUNT; i++) {
      this.rain[i] = {
        x: Math.random() * this.canvas.width,
        y: Math.random() * this.canvas.height,
        speed: BACKGROUND.RAIN_MIN_SPEED + Math.random() * (BACKGROUND.RAIN_MAX_SPEED - BACKGROUND.RAIN_MIN_SPEED),
        length: BACKGROUND.RAIN_MIN_LENGTH + Math.random() * (BACKGROUND.RAIN_MAX_LENGTH - BACKGROUND.RAIN_MIN_LENGTH),
        opacity: 0.1 + Math.random() * 0.4,
        parallax: 0.1 + Math.random() * 0.8
      };
    }
  }

  generate(levelWidth) {
    const rng = new SeededRandom(42);
    this.trees = [];
    
    // Define layers
    const layers = [
      { spacing: 250, speed: 0.2, color: '#1a2632', scale: 0.8, yOffset: 50 },
      { spacing: 180, speed: 0.5, color: '#243442', scale: 1.0, yOffset: 20 },
      { spacing: 140, speed: 0.8, color: '#2f4252', scale: 1.2, yOffset: -10 }
    ];

    layers.forEach((layer) => {
      // Use a jittered grid approach
      for (let xPos = 0; xPos < levelWidth; xPos += layer.spacing) {
        const x = xPos + rng.range(-layer.spacing * 0.3, layer.spacing * 0.3);
        
        const baseHeight = rng.range(300, 500) * layer.scale;
        const width = rng.range(70, 110) * layer.scale;
        
        this.trees.push({
          x: x,
          y: RENDERING.CANVAS_HEIGHT - layer.yOffset,
          width: width,
          height: baseHeight,
          color: layer.color,
          parallax: layer.speed,
          swayPhase: rng.range(-0.3, 0.3),
          swaySpeed: 1.2
        });
      }
    });
  }

  update(dt, timeScale) {
    const scaledDt = dt * timeScale;
    this.time += scaledDt;

    // Update rain positions
    const width = this.canvas.width;
    const height = this.canvas.height;
    
    for (let i = 0; i < this.rain.length; i++) {
      const drop = this.rain[i];
      drop.y += drop.speed * scaledDt;
      if (drop.y > height) {
        drop.y = -drop.length;
        drop.x = Math.random() * width;
      }
    }
  }

  render(camera) {
    // Clear with sky color
    this.ctx.fillStyle = '#090910';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    const time = this.time;
    const cameraX = camera.position.x;
    
    // Render trees
    for (let i = 0; i < this.trees.length; i++) {
      const tree = this.trees[i];
      const parallaxX = tree.x - (cameraX * tree.parallax);
      
      // Optimization: visible check
      if (parallaxX + tree.width < 0 || parallaxX - tree.width > this.canvas.width) continue;

      const spatialPhase = tree.x * 0.002;
      const sway = Math.sin(time * tree.swaySpeed + spatialPhase + tree.swayPhase) * 25 * (tree.height / 400);

      this.ctx.fillStyle = tree.color;
      this.ctx.beginPath();
      const halfWidth = tree.width / 2;
      this.ctx.moveTo(parallaxX - halfWidth, tree.y);
      this.ctx.lineTo(parallaxX + halfWidth, tree.y);
      this.ctx.lineTo(parallaxX + sway, tree.y - tree.height);
      this.ctx.closePath();
      this.ctx.fill();
    }

    this.renderPrecipitation(camera);
  }

  renderPrecipitation(camera) {
    this.ctx.strokeStyle = BACKGROUND.RAIN_COLOR;
    this.ctx.lineWidth = 1;
    this.ctx.beginPath(); // Batch all lines into one path command

    const camX = camera.position.x;
    const width = this.canvas.width;

    for (let i = 0; i < this.rain.length; i++) {
      const drop = this.rain[i];
      const camOffset = (camX * drop.parallax);
      let px = (drop.x - camOffset) % width;
      if (px < 0) px += width;

      this.ctx.moveTo(px, drop.y);
      this.ctx.lineTo(px, drop.y + drop.length);
    }
    
    this.ctx.stroke();
  }
}