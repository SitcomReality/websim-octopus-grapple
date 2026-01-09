export const PHYSICS = {
  GRAVITY: 980,
  GROUND_FRICTION: 0.85,
  AIR_FRICTION: 0.995,
  TENTACLE_FRICTION: 0.995,
  GROUND_SCOOT_FORCE: 400,
  AIR_CONTROL_FORCE: 80,
  JUMP_FORCE: 350,
  SWING_TORQUE: 70000,
  MAX_SWING_ANGLE: Math.PI / 4, // 45 degrees
};

export const FISHBOWL = {
  RADIUS: 20,
  MASS: 1,
};

export const TENTACLE = {
  MAX_LENGTH: 300,
  MIN_LENGTH: 30,
  SPEED: 800,
  CONTRACT_SPEED: 200,
  EXTEND_SPEED: 150,
  SLIP_SPEED: 80,
  SPRING_CONSTANT: 0.01,
  DAMPING: 0.97,
};

export const TIME_DILATION = {
  MIN_SCALE: 0.15, // Slowest time (bullet time)
  MAX_SCALE: 1.0,  // Normal time
  SPEED_THRESHOLD_MIN: 300, // Speed where dilation starts
  SPEED_THRESHOLD_MAX: 1000, // Speed for full dilation
  ROTATION_MULTIPLIER: 2.5, // How much rotation affects speed calc
};

export const CONTROLS = {
  RETICLE_MIN_ANGLE: -Math.PI / 2, // Straight up
  RETICLE_MAX_ANGLE: Math.PI / 2,  // Straight down
  RETICLE_ROTATION_SPEED: 3.0,
  RETICLE_DISTANCE: 50,
};

export const RENDERING = {
  CANVAS_WIDTH: 1200,
  CANVAS_HEIGHT: 800,
  BACKGROUND_COLOR: '#1a1a1a',
  TERRAIN_COLOR: '#444',
  TERRAIN_SLIPPERY_COLOR: '#668',
  TERRAIN_NON_ATTACHABLE_COLOR: '#666',
  FISHBOWL_COLOR: '#4a9eff',
  TENTACLE_COLOR: '#ff6b9d',
  RETICLE_COLOR: '#ffeb3b',
  START_COLOR: '#4f4',
  FINISH_COLOR: '#f44',
};

export const COLLISION = {
  TERRAIN_CELL_SIZE: 40,
  BOUNCE_DAMPING: 0.6,
};

export const TERRAIN_TYPES = {
  AIR: 0,
  SOLID: 1,
  SLIPPERY: 2,
  NON_ATTACHABLE: 3,
};

export const EDITOR = {
  GRID_OPACITY: 0.2,
  BRUSH_SIZE: 1,
};