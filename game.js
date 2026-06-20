import { CONFIG } from './config.js';

// ============================================================
// UTILITY: Object Pool
// ============================================================

function createPool(factory, size) {
  const items = [];
  for (let i = 0; i < size; i++) {
    const obj = factory();
    obj.active = false;
    items.push(obj);
  }
  return {
    items,
    acquire() {
      for (const obj of items) {
        if (!obj.active) { obj.active = true; return obj; }
      }
      const obj = factory();
      obj.active = true;
      items.push(obj);
      return obj;
    },
    release(obj) { obj.active = false; },
    releaseAll() { for (const obj of items) obj.active = false; },
  };
}

// ============================================================
// GHOSTY: Physics, animation, collision
// ============================================================

const PLAYABLE_HEIGHT = CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT;

const ghostyState = {
  x: CONFIG.CANVAS_WIDTH * 0.2,
  y: PLAYABLE_HEIGHT / 2,
  prevY: PLAYABLE_HEIGHT / 2,
  velocity: 0,
  rotation: 0,
  invincibleUntil: null,
  animFrame: 'idle',
  flapElapsed: 0,
  isFlapping: false,
  ascendProgress: 0,
};

const PhysicsEngine = {
  applyGravity(ghosty, dt) {
    ghosty.prevY = ghosty.y;
    ghosty.velocity += CONFIG.GRAVITY * dt;
    ghosty.velocity = Math.min(ghosty.velocity, CONFIG.TERMINAL_VELOCITY);
    ghosty.y += ghosty.velocity * dt;
  },

  applyJump(ghosty) {
    ghosty.velocity = ghosty.velocity < 0
      ? CONFIG.JUMP_VELOCITY * CONFIG.MOMENTUM_FACTOR
      : CONFIG.JUMP_VELOCITY;
    ghosty.animFrame = 'flap';
    ghosty.isFlapping = true;
    ghosty.flapElapsed = 0;
  },

  reset(ghosty) {
    ghosty.x = CONFIG.CANVAS_WIDTH * 0.2;
    ghosty.y = PLAYABLE_HEIGHT / 2;
    ghosty.prevY = PLAYABLE_HEIGHT / 2;
    ghosty.velocity = 0;
    ghosty.rotation = 0;
    ghosty.invincibleUntil = null;
    ghosty.animFrame = 'idle';
    ghosty.isFlapping = false;
    ghosty.flapElapsed = 0;
    ghosty.ascendProgress = 0;
  },

  lerp(prevY, currentY, alpha) {
    return prevY + (currentY - prevY) * alpha;
  },

  updateAnimation(ghosty, dt) {
    if (!ghosty.isFlapping) return;
    ghosty.flapElapsed += dt * 1000;
    if (ghosty.flapElapsed >= 150) {
      ghosty.isFlapping = false;
      ghosty.animFrame = 'idle';
    }
  },
};

// ============================================================
// COLLISION DETECTOR: Circle vs Rectangle
// ============================================================

const collisionResult = { collided: false, reason: null };

const CollisionDetector = {
  circleRectOverlap(circle, rect) {
    const closestX = Math.max(rect.x, Math.min(circle.cx, rect.x + rect.width));
    const closestY = Math.max(rect.y, Math.min(circle.cy, rect.y + rect.height));
    const dx = circle.cx - closestX;
    const dy = circle.cy - closestY;
    return (dx * dx + dy * dy) <= (circle.radius * circle.radius);
  },

  checkBoundaries(ghosty) {
    const groundY = CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT;
    if (ghosty.y + CONFIG.HITBOX_RADIUS >= groundY) return 'ground';
    if (ghosty.y - CONFIG.HITBOX_RADIUS <= 0) return 'ceiling';
    return null;
  },

  checkCollision(ghosty, pipes, clouds, now) {
    collisionResult.collided = false;
    collisionResult.reason = null;

    // Fast path: invincibility
    if (ghosty.invincibleUntil && now < ghosty.invincibleUntil) {
      return collisionResult;
    }

    // Boundary check (cheapest)
    const boundary = this.checkBoundaries(ghosty);
    if (boundary) {
      collisionResult.collided = true;
      collisionResult.reason = boundary;
      return collisionResult;
    }

    // Circle for Ghosty
    const circle = { cx: ghosty.x, cy: ghosty.y, radius: CONFIG.HITBOX_RADIUS };

    // Check pipes
    for (const pipe of pipes) {
      if (!pipe.active) continue;
      // Early-out: skip distant pipes
      if (pipe.x > ghosty.x + 50 || pipe.x + pipe.width < ghosty.x - 50) continue;

      const offset = pipe.gapYOffset || 0;
      const effectiveGapY = pipe.gapY + offset;

      // Top pipe rect
      const topRect = { x: pipe.x, y: 0, width: pipe.width, height: effectiveGapY };
      if (this.circleRectOverlap(circle, topRect)) {
        collisionResult.collided = true;
        collisionResult.reason = 'pipe';
        return collisionResult;
      }

      // Bottom pipe rect
      const bottomY = effectiveGapY + pipe.gapHeight;
      const bottomRect = { x: pipe.x, y: bottomY, width: pipe.width, height: CONFIG.CANVAS_HEIGHT - bottomY };
      if (this.circleRectOverlap(circle, bottomRect)) {
        collisionResult.collided = true;
        collisionResult.reason = 'pipe';
        return collisionResult;
      }
    }

    // Clouds are purely decorative — no collision

    return collisionResult;
  },
};

// ============================================================
// OBSTACLE GENERATOR: Pipe pairs + clouds with pooling
// ============================================================

const pipePool = createPool(() => ({
  x: 0, gapY: 0, gapHeight: CONFIG.GAP_SIZE, width: CONFIG.PIPE_WIDTH,
  scored: false, hasCloud: false, active: false,
  gapYOffset: 0, movePhase: 0,
}), CONFIG.PIPE_POOL_SIZE);

const cloudPool = createPool(() => ({
  x: 0, y: 0, width: 30, height: 20,
  speed: 0, alpha: 0.5, active: false,
}), CONFIG.CLOUD_POOL_SIZE);

const ObstacleGenerator = {
  rightmostPipeX: 0,

  randomGapY() {
    const margin = 60;
    const minY = margin;
    const maxY = CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT - CONFIG.GAP_SIZE - margin;
    return minY + Math.random() * (maxY - minY);
  },

  spawnPipe(currentSpeed) {
    const pipe = pipePool.acquire();
    pipe.x = this.rightmostPipeX + CONFIG.SPAWN_INTERVAL_MIN;
    pipe.gapY = this.randomGapY();
    pipe.gapHeight = CONFIG.GAP_SIZE;
    pipe.width = CONFIG.PIPE_WIDTH;
    pipe.scored = false;
    pipe.hasCloud = Math.random() < CONFIG.CLOUD_CHANCE;
    pipe.gapYOffset = 0;
    pipe.movePhase = Math.random() * Math.PI * 2;
    this.rightmostPipeX = pipe.x;

    if (pipe.hasCloud) {
      this.spawnCloud(pipe, currentSpeed);
    }
  },

  spawnCloud(pipe, currentSpeed) {
    const cloud = cloudPool.acquire();
    cloud.width = 30 + Math.random() * 20;
    cloud.height = 15 + Math.random() * 15;
    cloud.x = pipe.x + Math.random() * (pipe.width - cloud.width);
    cloud.y = pipe.gapY + Math.random() * (CONFIG.GAP_SIZE - cloud.height);
    cloud.speed = currentSpeed * (CONFIG.CLOUD_SPEED_MIN + Math.random() * (CONFIG.CLOUD_SPEED_MAX - CONFIG.CLOUD_SPEED_MIN));
    cloud.alpha = CONFIG.CLOUD_ALPHA_MIN + Math.random() * (CONFIG.CLOUD_ALPHA_MAX - CONFIG.CLOUD_ALPHA_MIN);
  },

  update(dt, gameState) {
    const currentSpeed = gameState.currentSpeed;

    // Spawn new pipes when needed
    while (this.rightmostPipeX <= CONFIG.CANVAS_WIDTH + CONFIG.SPAWN_INTERVAL_MIN) {
      this.spawnPipe(currentSpeed);
    }

    // Move pipes
    for (const pipe of pipePool.items) {
      if (!pipe.active) continue;
      pipe.x -= currentSpeed * dt;
      if (pipe.x + pipe.width < 0) {
        pipePool.release(pipe);
      }
    }

    // Level 3: Moving pipes (oscillate up/down)
    if (ScoreManager.getCurrentScore() >= CONFIG.LEVEL_3_SCORE) {
      for (const pipe of pipePool.items) {
        if (!pipe.active) continue;
        if (pipe.movePhase === undefined) pipe.movePhase = Math.random() * Math.PI * 2;
        pipe.movePhase += CONFIG.PIPE_MOVE_SPEED * 0.05 * dt;
        pipe.gapYOffset = Math.sin(pipe.movePhase) * CONFIG.PIPE_MOVE_RANGE;
      }
    }

    // Move clouds
    for (const cloud of cloudPool.items) {
      if (!cloud.active) continue;
      cloud.x -= cloud.speed * dt;
      if (cloud.x + cloud.width < 0) {
        cloudPool.release(cloud);
      }
    }

    // Update rightmost tracking
    this.rightmostPipeX -= currentSpeed * dt;
  },

  getPipes() {
    return pipePool.items;
  },

  getClouds() {
    return cloudPool.items;
  },

  reset() {
    pipePool.releaseAll();
    cloudPool.releaseAll();
    this.rightmostPipeX = CONFIG.CANVAS_WIDTH;
  },

  onPipePassed(gameState) {
    gameState.pipesPassedTotal++;
    gameState.pipesPassedSinceLastIncrease++;
    if (gameState.pipesPassedSinceLastIncrease >= CONFIG.PIPES_PER_INCREMENT) {
      gameState.pipesPassedSinceLastIncrease = 0;
      gameState.currentSpeed = Math.min(
        gameState.currentSpeed + CONFIG.BASE_SPEED * CONFIG.SPEED_INCREMENT,
        CONFIG.MAX_SPEED
      );
    }
  },
};

