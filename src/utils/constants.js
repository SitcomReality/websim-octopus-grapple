export const PHYSICS = {
  GRAVITY: 980,             // General world gravity (px/s^2)
  GROUND_FRICTION: 0.85,    // Lateral friction when on ground (0-1)
  AIR_FRICTION: 0.995,      // Drag when flying (0-1)
  TENTACLE_FRICTION: 0.998, // Drag when swinging (higher = less speed lost)
  GROUND_SCOOT_FORCE: 1000,  // Speed of movement on ground
  AIR_CONTROL_FORCE: 80,    // Maneuverability in mid-air
  JUMP_FORCE: 350,          // Strength of ground jump
  
  // SWING PHYSICS
  SWING_TORQUE: 22000,           // Power of lateral swinging via A/D keys (Increased for punchier control)
  SWING_TANGENTIAL_FORCE: 0.35,  // How much swing rotation "pushes" the fishbowl linearly
  SWING_STIFFNESS: 40.0,         // Increased for tauter, more responsive rope
  SWING_RADIAL_DAMPING: 1.5,     // High damping to eliminate bounce while maintaining responsiveness
  SWING_GRAVITY_TORQUE_SCALE: 7, // How much gravity affects the speed of the swing arc
  SWING_ANGULAR_FRICTION: 0.97,  // Air resistance specifically for the swinging arc motion
  SWING_MIN_LENGTH_CLAMP: 5,     // Minimum math distance to avoid gimbal lock/division errors
  MAX_SWING_ANGLE: Math.PI / 4,  // Clamped visual angle (mostly for logic constraints)

  // Settling damping: additional, tunable damping applied while swinging to bleed off residual energy
  // SMALL values produce gentle settling; larger values make the player come to rest faster.
  SWING_SETTLE_DAMPING: 8,       // Multiplier for angular damping (applied as angularVelocity -= angularVelocity * SWING_SETTLE_DAMPING * dt)
  SWING_RADIAL_SETTLE: 0.6,        // Multiplier for extra radial velocity damping when nearly settled
  SWING_ANGULAR_THRESHOLD: 0.6,    // Angular velocity below which extra settling logic engages
  SWING_RADIAL_THRESHOLD: 20       // Radial velocity below which extra settling logic engages
};

export const FISHBOWL = {
  RADIUS: 20,
  MASS: 1,
};

export const TENTACLE = {
  MAX_LENGTH: 600,        // Max distance you can fire the tentacle
  MIN_LENGTH: 10,         // Minimum you can contract the rope to
  SPEED: 2500,            // How fast the rope flies through the air
  CONTRACT_SPEED: 800,   // Speed of shortening rope with W (Increased for snappiness)
  EXTEND_SPEED: 500,     // Speed of lengthening rope with S (Increased for snappiness)
  SLIP_SPEED: 120,        // Slide speed on slippery terrain
  SPRING_CONSTANT: 0.1,   // Base elasticity (multiplied by stiffness in physics loop)
  DAMPING: 0.95,          // General internal damping for the tentacle entity
};

export const TIME_DILATION = {
  MIN_SCALE: 0.15, // Slowest time (bullet time)
  MAX_SCALE: 1.0,  // Normal time
  SPEED_THRESHOLD_MIN: 300, // Speed where dilation starts (lowered for easier testing)
  SPEED_THRESHOLD_MAX: 800, // Speed for full dilation
  ROTATION_MULTIPLIER: 2.5, // How much rotation affects speed calc
};

export const CONTROLS = {
  // Manual reticle local angle range is limited to 180 degrees on the side the player faces:
  // -PI/2 (straight up) .. +PI/2 (straight down) relative to the facing side.
  RETICLE_MIN_ANGLE: -Math.PI / 2,
  RETICLE_MAX_ANGLE: Math.PI / 2,
  RETICLE_ROTATION_SPEED: 6,
  RETICLE_DISTANCE: 100,
};

export const AIM = {
  SWING_RELEASE_CLAMP: 45 * Math.PI / 180, // Max angle from vertical (45 deg)
  GROUND_RESET_DELAY: 0.05, // Time stationary before manual aim returns
  STATIONARY_VELOCITY: 10,  // Velocity considered "stopped"
};

export const RENDERING = {
  CANVAS_WIDTH: 1200,
  CANVAS_HEIGHT: 1200,
  BACKGROUND_COLOR: 'transparent',
  TERRAIN_COLOR: '#444',
  TERRAIN_SLIPPERY_COLOR: '#668',
  TERRAIN_NON_ATTACHABLE_COLOR: '#666',
  FISHBOWL_COLOR: '#4a9eff',
  TENTACLE_COLOR: '#ff6b9d',
  RETICLE_COLOR: '#ffeb3b',
  START_COLOR: '#4f4',
  FINISH_COLOR: '#f44',
  FINISH_INACTIVE_COLOR: '#333',
  KEY_FRAGMENT_COLOR: '#ffd700',
  // Rope rendering polish
  TENTACLE_WIDTH: 5,
  TENTACLE_OUTLINE_COLOR: '#1b1020',
};

export const COLLISION = {
  TERRAIN_CELL_SIZE: 40,
  BOUNCE_DAMPING: 0.6,
  // Small outward offset applied to terrain collision edges to approximate rope/bowl thickness
  INFLATION_RADIUS: 6,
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

export const BACKGROUND = {
  RAIN_COUNT: 250,
  RAIN_COLOR: "rgba(214, 220, 230, 0.6)",
  RAIN_MIN_SPEED: 700,
  RAIN_MAX_SPEED: 1100,
  RAIN_MIN_LENGTH: 10,
  RAIN_MAX_LENGTH: 25,
};

export const DEBUG = {
  ROPE_SOLVER: true,          // Visualize rope solver geometry (rope path + nearby edges)
  ROPE_VERBOSE: true,        // Console-log detailed rope solver iterations when pivots change
  ROPE_COMPARE_CAPSULE: true,// Compare intersectSegment vs intersectCapsule inside solver
  DRAW_FORCES: true,         // Draw spring force, velocity, and surface normal vectors
};