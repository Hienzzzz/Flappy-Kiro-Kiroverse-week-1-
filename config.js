// config.js — All tunable game constants for Flappy Kiro
export const CONFIG = {
  // Canvas
  CANVAS_WIDTH: 480,
  CANVAS_HEIGHT: 640,
  GROUND_HEIGHT: 50,

  // Physics
  GRAVITY: 800,
  JUMP_VELOCITY: -300,
  TERMINAL_VELOCITY: 500,
  MOMENTUM_FACTOR: 0.8,

  // Ghosty
  SPRITE_WIDTH: 32,
  SPRITE_HEIGHT: 32,
  HITBOX_RADIUS: 12,

  // Obstacles
  BASE_SPEED: 120,
  MAX_SPEED: 250,
  SPEED_INCREMENT: 0.05,
  PIPES_PER_INCREMENT: 5,
  GAP_SIZE: 140,
  PIPE_WIDTH: 50,
  SPAWN_INTERVAL_MIN: 350,
  SPAWN_INTERVAL_MAX: 350,
  CLOUD_CHANCE: 0.3,
  CLOUD_SPEED_MIN: 0.6,
  CLOUD_SPEED_MAX: 1.4,
  CLOUD_ALPHA_MIN: 0.4,
  CLOUD_ALPHA_MAX: 0.7,

  // Collision & Invincibility
  INVINCIBILITY_DURATION: 1000,
  INVINCIBILITY_FLASH_INTERVAL: 100,
  TUMBLE_DURATION: 500,

  // Timing
  GAME_OVER_COOLDOWN: 500,
  DELTA_TIME_CAP: 50,

  // Screen Shake
  SHAKE_FRAMES_MIN: 5,
  SHAKE_FRAMES_MAX: 10,
  SHAKE_OFFSET_MAX: 3,

  // Particles
  PARTICLE_LIFETIME: 300,
  PARTICLE_MAX_COUNT: 50,

  // Score Popup
  POPUP_LIFETIME: 500,
  POPUP_VELOCITY_Y: -60,

  // Audio
  MUSIC_ENABLED_DEFAULT: false,

  // Background scenery
  BG_MOUNTAIN_COLOR_FAR: '#4A6741',
  BG_MOUNTAIN_COLOR_NEAR: '#3B5332',
  BG_MOUNTAIN_FAR_SPEED: 0.1,
  BG_MOUNTAIN_NEAR_SPEED: 0.25,
  
  // Decorative background clouds
  DECO_CLOUD_COUNT: 5,
  DECO_CLOUD_SPEED_MIN: 0.05,
  DECO_CLOUD_SPEED_MAX: 0.2,
  DECO_CLOUD_ALPHA_MIN: 0.3,
  DECO_CLOUD_ALPHA_MAX: 0.6,
  
  // Birds
  BIRD_POOL_SIZE: 5,
  BIRD_SPAWN_CHANCE: 0.02,
  BIRD_SPEED_MIN: 150,
  BIRD_SPEED_MAX: 250,
  BIRD_WIDTH: 20,
  BIRD_HEIGHT: 12,
  BIRD_WING_SPEED: 8,

  // Level System
  LEVEL_2_SCORE: 10,   // Birds start appearing
  LEVEL_3_SCORE: 20,   // Pipes start moving up/down
  PIPE_MOVE_SPEED: 40, // Vertical oscillation speed for moving pipes (px/s)
  PIPE_MOVE_RANGE: 30, // Max vertical displacement (px)

  // Death Animation
  ASCEND_DURATION: 2000,    // 2 seconds for the ascending animation
  HALO_RADIUS: 18,
  LIGHT_BEAM_WIDTH: 60,

  // Object Pools
  PIPE_POOL_SIZE: 10,
  CLOUD_POOL_SIZE: 5,
  PARTICLE_POOL_SIZE: 50,
};