// ============================================================
// SCORE MANAGER: Tracking, persistence, formatting
// ============================================================

const HIGH_SCORE_KEY = 'flappyKiroHighScore';

const ScoreManager = {
  currentScore: 0,
  highScore: 0,
  isNewHighScore: false,

  init() {
    this.highScore = this.loadHighScore();
    this.currentScore = 0;
    this.isNewHighScore = false;
  },

  loadHighScore() {
    try {
      const stored = localStorage.getItem(HIGH_SCORE_KEY);
      const parsed = parseInt(stored, 10);
      return Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
    } catch {
      return 0;
    }
  },

  increment() {
    this.currentScore++;
  },

  getCurrentScore() {
    return this.currentScore;
  },

  getHighScore() {
    return this.highScore;
  },

  checkAndUpdateHigh() {
    if (this.currentScore >= this.highScore) {
      this.highScore = this.currentScore;
      this.isNewHighScore = true;
      try {
        localStorage.setItem(HIGH_SCORE_KEY, this.highScore.toString());
      } catch {
        // silently ignore
      }
      return true;
    }
    this.isNewHighScore = false;
    return false;
  },

  formatScore() {
    return `Score: ${this.currentScore} | High: ${this.highScore}`;
  },

  reset() {
    this.currentScore = 0;
    this.isNewHighScore = false;
  },
};

// ============================================================
// AUDIO MANAGER: Sound effects + Web Audio chime
// ============================================================

const AudioManager = {
  jumpSound: null,
  gameOverSound: null,
  audioCtx: null,

  init() {
    this.jumpSound = new Audio('assets/jump.wav');
    this.gameOverSound = new Audio('assets/game_over.wav');
    // Pre-load
    this.jumpSound.load();
    this.gameOverSound.load();
  },

  ensureAudioContext() {
    if (!this.audioCtx) {
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    return this.audioCtx;
  },

  playJump() {
    if (!this.jumpSound) return;
    this.jumpSound.currentTime = 0;
    this.jumpSound.play().catch(() => {});
  },

  playGameOver() {
    if (!this.gameOverSound) return;
    this.gameOverSound.currentTime = 0;
    this.gameOverSound.play().catch(() => {});
  },

  playScoreChime() {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523, ctx.currentTime);
      osc.frequency.setValueAtTime(659, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.4, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.2);
    } catch {
      // silently ignore
    }
  },

  musicPlaying: false,
  musicSchedulerId: null,
  musicNodes: [],
  musicGainNode: null,

  // Pentatonic scale melody (C major pentatonic)
  MELODY_NOTES: [
    523.25, 659.25, 783.99, 880.00, 783.99, 659.25, 587.33, 523.25,
    587.33, 783.99, 880.00, 783.99, 659.25, 523.25, 587.33, 659.25,
  ],
  MELODY_NOTE_DURATION: 0.25, // 250ms per note (eighth notes at 120 BPM)

  playBackgroundMusic() {
    if (this.musicPlaying) return;
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      // Master gain for music
      this.musicGainNode = ctx.createGain();
      this.musicGainNode.gain.setValueAtTime(0.15, ctx.currentTime);
      this.musicGainNode.connect(ctx.destination);

      this.musicPlaying = true;
      this._scheduleMelodyLoop(ctx);
    } catch {
      // silently ignore
    }
  },

  _scheduleMelodyLoop(ctx) {
    if (!this.musicPlaying || !this.musicGainNode) return;

    const notes = this.MELODY_NOTES;
    const noteDuration = this.MELODY_NOTE_DURATION;
    const loopDuration = notes.length * noteDuration;
    const startTime = ctx.currentTime + 0.05;

    // Schedule one full loop of notes
    for (let i = 0; i < notes.length; i++) {
      const noteStart = startTime + i * noteDuration;
      const noteEnd = noteStart + noteDuration * 0.85; // slight gap between notes

      // Melody oscillator (square wave)
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(notes[i], noteStart);
      noteGain.gain.setValueAtTime(0.6, noteStart);
      noteGain.gain.exponentialRampToValueAtTime(0.001, noteEnd);
      osc.connect(noteGain);
      noteGain.connect(this.musicGainNode);
      osc.start(noteStart);
      osc.stop(noteEnd + 0.05);
      this.musicNodes.push(osc);

      // Bass note (triangle wave, one octave down, every other note)
      if (i % 4 === 0) {
        const bassOsc = ctx.createOscillator();
        const bassGain = ctx.createGain();
        bassOsc.type = 'triangle';
        bassOsc.frequency.setValueAtTime(notes[i] / 2, noteStart);
        bassGain.gain.setValueAtTime(0.4, noteStart);
        bassGain.gain.exponentialRampToValueAtTime(0.001, noteStart + noteDuration * 2);
        bassOsc.connect(bassGain);
        bassGain.connect(this.musicGainNode);
        bassOsc.start(noteStart);
        bassOsc.stop(noteStart + noteDuration * 2 + 0.05);
        this.musicNodes.push(bassOsc);
      }
    }

    // Schedule next loop
    const nextLoopDelay = loopDuration * 1000;
    this.musicSchedulerId = setTimeout(() => {
      // Clean up finished nodes
      this.musicNodes = [];
      this._scheduleMelodyLoop(ctx);
    }, nextLoopDelay);
  },

  stopBackgroundMusic() {
    if (!this.musicPlaying) return;
    try {
      if (this.musicSchedulerId) {
        clearTimeout(this.musicSchedulerId);
        this.musicSchedulerId = null;
      }
      for (const node of this.musicNodes) {
        try { node.stop(); node.disconnect(); } catch { /* already stopped */ }
      }
      this.musicNodes = [];
      if (this.musicGainNode) {
        this.musicGainNode.disconnect();
        this.musicGainNode = null;
      }
    } catch {
      // silently ignore
    }
    this.musicPlaying = false;
  },

  toggleMusic() {
    if (this.musicPlaying) {
      this.stopBackgroundMusic();
    } else {
      this.playBackgroundMusic();
    }
  },

  isMusicPlaying() {
    return this.musicPlaying;
  },
};

// ============================================================
// SCREEN SHAKE
// ============================================================

const screenShake = {
  framesRemaining: 0,
  offsetX: 0,
  offsetY: 0,
};

const ScreenShake = {
  trigger() {
    const frames = CONFIG.SHAKE_FRAMES_MIN +
      Math.floor(Math.random() * (CONFIG.SHAKE_FRAMES_MAX - CONFIG.SHAKE_FRAMES_MIN + 1));
    screenShake.framesRemaining = frames;
  },

  update() {
    if (screenShake.framesRemaining <= 0) {
      screenShake.offsetX = 0;
      screenShake.offsetY = 0;
      return;
    }
    screenShake.framesRemaining--;
    screenShake.offsetX = (Math.random() * 2 - 1) * CONFIG.SHAKE_OFFSET_MAX;
    screenShake.offsetY = (Math.random() * 2 - 1) * CONFIG.SHAKE_OFFSET_MAX;
  },

  getOffset() {
    return screenShake;
  },

  isActive() {
    return screenShake.framesRemaining > 0;
  },
};

// ============================================================
// PARTICLE EMITTER
// ============================================================

const particlePool = createPool(() => ({
  x: 0, y: 0, alpha: 0, lifetime: 0, active: false,
}), CONFIG.PARTICLE_POOL_SIZE);

const ParticleEmitter = {
  emit(ghosty) {
    if (particlePool.items.filter(p => p.active).length >= CONFIG.PARTICLE_MAX_COUNT) return;
    const p = particlePool.acquire();
    p.x = ghosty.x - 16;
    p.y = ghosty.y + (Math.random() - 0.5) * 8;
    p.alpha = 0.8;
    p.lifetime = 0;
  },

  update(dt) {
    const dtMs = dt * 1000;
    for (const p of particlePool.items) {
      if (!p.active) continue;
      p.lifetime += dtMs;
      p.alpha = 0.8 * (1 - p.lifetime / CONFIG.PARTICLE_LIFETIME);
      if (p.lifetime >= CONFIG.PARTICLE_LIFETIME) {
        particlePool.release(p);
      }
    }
  },

  getParticles() {
    return particlePool.items;
  },

  reset() {
    particlePool.releaseAll();
  },
};

// ============================================================
// SCORE POPUP MANAGER
// ============================================================

const popupPool = createPool(() => ({
  x: 0, y: 0, alpha: 0, lifetime: 0, active: false,
}), 10);

const ScorePopupManager = {
  spawn(x, y) {
    const popup = popupPool.acquire();
    popup.x = x;
    popup.y = y - 20;
    popup.alpha = 1.0;
    popup.lifetime = 0;
  },

  update(dt) {
    const dtMs = dt * 1000;
    for (const popup of popupPool.items) {
      if (!popup.active) continue;
      popup.lifetime += dtMs;
      popup.y += CONFIG.POPUP_VELOCITY_Y * dt;
      popup.alpha = 1 - popup.lifetime / CONFIG.POPUP_LIFETIME;
      if (popup.lifetime >= CONFIG.POPUP_LIFETIME) {
        popupPool.release(popup);
      }
    }
  },

  getPopups() {
    return popupPool.items;
  },

  reset() {
    popupPool.releaseAll();
  },
};

// ============================================================
// BACKGROUND SCENERY: Mountains + decorative clouds
// ============================================================

const BackgroundScenery = {
  // Mountain layers (procedural silhouettes)
  farMountainOffset: 0,
  nearMountainOffset: 0,
  
  // Decorative clouds (non-collidable, behind everything)
  decoClouds: [],
  
  init() {
    // Pre-populate decorative clouds
    this.decoClouds = [];
    for (let i = 0; i < CONFIG.DECO_CLOUD_COUNT; i++) {
      this.decoClouds.push({
        x: Math.random() * CONFIG.CANVAS_WIDTH,
        y: 30 + Math.random() * 150,
        width: 60 + Math.random() * 80,
        height: 20 + Math.random() * 20,
        speed: CONFIG.DECO_CLOUD_SPEED_MIN + Math.random() * (CONFIG.DECO_CLOUD_SPEED_MAX - CONFIG.DECO_CLOUD_SPEED_MIN),
        alpha: CONFIG.DECO_CLOUD_ALPHA_MIN + Math.random() * (CONFIG.DECO_CLOUD_ALPHA_MAX - CONFIG.DECO_CLOUD_ALPHA_MIN),
      });
    }
  },
  
  update(dt, currentSpeed) {
    // Scroll mountains
    this.farMountainOffset -= currentSpeed * CONFIG.BG_MOUNTAIN_FAR_SPEED * dt;
    this.nearMountainOffset -= currentSpeed * CONFIG.BG_MOUNTAIN_NEAR_SPEED * dt;
    
    // Wrap mountains
    if (this.farMountainOffset <= -CONFIG.CANVAS_WIDTH) this.farMountainOffset += CONFIG.CANVAS_WIDTH;
    if (this.nearMountainOffset <= -CONFIG.CANVAS_WIDTH) this.nearMountainOffset += CONFIG.CANVAS_WIDTH;
    
    // Scroll decorative clouds
    for (const cloud of this.decoClouds) {
      cloud.x -= currentSpeed * cloud.speed * dt;
      if (cloud.x + cloud.width < 0) {
        cloud.x = CONFIG.CANVAS_WIDTH + Math.random() * 50;
        cloud.y = 30 + Math.random() * 150;
        cloud.width = 60 + Math.random() * 80;
        cloud.height = 20 + Math.random() * 20;
      }
    }
  },
  
  drawMountains(ctx) {
    const groundY = CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT;
    const score = ScoreManager.getCurrentScore();
    
    if (score >= CONFIG.LEVEL_3_SCORE) {
      // Sunset theme: purple/grey misty mountains
      this._drawCartoonMountains(ctx, this.farMountainOffset, groundY, {
        baseColor: '#7A6B8A', snowColor: '#A090B0', shadowColor: '#5A4D6A',
        maxHeight: 180, peakCount: 6, snowLine: 0, alpha: 0.4,
      });
      this._drawCartoonMountains(ctx, this.nearMountainOffset, groundY, {
        baseColor: '#5A4565', snowColor: '#7A6080', shadowColor: '#3A2840',
        maxHeight: 120, peakCount: 4, snowLine: 0, alpha: 0.7,
      });
    } else if (score >= CONFIG.LEVEL_2_SCORE) {
      // Forest theme: bright green layered mountains
      this._drawCartoonMountains(ctx, this.farMountainOffset, groundY, {
        baseColor: '#2E8B57', snowColor: '#50C878', shadowColor: '#1E6B3E',
        maxHeight: 200, peakCount: 5, snowLine: 0.15, alpha: 0.5,
      });
      this._drawCartoonMountains(ctx, this.nearMountainOffset, groundY, {
        baseColor: '#1B5E3A', snowColor: '#3A8B5A', shadowColor: '#0E3A22',
        maxHeight: 130, peakCount: 4, snowLine: 0, alpha: 0.75,
      });
    } else {
      // Night theme: dark blue-green mountains
      this._drawCartoonMountains(ctx, this.farMountainOffset, groundY, {
        baseColor: '#1A4A5A', snowColor: '#2A6A7A', shadowColor: '#0D2A3A',
        maxHeight: 190, peakCount: 5, snowLine: 0, alpha: 0.5,
      });
      this._drawCartoonMountains(ctx, this.nearMountainOffset, groundY, {
        baseColor: '#0D2D3D', snowColor: '#1A4A5A', shadowColor: '#061A25',
        maxHeight: 120, peakCount: 4, snowLine: 0, alpha: 0.8,
      });
    }
  },
  
  _drawCartoonMountains(ctx, offset, groundY, opts) {
    const { baseColor, snowColor, shadowColor, maxHeight, peakCount, snowLine, alpha } = opts;
    const totalWidth = CONFIG.CANVAS_WIDTH;
    const segW = totalWidth / peakCount;
    
    ctx.globalAlpha = alpha;
    
    // Generate Mt. Fuji / Everest style peaks — wide bases, gentle concave slopes, rounded tops
    const peaks = [];
    for (let copy = 0; copy < 2; copy++) {
      for (let i = 0; i < peakCount; i++) {
        const seed = (i + copy * peakCount + 1) * 5.7;
        const h = 70 + Math.abs(Math.sin(seed)) * (maxHeight - 70);
        const x = offset + copy * totalWidth + i * segW + segW * 0.5;
        const baseW = segW * (0.8 + Math.abs(Math.cos(seed * 0.7)) * 0.4);
        peaks.push({ x, h, baseW });
      }
    }
    
    // Draw each mountain as a Fuji-like shape (wide base, concave slopes, rounded summit)
    ctx.fillStyle = baseColor;
    for (const peak of peaks) {
      const peakY = groundY - peak.h;
      const halfBase = peak.baseW;
      
      ctx.beginPath();
      ctx.moveTo(peak.x - halfBase, groundY);
      // Left slope — gentle concave curve (like Fuji's iconic slope)
      ctx.bezierCurveTo(
        peak.x - halfBase * 0.7, groundY - peak.h * 0.2,
        peak.x - halfBase * 0.25, peakY + peak.h * 0.08,
        peak.x - halfBase * 0.08, peakY + peak.h * 0.01
      );
      // Rounded summit (not pointed — wide and gentle)
      ctx.quadraticCurveTo(peak.x, peakY - peak.h * 0.02, peak.x + halfBase * 0.08, peakY + peak.h * 0.01);
      // Right slope — gentle concave curve
      ctx.bezierCurveTo(
        peak.x + halfBase * 0.25, peakY + peak.h * 0.08,
        peak.x + halfBase * 0.7, groundY - peak.h * 0.2,
        peak.x + halfBase, groundY
      );
      ctx.closePath();
      ctx.fill();
    }
    
    // Shadow on the right slope (atmospheric depth)
    ctx.fillStyle = shadowColor;
    for (const peak of peaks) {
      const peakY = groundY - peak.h;
      const halfBase = peak.baseW;
      
      ctx.beginPath();
      ctx.moveTo(peak.x + halfBase * 0.05, peakY + peak.h * 0.03);
      ctx.bezierCurveTo(
        peak.x + halfBase * 0.2, peakY + peak.h * 0.12,
        peak.x + halfBase * 0.5, groundY - peak.h * 0.3,
        peak.x + halfBase * 0.8, groundY
      );
      ctx.lineTo(peak.x + halfBase * 0.3, groundY);
      ctx.bezierCurveTo(
        peak.x + halfBase * 0.2, groundY - peak.h * 0.3,
        peak.x + halfBase * 0.1, peakY + peak.h * 0.2,
        peak.x + halfBase * 0.05, peakY + peak.h * 0.03
      );
      ctx.closePath();
      ctx.fill();
    }
    
    // Snow caps — iconic Fuji-style white crown
    if (snowLine > 0) {
      ctx.fillStyle = snowColor;
      for (const peak of peaks) {
        const peakY = groundY - peak.h;
        const halfBase = peak.baseW;
        const snowH = peak.h * snowLine;
        const snowW = halfBase * (0.2 + snowLine * 0.3);
        
        ctx.beginPath();
        ctx.moveTo(peak.x - snowW, peakY + snowH);
        // Left side of snow cap following mountain contour
        ctx.bezierCurveTo(
          peak.x - snowW * 0.6, peakY + snowH * 0.3,
          peak.x - snowW * 0.2, peakY + peak.h * 0.01,
          peak.x - halfBase * 0.08, peakY + peak.h * 0.01
        );
        // Summit
        ctx.quadraticCurveTo(peak.x, peakY - peak.h * 0.02, peak.x + halfBase * 0.08, peakY + peak.h * 0.01);
        // Right side
        ctx.bezierCurveTo(
          peak.x + snowW * 0.2, peakY + peak.h * 0.01,
          peak.x + snowW * 0.6, peakY + snowH * 0.3,
          peak.x + snowW, peakY + snowH
        );
        // Irregular snow line bottom (natural melting edge)
        ctx.quadraticCurveTo(peak.x + snowW * 0.5, peakY + snowH * 1.15, peak.x + snowW * 0.15, peakY + snowH * 0.95);
        ctx.quadraticCurveTo(peak.x, peakY + snowH * 1.2, peak.x - snowW * 0.15, peakY + snowH * 0.95);
        ctx.quadraticCurveTo(peak.x - snowW * 0.5, peakY + snowH * 1.15, peak.x - snowW, peakY + snowH);
        ctx.closePath();
        ctx.fill();
      }
    }
    
    ctx.globalAlpha = 1.0;
  },
  
  drawDecoClouds(ctx) {
    for (const cloud of this.decoClouds) {
      ctx.globalAlpha = cloud.alpha;
      ctx.fillStyle = '#FFFFFF';
      
      // Draw a puffy cartoon cloud using multiple circles
      const cx = cloud.x + cloud.width / 2;
      const cy = cloud.y + cloud.height / 2;
      const r = cloud.height / 2;
      
      ctx.beginPath();
      // Main body
      ctx.arc(cx, cy, r * 1.2, 0, Math.PI * 2);
      ctx.fill();
      // Left puff
      ctx.beginPath();
      ctx.arc(cx - r * 1.0, cy + r * 0.2, r * 0.8, 0, Math.PI * 2);
      ctx.fill();
      // Right puff
      ctx.beginPath();
      ctx.arc(cx + r * 1.0, cy + r * 0.2, r * 0.9, 0, Math.PI * 2);
      ctx.fill();
      // Top puff
      ctx.beginPath();
      ctx.arc(cx + r * 0.3, cy - r * 0.5, r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;
  },
  
  reset() {
    this.farMountainOffset = 0;
    this.nearMountainOffset = 0;
    this.init();
  },
};

// ============================================================
// BIRDS: Flying obstacles that trigger game over
// ============================================================

const birdPool = createPool(() => ({
  x: 0, y: 0, wingPhase: 0, speed: 0, active: false,
}), CONFIG.BIRD_POOL_SIZE);

const BirdManager = {
  spawnTimer: 0,
  
  update(dt, gameState) {
    // Spawn birds randomly (only at Level 2+)
    if (ScoreManager.getCurrentScore() >= CONFIG.LEVEL_2_SCORE && Math.random() < CONFIG.BIRD_SPAWN_CHANCE) {
      const bird = birdPool.acquire();
      bird.x = CONFIG.CANVAS_WIDTH + 20;
      bird.y = 50 + Math.random() * (CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT - 120);
      bird.speed = CONFIG.BIRD_SPEED_MIN + Math.random() * (CONFIG.BIRD_SPEED_MAX - CONFIG.BIRD_SPEED_MIN);
      bird.wingPhase = Math.random() * Math.PI * 2;
    }
    
    // Move birds (they fly from right to left, opposite to pipes)
    for (const bird of birdPool.items) {
      if (!bird.active) continue;
      bird.x -= bird.speed * dt;
      bird.wingPhase += CONFIG.BIRD_WING_SPEED * dt;
      // Also bob slightly up/down
      bird.y += Math.sin(bird.wingPhase * 2) * 30 * dt;
      
      if (bird.x + CONFIG.BIRD_WIDTH < 0) {
        birdPool.release(bird);
      }
    }
  },
  
  getBirds() {
    return birdPool.items;
  },
  
  checkCollision(ghosty) {
    // Respect invincibility
    if (ghosty.invincibleUntil && Date.now() < ghosty.invincibleUntil) return false;
    
    const circle = { cx: ghosty.x, cy: ghosty.y, radius: CONFIG.HITBOX_RADIUS };
    for (const bird of birdPool.items) {
      if (!bird.active) continue;
      const birdRect = { x: bird.x, y: bird.y, width: CONFIG.BIRD_WIDTH, height: CONFIG.BIRD_HEIGHT };
      if (CollisionDetector.circleRectOverlap(circle, birdRect)) {
        return true;
      }
    }
    return false;
  },
  
  reset() {
    birdPool.releaseAll();
  },
};

// ============================================================
// RENDERER: Batched drawing, z-order, effects
// ============================================================

let ghostySprite = null;

const Renderer = {
  drawBackground(ctx) {
    const score = ScoreManager.getCurrentScore();
    if (score >= CONFIG.LEVEL_3_SCORE) {
      this._drawThemeSunset(ctx);
    } else if (score >= CONFIG.LEVEL_2_SCORE) {
      this._drawThemeForest(ctx);
    } else {
      this._drawThemeNight(ctx);
    }
  },

  _drawThemeNight(ctx) {
    // Dark navy gradient sky
    const grad = ctx.createLinearGradient(0, 0, 0, CONFIG.CANVAS_HEIGHT);
    grad.addColorStop(0, '#0D1B2A');    // very dark navy top
    grad.addColorStop(0.4, '#1B3A4B');  // dark teal
    grad.addColorStop(0.7, '#2D5A4A');  // dark green-teal
    grad.addColorStop(1, '#1A3330');    // darkest green at bottom
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);
    
    // Moon glow (upper right area)
    const moonX = CONFIG.CANVAS_WIDTH * 0.7;
    const moonY = CONFIG.CANVAS_HEIGHT * 0.15;
    const moonGrad = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, 60);
    moonGrad.addColorStop(0, 'rgba(220, 255, 220, 0.8)');
    moonGrad.addColorStop(0.3, 'rgba(180, 255, 180, 0.3)');
    moonGrad.addColorStop(1, 'rgba(100, 200, 100, 0)');
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 60, 0, Math.PI * 2);
    ctx.fill();
    // Moon circle
    ctx.fillStyle = 'rgba(230, 255, 230, 0.9)';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 15, 0, Math.PI * 2);
    ctx.fill();
  },

  _drawThemeForest(ctx) {
    // Bright teal/green gradient sky
    const grad = ctx.createLinearGradient(0, 0, 0, CONFIG.CANVAS_HEIGHT);
    grad.addColorStop(0, '#1A8A6E');    // teal top
    grad.addColorStop(0.3, '#2DB88A');  // bright green-teal
    grad.addColorStop(0.6, '#4DD4A0');  // lighter green
    grad.addColorStop(0.8, '#7AE8A8');  // light green
    grad.addColorStop(1, '#3DA060');    // medium green at bottom
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);
    
    // Large bright moon
    const moonX = CONFIG.CANVAS_WIDTH * 0.65;
    const moonY = CONFIG.CANVAS_HEIGHT * 0.2;
    const moonGrad = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, 50);
    moonGrad.addColorStop(0, 'rgba(255, 255, 240, 0.9)');
    moonGrad.addColorStop(0.4, 'rgba(255, 255, 200, 0.4)');
    moonGrad.addColorStop(1, 'rgba(200, 255, 200, 0)');
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 50, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 230, 0.95)';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 20, 0, Math.PI * 2);
    ctx.fill();
  },

  _drawThemeSunset(ctx) {
    // Purple/orange/pink sunset gradient
    const grad = ctx.createLinearGradient(0, 0, 0, CONFIG.CANVAS_HEIGHT);
    grad.addColorStop(0, '#8B6BAE');    // purple at top
    grad.addColorStop(0.25, '#A87CB5'); // lighter purple
    grad.addColorStop(0.5, '#C9A0B8'); // pink/mauve
    grad.addColorStop(0.7, '#E8B89D'); // peach
    grad.addColorStop(0.9, '#F0A070'); // warm orange
    grad.addColorStop(1, '#D4845A');   // deeper orange at bottom
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);
    
    // Soft haze/mist in middle
    ctx.fillStyle = 'rgba(200, 180, 220, 0.15)';
    ctx.fillRect(0, CONFIG.CANVAS_HEIGHT * 0.4, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT * 0.3);
  },

  drawPipes(ctx, pipes) {
    for (const pipe of pipes) {
      if (!pipe.active) continue;
      const offset = pipe.gapYOffset || 0;
      const gapY = pipe.gapY + offset;
      const gapHeight = pipe.gapHeight;
      const x = pipe.x;
      const w = pipe.width;
      const capWidth = w + 10;
      const capHeight = 20;
      const capX = x - 5;
      
      // --- Top pipe ---
      // Body
      ctx.fillStyle = '#2ECC40';
      ctx.fillRect(x, 0, w, gapY - capHeight);
      // Body shading (darker left edge)
      ctx.fillStyle = '#27AE36';
      ctx.fillRect(x, 0, 6, gapY - capHeight);
      // Body highlight (lighter right area)
      ctx.fillStyle = '#55E06B';
      ctx.fillRect(x + w - 8, 0, 5, gapY - capHeight);
      // Cap
      ctx.fillStyle = '#2ECC40';
      ctx.fillRect(capX, gapY - capHeight, capWidth, capHeight);
      // Cap border
      ctx.strokeStyle = '#1B8C2E';
      ctx.lineWidth = 2;
      ctx.strokeRect(capX, gapY - capHeight, capWidth, capHeight);
      // Cap highlight
      ctx.fillStyle = '#55E06B';
      ctx.fillRect(capX + 3, gapY - capHeight + 3, 6, capHeight - 6);
      
      // --- Bottom pipe ---
      const bottomY = gapY + gapHeight;
      const bottomPipeHeight = CONFIG.CANVAS_HEIGHT - bottomY;
      // Body
      ctx.fillStyle = '#2ECC40';
      ctx.fillRect(x, bottomY + capHeight, w, bottomPipeHeight - capHeight);
      // Body shading
      ctx.fillStyle = '#27AE36';
      ctx.fillRect(x, bottomY + capHeight, 6, bottomPipeHeight - capHeight);
      // Body highlight
      ctx.fillStyle = '#55E06B';
      ctx.fillRect(x + w - 8, bottomY + capHeight, 5, bottomPipeHeight - capHeight);
      // Cap
      ctx.fillStyle = '#2ECC40';
      ctx.fillRect(capX, bottomY, capWidth, capHeight);
      // Cap border
      ctx.strokeStyle = '#1B8C2E';
      ctx.lineWidth = 2;
      ctx.strokeRect(capX, bottomY, capWidth, capHeight);
      // Cap highlight
      ctx.fillStyle = '#55E06B';
      ctx.fillRect(capX + 3, bottomY + 3, 6, capHeight - 6);
    }
  },

  drawClouds(ctx, clouds) {
    ctx.fillStyle = '#FFFFFF';
    for (const cloud of clouds) {
      if (!cloud.active) continue;
      ctx.globalAlpha = cloud.alpha;
      ctx.fillRect(cloud.x, cloud.y, cloud.width, cloud.height);
    }
    ctx.globalAlpha = 1.0;
  },

  drawBirds(ctx, birds) {
    for (const bird of birds) {
      if (!bird.active) continue;
      const wingAngle = Math.sin(bird.wingPhase) * 0.6;
      const cx = bird.x + CONFIG.BIRD_WIDTH / 2;
      const cy = bird.y + CONFIG.BIRD_HEIGHT / 2;
      
      ctx.save();
      ctx.translate(cx, cy);
      // Flip horizontally — bird faces LEFT (direction of travel)
      ctx.scale(-1, 1);
      
      // Tail feathers (now trails behind on the right after flip)
      ctx.fillStyle = '#3D2A1A';
      ctx.beginPath();
      ctx.moveTo(-CONFIG.BIRD_WIDTH / 2 - 2, 0);
      ctx.lineTo(-CONFIG.BIRD_WIDTH / 2 - 12, -4);
      ctx.lineTo(-CONFIG.BIRD_WIDTH / 2 - 9, 0);
      ctx.lineTo(-CONFIG.BIRD_WIDTH / 2 - 12, 4);
      ctx.lineTo(-CONFIG.BIRD_WIDTH / 2 - 2, 2);
      ctx.closePath();
      ctx.fill();
      
      // Body (elongated oval)
      ctx.fillStyle = '#5C3D2E';
      ctx.beginPath();
      ctx.ellipse(0, 0, CONFIG.BIRD_WIDTH / 2, CONFIG.BIRD_HEIGHT / 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      
      // Belly (lighter underside)
      ctx.fillStyle = '#A0816E';
      ctx.beginPath();
      ctx.ellipse(0, 2, CONFIG.BIRD_WIDTH / 3, CONFIG.BIRD_HEIGHT / 4, 0, 0, Math.PI * 2);
      ctx.fill();
      
      // Wings (animated flapping)
      ctx.fillStyle = '#4A3020';
      ctx.save();
      ctx.rotate(wingAngle);
      ctx.beginPath();
      ctx.ellipse(0, -CONFIG.BIRD_HEIGHT / 2 - 1, CONFIG.BIRD_WIDTH / 2.2, 7, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      
      // Head
      ctx.fillStyle = '#4A3525';
      ctx.beginPath();
      ctx.arc(CONFIG.BIRD_WIDTH / 2 - 2, -2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      
      // Eye (white with pupil)
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(CONFIG.BIRD_WIDTH / 2 + 1, -3, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111111';
      ctx.beginPath();
      ctx.arc(CONFIG.BIRD_WIDTH / 2 + 1.5, -3, 1.3, 0, Math.PI * 2);
      ctx.fill();
      
      // Beak (pointed, facing forward)
      ctx.fillStyle = '#FF8C00';
      ctx.beginPath();
      ctx.moveTo(CONFIG.BIRD_WIDTH / 2 + 5, -2);
      ctx.lineTo(CONFIG.BIRD_WIDTH / 2 + 12, 0);
      ctx.lineTo(CONFIG.BIRD_WIDTH / 2 + 5, 2);
      ctx.closePath();
      ctx.fill();
      
      ctx.restore();
    }
  },

  drawParticles(ctx, particles) {
    ctx.fillStyle = '#FFFFFF';
    for (const p of particles) {
      if (!p.active) continue;
      ctx.globalAlpha = p.alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;
  },

  drawGround(ctx) {
    const groundY = CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT;
    const score = ScoreManager.getCurrentScore();
    let topColor, bottomColor, lineColor;
    
    if (score >= CONFIG.LEVEL_3_SCORE) {
      topColor = '#3A2540'; bottomColor = '#2A1530'; lineColor = '#5A3560';
    } else if (score >= CONFIG.LEVEL_2_SCORE) {
      topColor = '#1E5030'; bottomColor = '#0E3018'; lineColor = '#3A8050';
    } else {
      topColor = '#0D2520'; bottomColor = '#061510'; lineColor = '#1A4A3A';
    }
    
    const gradient = ctx.createLinearGradient(0, groundY, 0, CONFIG.CANVAS_HEIGHT);
    gradient.addColorStop(0, topColor);
    gradient.addColorStop(1, bottomColor);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, groundY, CONFIG.CANVAS_WIDTH, CONFIG.GROUND_HEIGHT);
    ctx.fillStyle = lineColor;
    ctx.fillRect(0, groundY, CONFIG.CANVAS_WIDTH, 3);
  },

  drawGhosty(ctx, ghosty, now) {
    // Don't draw Ghosty during gameover (ascending animation takes over)
    if (gameState.state === 'gameover') return;
    
    // Invincibility flash
    if (ghosty.invincibleUntil && now < ghosty.invincibleUntil) {
      const elapsed = now - (ghosty.invincibleUntil - CONFIG.INVINCIBILITY_DURATION);
      const visible = Math.floor(elapsed / CONFIG.INVINCIBILITY_FLASH_INTERVAL) % 2 === 0;
      if (!visible) return;
    }

    // Fade out during dying state
    let dyingAlpha = 1.0;
    if (gameState.state === 'dying' && gameState.dyingTimestamp) {
      const elapsed = Date.now() - gameState.dyingTimestamp;
      dyingAlpha = Math.max(0, 1 - elapsed / CONFIG.TUMBLE_DURATION);
    }

    const renderY = ghosty.y;

    ctx.globalAlpha = dyingAlpha;
    if (ghosty.rotation !== 0) {
      ctx.save();
      ctx.translate(ghosty.x, renderY);
      ctx.rotate(ghosty.rotation);
      if (ghostySprite) {
        ctx.drawImage(ghostySprite, -16, -16, 32, 32);
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, 0, CONFIG.HITBOX_RADIUS, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else {
      if (ghostySprite) {
        ctx.drawImage(ghostySprite, ghosty.x - 16, renderY - 16, 32, 32);
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ghosty.x, renderY, CONFIG.HITBOX_RADIUS, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1.0;
  },

  drawScorePopups(ctx, popups) {
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    for (const popup of popups) {
      if (!popup.active) continue;
      ctx.globalAlpha = popup.alpha;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('+1', popup.x, popup.y);
    }
    ctx.globalAlpha = 1.0;
  },

  drawAscendAnimation(ctx, ghosty) {
    if (!ghosty.ascendProgress || ghosty.ascendProgress <= 0) return;
    
    const progress = ghosty.ascendProgress;
    const centerX = CONFIG.CANVAS_WIDTH / 2;
    const startY = 155;
    const endY = -50;
    const renderY = startY + (endY - startY) * progress;
    const now = Date.now();
    
    // === CINEMATIC NIGHTTIME ATMOSPHERE ===
    const darkAlpha = Math.min(progress * 0.4, 0.25);
    ctx.fillStyle = `rgba(5, 5, 20, ${darkAlpha})`;
    ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);
    
    // === ATMOSPHERIC FOG at ground level ===
    const fogAlpha = 0.12 + 0.05 * Math.sin(now / 800);
    const fogGrad = ctx.createLinearGradient(0, startY - 20, 0, startY + 60);
    fogGrad.addColorStop(0, `rgba(180, 160, 140, 0)`);
    fogGrad.addColorStop(0.4, `rgba(180, 170, 150, ${fogAlpha})`);
    fogGrad.addColorStop(1, `rgba(150, 140, 120, ${fogAlpha * 0.5})`);
    ctx.fillStyle = fogGrad;
    ctx.fillRect(centerX - 120, startY - 20, 240, 80);
    
    // === VOLUMETRIC LIGHT BEAM ===
    const beamIntensity = 0.7 * (1 - progress * 0.3);
    const pulse = 0.85 + 0.15 * Math.sin(now / 180);
    const breathe = 0.9 + 0.1 * Math.sin(now / 400);
    const narrowTop = 3;
    const wideBottom = 90;
    
    // Layer 1: Widest atmospheric scatter
    const scatterGrad = ctx.createLinearGradient(centerX, -10, centerX, startY + 60);
    scatterGrad.addColorStop(0, `rgba(255, 235, 160, ${beamIntensity * 0.08 * pulse})`);
    scatterGrad.addColorStop(0.3, `rgba(255, 220, 120, ${beamIntensity * 0.12 * pulse})`);
    scatterGrad.addColorStop(0.7, `rgba(255, 200, 80, ${beamIntensity * 0.08})`);
    scatterGrad.addColorStop(1, `rgba(255, 180, 50, ${beamIntensity * 0.03})`);
    ctx.fillStyle = scatterGrad;
    ctx.beginPath();
    ctx.moveTo(centerX - narrowTop - 25, -10);
    ctx.lineTo(centerX + narrowTop + 25, -10);
    ctx.lineTo(centerX + wideBottom + 40, startY + 60);
    ctx.lineTo(centerX - wideBottom - 40, startY + 60);
    ctx.closePath();
    ctx.fill();
    
    // Layer 2: Outer warm glow
    const outerGrad = ctx.createLinearGradient(centerX, 0, centerX, startY + 45);
    outerGrad.addColorStop(0, `rgba(255, 240, 180, ${beamIntensity * 0.25 * pulse})`);
    outerGrad.addColorStop(0.3, `rgba(255, 225, 130, ${beamIntensity * 0.3 * breathe})`);
    outerGrad.addColorStop(0.6, `rgba(255, 200, 80, ${beamIntensity * 0.2})`);
    outerGrad.addColorStop(1, `rgba(255, 180, 40, ${beamIntensity * 0.08})`);
    ctx.fillStyle = outerGrad;
    ctx.beginPath();
    ctx.moveTo(centerX - narrowTop - 12, 0);
    ctx.lineTo(centerX + narrowTop + 12, 0);
    ctx.lineTo(centerX + wideBottom + 15, startY + 45);
    ctx.lineTo(centerX - wideBottom - 15, startY + 45);
    ctx.closePath();
    ctx.fill();
    
    // Layer 3: Bright golden core
    const coreGrad = ctx.createLinearGradient(centerX, 0, centerX, startY + 35);
    coreGrad.addColorStop(0, `rgba(255, 250, 220, ${beamIntensity * 0.9 * pulse})`);
    coreGrad.addColorStop(0.2, `rgba(255, 245, 180, ${beamIntensity * 0.7 * breathe})`);
    coreGrad.addColorStop(0.5, `rgba(255, 230, 120, ${beamIntensity * 0.5})`);
    coreGrad.addColorStop(0.8, `rgba(255, 210, 70, ${beamIntensity * 0.3})`);
    coreGrad.addColorStop(1, `rgba(255, 190, 40, ${beamIntensity * 0.1})`);
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.moveTo(centerX - narrowTop, 0);
    ctx.lineTo(centerX + narrowTop, 0);
    ctx.lineTo(centerX + wideBottom * 0.7, startY + 35);
    ctx.lineTo(centerX - wideBottom * 0.7, startY + 35);
    ctx.closePath();
    ctx.fill();
    
    // Layer 4: Hot center line
    ctx.fillStyle = `rgba(255, 255, 240, ${beamIntensity * 0.4 * pulse})`;
    ctx.beginPath();
    ctx.moveTo(centerX - 1, 0);
    ctx.lineTo(centerX + 1, 0);
    ctx.lineTo(centerX + 15, startY + 20);
    ctx.lineTo(centerX - 15, startY + 20);
    ctx.closePath();
    ctx.fill();
    
    // === DUST PARTICLES floating in light ===
    for (let i = 0; i < 20; i++) {
      const t = (now / 3000 + i * 0.15) % 1;
      const dustX = centerX + Math.sin(now / 1200 + i * 2.3) * (30 + i * 3);
      const dustY = startY * (1 - t) + t * 10;
      const dustSize = 1 + Math.sin(i * 1.7) * 0.8;
      const dustAlpha = beamIntensity * (0.2 + 0.2 * Math.sin(now / 400 + i)) * Math.max(0, 1 - Math.abs(dustX - centerX) / 100);
      if (dustAlpha > 0.01) {
        ctx.globalAlpha = dustAlpha;
        ctx.fillStyle = '#FFF8DC';
        ctx.beginPath();
        ctx.arc(dustX, dustY, dustSize, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1.0;
    
    // === RADIAL GLOW at center ground ===
    const glowRadius = 50 + 10 * Math.sin(now / 300);
    const radGlow = ctx.createRadialGradient(centerX, startY + 10, 0, centerX, startY + 10, glowRadius);
    radGlow.addColorStop(0, `rgba(255, 240, 160, ${beamIntensity * 0.3 * pulse})`);
    radGlow.addColorStop(0.4, `rgba(255, 220, 100, ${beamIntensity * 0.15})`);
    radGlow.addColorStop(1, `rgba(255, 200, 50, 0)`);
    ctx.fillStyle = radGlow;
    ctx.beginPath();
    ctx.arc(centerX, startY + 10, glowRadius, 0, Math.PI * 2);
    ctx.fill();
    
    // === HALO ===
    const haloAlpha = Math.min(progress * 2.5, 0.9);
    ctx.strokeStyle = `rgba(255, 215, 0, ${haloAlpha})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(centerX, renderY - 24, CONFIG.HALO_RADIUS, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 240, 120, ${haloAlpha * 0.4})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(centerX, renderY - 24, CONFIG.HALO_RADIUS + 3, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    
    // === ANGEL WINGS ===
    if (progress > 0.1) {
      const wingAlpha = Math.min((progress - 0.1) * 2.5, 0.8);
      const wingScale = 0.5 + progress * 0.5;
      const wingFlap = Math.sin(now / 200) * 0.15;
      ctx.globalAlpha = wingAlpha;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.ellipse(centerX - 22 * wingScale, renderY - 2, 13 * wingScale, 7 * wingScale, -0.3 + wingFlap, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(centerX + 22 * wingScale, renderY - 2, 13 * wingScale, 7 * wingScale, 0.3 - wingFlap, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1.0;
    }
    
    // === GRAVEYARD SCENE ===
    const graveY = 185;
    const graveAlpha = Math.min(progress * 3, 0.9);
    ctx.globalAlpha = graveAlpha;
    
    ctx.fillStyle = '#2A1E14';
    ctx.beginPath();
    ctx.ellipse(centerX, graveY + 12, 32, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = '#5A5A6A';
    ctx.beginPath();
    ctx.moveTo(centerX - 13, graveY + 8);
    ctx.lineTo(centerX - 13, graveY - 16);
    ctx.quadraticCurveTo(centerX - 13, graveY - 27, centerX, graveY - 30);
    ctx.quadraticCurveTo(centerX + 13, graveY - 27, centerX + 13, graveY - 16);
    ctx.lineTo(centerX + 13, graveY + 8);
    ctx.closePath();
    ctx.fill();
    
    ctx.fillStyle = '#7A7A8A';
    ctx.beginPath();
    ctx.moveTo(centerX - 13, graveY + 8);
    ctx.lineTo(centerX - 13, graveY - 16);
    ctx.quadraticCurveTo(centerX - 13, graveY - 27, centerX - 2, graveY - 29);
    ctx.lineTo(centerX - 8, graveY + 8);
    ctx.closePath();
    ctx.fill();
    
    ctx.fillStyle = '#C8C8D0';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RIP', centerX, graveY - 12);
    ctx.font = '6px sans-serif';
    ctx.fillText('KIRO', centerX, graveY - 2);
    
    ctx.strokeStyle = '#8A8A9A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(centerX, graveY - 30);
    ctx.lineTo(centerX, graveY - 39);
    ctx.moveTo(centerX - 5, graveY - 35);
    ctx.lineTo(centerX + 5, graveY - 35);
    ctx.stroke();
    
    ctx.fillStyle = '#E85A7A';
    ctx.beginPath();
    ctx.arc(centerX - 20, graveY + 4, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(centerX - 16, graveY + 1, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3D8B50';
    ctx.fillRect(centerX - 20, graveY + 5, 1, 9);
    ctx.fillRect(centerX - 16, graveY + 2, 1, 11);
    
    ctx.globalAlpha = 1.0;
    
    // === KIRO ASCENDING ===
    const ghostAlpha = 1 - progress * 0.25;
    ctx.globalAlpha = ghostAlpha;
    if (ghostySprite) {
      ctx.drawImage(ghostySprite, centerX - 16, renderY - 16, 32, 32);
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(centerX, renderY, CONFIG.HITBOX_RADIUS, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;
  },

  drawScore(ctx) {
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(
      ScoreManager.formatScore(),
      CONFIG.CANVAS_WIDTH / 2,
      CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT / 2 + 5
    );
  },

  drawMenu(ctx) {
    ctx.font = 'bold 36px sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText('FLAPPY KIRO', CONFIG.CANVAS_WIDTH / 2, 180);

    ctx.font = '18px sans-serif';
    ctx.fillText(`High Score: ${ScoreManager.getHighScore()}`, CONFIG.CANVAS_WIDTH / 2, 360);

    const pulseAlpha = 0.5 + 0.5 * Math.sin(Date.now() / 500 * Math.PI);
    ctx.globalAlpha = pulseAlpha;
    ctx.font = '16px sans-serif';
    ctx.fillText('Press to Start', CONFIG.CANVAS_WIDTH / 2, 420);
    ctx.globalAlpha = 1.0;
  },

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);
    ctx.font = 'bold 32px sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', CONFIG.CANVAS_WIDTH / 2, 280);
    ctx.font = '14px sans-serif';
    ctx.fillText('Press Esc to Resume', CONFIG.CANVAS_WIDTH / 2, 340);
  },

  drawGameOver(ctx) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);
    ctx.font = 'bold 32px sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText('GAME OVER', CONFIG.CANVAS_WIDTH / 2, 280);
    ctx.font = '20px sans-serif';
    ctx.fillText(`Score: ${ScoreManager.getCurrentScore()}`, CONFIG.CANVAS_WIDTH / 2, 340);
    ctx.fillText(`Best: ${ScoreManager.getHighScore()}`, CONFIG.CANVAS_WIDTH / 2, 380);

    if (ScoreManager.isNewHighScore) {
      ctx.fillStyle = '#FFD700';
      ctx.font = '18px sans-serif';
      ctx.fillText('New High Score!', CONFIG.CANVAS_WIDTH / 2, 430);
    }

    const pulseAlpha = 0.5 + 0.5 * Math.sin(Date.now() / 500 * Math.PI);
    ctx.globalAlpha = pulseAlpha;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '14px sans-serif';
    ctx.fillText('Press to Restart', CONFIG.CANVAS_WIDTH / 2, 500);
    ctx.globalAlpha = 1.0;
  },
};

// ============================================================
// GAME ENGINE: Main loop, state management, coordination
// ============================================================

const gameState = {
  state: 'menu',
  ghosty: ghostyState,
  currentSpeed: CONFIG.BASE_SPEED,
  pipesPassedTotal: 0,
  pipesPassedSinceLastIncrease: 0,
  gameOverTimestamp: null,
  dyingTimestamp: null,
  musicEnabled: CONFIG.MUSIC_ENABLED_DEFAULT,
};

let lastTime = 0;
let canvas = null;
let ctx = null;

function transitionTo(newState) {
  const prevState = gameState.state;
  gameState.state = newState;

  switch (newState) {
    case 'running':
      if (prevState === 'gameover' || prevState === 'menu') {
        resetGameState();
        if (prevState === 'gameover') {
          gameState.ghosty.invincibleUntil = Date.now() + CONFIG.INVINCIBILITY_DURATION;
        }
      }
      if (prevState === 'paused') {
        lastTime = performance.now();
      }
      // Start or resume background music
      AudioManager.playBackgroundMusic();
      break;
    case 'paused':
      // Stop music when pausing
      AudioManager.stopBackgroundMusic();
      break;
    case 'dying':
      gameState.dyingTimestamp = Date.now();
      ScreenShake.trigger();
      gameState.ghosty.animFrame = 'death';
      // Stop music on death
      AudioManager.stopBackgroundMusic();
      break;
    case 'gameover':
      gameState.gameOverTimestamp = Date.now();
      AudioManager.playGameOver();
      ScoreManager.checkAndUpdateHigh();
      break;
  }
}

function resetGameState() {
  PhysicsEngine.reset(gameState.ghosty);
  ObstacleGenerator.reset();
  ParticleEmitter.reset();
  ScorePopupManager.reset();
  BackgroundScenery.reset();
  BirdManager.reset();
  screenShake.framesRemaining = 0;
  screenShake.offsetX = 0;
  screenShake.offsetY = 0;
  ScoreManager.reset();
  gameState.currentSpeed = CONFIG.BASE_SPEED;
  gameState.pipesPassedTotal = 0;
  gameState.pipesPassedSinceLastIncrease = 0;
  gameState.dyingTimestamp = null;
  gameState.gameOverTimestamp = null;
}

function onFlap() {
  const now = Date.now();

  switch (gameState.state) {
    case 'menu':
      transitionTo('running');
      PhysicsEngine.applyJump(gameState.ghosty);
      AudioManager.playJump();
      break;
    case 'running':
      PhysicsEngine.applyJump(gameState.ghosty);
      AudioManager.playJump();
      break;
    case 'gameover':
      if (now - gameState.gameOverTimestamp >= CONFIG.GAME_OVER_COOLDOWN) {
        transitionTo('running');
      }
      break;
  }
}

function onPause() {
  if (gameState.state === 'running') {
    transitionTo('paused');
  } else if (gameState.state === 'paused') {
    lastTime = performance.now();
    gameState.state = 'running';
    // Resume music on unpause
    AudioManager.playBackgroundMusic();
  }
}

// Input handler
function handleInput(e) {
  if (e.repeat) return;

  if (e.type === 'keydown' && (e.key === 'Escape' || e.key === 'p')) {
    onPause();
    return;
  }

  if (e.type === 'keydown' && e.key === ' ') {
    e.preventDefault();
    onFlap();
  }
  if (e.type === 'mousedown') {
    onFlap();
  }
  if (e.type === 'touchstart') {
    e.preventDefault();
    onFlap();
  }
}

function update(dt) {
  const now = Date.now();
  const ghosty = gameState.ghosty;

  // Physics
  PhysicsEngine.applyGravity(ghosty, dt);
  PhysicsEngine.updateAnimation(ghosty, dt);

  // Obstacles
  ObstacleGenerator.update(dt, gameState);

  // Particles
  ParticleEmitter.emit(ghosty);
  ParticleEmitter.update(dt);

  // Score popups
  ScorePopupManager.update(dt);

  // Background scenery
  BackgroundScenery.update(dt, gameState.currentSpeed);
  
  // Birds
  BirdManager.update(dt, gameState);

  // Scoring check
  for (const pipe of ObstacleGenerator.getPipes()) {
    if (!pipe.active || pipe.scored) continue;
    if (ghosty.x >= pipe.x + pipe.width / 2) {
      pipe.scored = true;
      ScoreManager.increment();
      ObstacleGenerator.onPipePassed(gameState);
      AudioManager.playScoreChime();
      ScorePopupManager.spawn(pipe.x + pipe.width / 2, ghosty.y);
    }
  }

  // Collision
  const result = CollisionDetector.checkCollision(
    ghosty, ObstacleGenerator.getPipes(), ObstacleGenerator.getClouds(), now
  );
  if (result.collided) {
    transitionTo('dying');
  } else if (BirdManager.checkCollision(ghosty)) {
    transitionTo('dying');
  }
}

function updateDying() {
  const now = Date.now();
  const elapsed = now - gameState.dyingTimestamp;
  
  // Tumble phase (0-500ms), then transition to gameover
  if (elapsed < CONFIG.TUMBLE_DURATION) {
    const progress = elapsed / CONFIG.TUMBLE_DURATION;
    gameState.ghosty.rotation = progress * Math.PI * 2;
    ScreenShake.update();
    return;
  }
  
  // After tumble, transition to gameover (ascend animation continues in gameover state)
  gameState.ghosty.rotation = 0;
  transitionTo('gameover');
}

// Update the ascending animation during gameover state
function updateGameOver() {
  if (!gameState.gameOverTimestamp) return;
  const elapsed = Date.now() - gameState.gameOverTimestamp;
  
  // Ascending animation plays for ASCEND_DURATION after gameover starts
  if (elapsed < CONFIG.ASCEND_DURATION) {
    gameState.ghosty.ascendProgress = elapsed / CONFIG.ASCEND_DURATION;
    // Float Ghosty upward during ascend
    gameState.ghosty.y -= 100 * (1/60);
  } else {
    gameState.ghosty.ascendProgress = 1.0; // keep at max (fully ascended)
  }
}

function render() {
  const now = Date.now();

  // Screen shake offset
  ctx.save();
  ctx.translate(screenShake.offsetX, screenShake.offsetY);

  // Draw layers in z-order
  Renderer.drawBackground(ctx);
  BackgroundScenery.drawDecoClouds(ctx);      // decorative clouds behind mountains
  BackgroundScenery.drawMountains(ctx);        // mountains behind pipes
  Renderer.drawPipes(ctx, ObstacleGenerator.getPipes());
  Renderer.drawClouds(ctx, ObstacleGenerator.getClouds());
  Renderer.drawBirds(ctx, BirdManager.getBirds());  // birds in front of pipes
  Renderer.drawParticles(ctx, ParticleEmitter.getParticles());
  Renderer.drawGround(ctx);
  Renderer.drawGhosty(ctx, gameState.ghosty, now);

  // Death ascending animation rendered in overlay section (above game over text)

  Renderer.drawScorePopups(ctx, ScorePopupManager.getPopups());
  Renderer.drawScore(ctx);

  ctx.restore();

  // Overlays (not affected by screen shake)
  if (gameState.state === 'menu') Renderer.drawMenu(ctx);
  if (gameState.state === 'paused') Renderer.drawPaused(ctx);
  if (gameState.state === 'gameover') {
    Renderer.drawGameOver(ctx);
    // Ascending animation renders ON TOP of game over overlay (centered, above text)
    if (gameState.ghosty.ascendProgress > 0) {
      Renderer.drawAscendAnimation(ctx, gameState.ghosty);
    }
  }
}

const _raf = window.requestAnimationFrame || window.webkitRequestAnimationFrame ||
  window.mozRequestAnimationFrame || function(cb) { return setTimeout(() => cb(performance.now()), 16); };

function gameLoop(timestamp) {
  const rawDt = (timestamp - lastTime) / 1000;
  const dt = Math.min(rawDt, CONFIG.DELTA_TIME_CAP / 1000);
  lastTime = timestamp;

  if (gameState.state === 'running') {
    update(dt);
  } else if (gameState.state === 'dying') {
    updateDying();
  } else if (gameState.state === 'gameover') {
    updateGameOver();
  }

  render();
  _raf(gameLoop);
}

// ============================================================
// INITIALIZATION
// ============================================================

const GameEngine = {
  init() {
    canvas = document.getElementById('game');

    // Error handling: canvas context unavailable
    if (!canvas) {
      const msg = document.createElement('p');
      msg.textContent = 'Error: Game canvas element not found.';
      msg.style.color = 'red';
      msg.style.fontFamily = 'sans-serif';
      document.body.appendChild(msg);
      return;
    }

    ctx = canvas.getContext('2d');

    if (!ctx) {
      const msg = document.createElement('p');
      msg.textContent = 'Error: Unable to get canvas 2D context. Your browser may not support HTML5 Canvas.';
      msg.style.color = 'red';
      msg.style.fontFamily = 'sans-serif';
      document.body.appendChild(msg);
      return;
    }

    canvas.width = CONFIG.CANVAS_WIDTH;
    canvas.height = CONFIG.CANVAS_HEIGHT;

    // Load sprite
    const img = new Image();
    img.onload = () => { ghostySprite = img; };
    img.onerror = () => { console.warn('Failed to load ghosty.png, using fallback'); };
    img.src = 'assets/ghosty.png';

    // Audio
    AudioManager.init();
    ScoreManager.init();
    ObstacleGenerator.reset();
    BackgroundScenery.init();

    // Input
    canvas.addEventListener('keydown', handleInput);
    canvas.addEventListener('mousedown', handleInput);
    canvas.addEventListener('touchstart', handleInput, { passive: false });
    canvas.tabIndex = 0;
    canvas.focus();

    // Visibility API — auto-pause
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && gameState.state === 'running') {
        transitionTo('paused');
      }
    });

    // Start loop with requestAnimationFrame or setTimeout fallback
    lastTime = performance.now();
    _raf(gameLoop);
  },
};

// Auto-start on DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => GameEngine.init());
} else {
  GameEngine.init();
}
