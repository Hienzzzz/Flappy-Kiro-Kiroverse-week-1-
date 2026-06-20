# Game Mechanics — Flappy Kiro

## Physics Constants

All values sourced from `CONFIG`. Never use literals in physics code.

| Parameter | Value | Unit | Purpose |
|-----------|-------|------|---------|
| GRAVITY | 800 | px/s² | Downward acceleration |
| JUMP_VELOCITY | -300 | px/s | Upward impulse (negative = up) |
| TERMINAL_VELOCITY | 500 | px/s | Max fall speed |
| MOMENTUM_FACTOR | 0.8 | multiplier | Reduced impulse while ascending |
| BASE_SPEED | 120 | px/s | Initial pipe scroll speed |
| MAX_SPEED | 250 | px/s | Progressive difficulty cap |
| DELTA_TIME_CAP | 50 | ms | Max frame time to prevent physics explosions |

## Gravity Simulation

Ghosty's vertical movement uses Euler integration with delta time:

```javascript
// Each frame during 'running' state:
ghosty.prevY = ghosty.y;
ghosty.velocity += CONFIG.GRAVITY * dt;                          // accelerate downward
ghosty.velocity = Math.min(ghosty.velocity, CONFIG.TERMINAL_VELOCITY); // cap speed
ghosty.y += ghosty.velocity * dt;                               // update position
```

### Key behaviors:
- Gravity applies every frame — Ghosty always falls unless jumping.
- Terminal velocity prevents infinite acceleration on long falls.
- `prevY` is stored BEFORE updating for render interpolation.
- Velocity is in px/s, dt is in seconds. Always multiply, never add raw pixel offsets.

## Jump / Flap Mechanics

### Momentum-Conserving Jump

```javascript
if (ghosty.velocity < 0) {
  // Already ascending — apply reduced impulse (80%)
  ghosty.velocity = CONFIG.JUMP_VELOCITY * CONFIG.MOMENTUM_FACTOR; // -300 × 0.8 = -240
} else {
  // At rest or falling — full impulse
  ghosty.velocity = CONFIG.JUMP_VELOCITY; // -300
}
```

### Why momentum conservation matters:
- Prevents "turbo climbing" by rapidly mashing spacebar.
- Each subsequent jump while ascending is weaker, creating a natural arc ceiling.
- Makes gameplay feel more physical — you can't defy gravity indefinitely.

### Input responsiveness:
- Jump is INSTANT — velocity is replaced, not accumulated.
- No input delay, no animation startup time. Frame the input arrives = frame the jump applies.
- Ignore held keys (`event.repeat === true`).
- Prevent touch+click double-fire with `event.preventDefault()` on touchstart.

## Render Interpolation (Lerp)

Physics and rendering may not align perfectly. Use linear interpolation for smooth visuals:

```javascript
// alpha = fraction of frame elapsed (0 to 1)
const renderY = ghosty.prevY + (ghosty.y - ghosty.prevY) * alpha;
```

- Ghosty's visual position is BETWEEN the last two physics positions.
- Eliminates micro-jitter when frame rate fluctuates.
- Only apply to rendering — collision detection uses the actual `ghosty.y`.

## Collision Detection

### Ghosty Hitbox: Circle
- Center: `(ghosty.x, ghosty.y)` — center of the 32×32 sprite
- Radius: `CONFIG.HITBOX_RADIUS` = 12px (smaller than visual for forgiveness)

### Obstacle Hitbox: Rectangle
- Pipes: `{ x, y: 0, width: 50, height: gapY }` (top) and `{ x, y: gapY + gapHeight, width: 50, height: canvasHeight }` (bottom)
- Clouds: `{ x, y, width, height }` — simple rect within pipe gap

### Circle-vs-Rectangle Algorithm

```javascript
function circleRectOverlap(circle, rect) {
  const closestX = Math.max(rect.x, Math.min(circle.cx, rect.x + rect.width));
  const closestY = Math.max(rect.y, Math.min(circle.cy, rect.y + rect.height));
  const dx = circle.cx - closestX;
  const dy = circle.cy - closestY;
  return (dx * dx + dy * dy) <= (circle.radius * circle.radius);
}
```

### Boundary Detection

```javascript
// Ground: circle bottom touches ground bar
if (ghosty.y + CONFIG.HITBOX_RADIUS >= CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT) → 'ground'

// Ceiling: circle top touches canvas top
if (ghosty.y - CONFIG.HITBOX_RADIUS <= 0) → 'ceiling'
```

### Check Order (early-out optimization):
1. Invincibility check (cheapest — single timestamp comparison)
2. Boundary check (two comparisons)
3. Nearby pipe filter (skip pipes far from Ghosty's x)
4. Circle-rect overlap for each nearby pipe rect
5. Circle-rect overlap for each nearby cloud rect

### Invincibility:
```javascript
if (Date.now() < ghosty.invincibleUntil) return { collided: false, reason: null };
```
- 1000ms after restart. No collision checks needed during this window.
- Visual: Ghosty flashes (toggle visibility every 100ms).

## Obstacle Generation

### Pipe Spawning

```javascript
// Spawn when rightmost pipe has scrolled 350px into the canvas
if (lastPipeX <= CONFIG.CANVAS_WIDTH - CONFIG.SPAWN_INTERVAL) {
  spawnPipePair();
}
```

- Fixed spacing: 350px between consecutive pipe left edges.
- Gap size: 140px (CONFIG.GAP_SIZE).
- Gap position: random Y within playable area (0 to PLAYABLE_HEIGHT - GAP_SIZE).
- Pipe width: 50px (CONFIG.PIPE_WIDTH).

### Gap Positioning Algorithm

```javascript
const minGapY = 60;  // minimum space above gap
const maxGapY = CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT - CONFIG.GAP_SIZE - 60;
const gapY = minGapY + Math.random() * (maxGapY - minGapY);
```

- 60px minimum margin from top and bottom ensures gaps are never flush with edges.
- Both pipe rects are derived: top pipe = `[0, gapY]`, bottom pipe = `[gapY + GAP_SIZE, ground]`.

### Cloud Placement

```javascript
if (Math.random() < CONFIG.CLOUD_CHANCE) { // 30%
  const cloud = cloudPool.acquire();
  cloud.x = pipe.x + Math.random() * (CONFIG.PIPE_WIDTH - cloud.width);
  cloud.y = gapY + Math.random() * (CONFIG.GAP_SIZE - cloud.height);
  cloud.speed = currentSpeed * (CONFIG.CLOUD_SPEED_MIN + Math.random() * (CONFIG.CLOUD_SPEED_MAX - CONFIG.CLOUD_SPEED_MIN));
  cloud.alpha = CONFIG.CLOUD_ALPHA_MIN + Math.random() * (CONFIG.CLOUD_ALPHA_MAX - CONFIG.CLOUD_ALPHA_MIN);
}
```

### Pipe Movement

```javascript
for (const pipe of pipes) {
  if (!pipe.active) continue;
  pipe.x -= currentSpeed * dt;
  if (pipe.x + pipe.width < 0) pipePool.release(pipe); // off-screen → recycle
}
```

### Progressive Difficulty

```javascript
function onPipePassed(gameState) {
  gameState.pipesPassedSinceLastIncrease++;
  if (gameState.pipesPassedSinceLastIncrease >= CONFIG.PIPES_PER_INCREMENT) {
    gameState.pipesPassedSinceLastIncrease = 0;
    gameState.currentSpeed = Math.min(
      gameState.currentSpeed + CONFIG.BASE_SPEED * CONFIG.SPEED_INCREMENT,
      CONFIG.MAX_SPEED
    );
  }
}
```

- Every 5 pipes passed: speed increases by 5% of BASE_SPEED (6 px/s).
- Speed progression: 120 → 126 → 132 → 138 → ... → 250 (cap).
- Takes ~108 pipes to reach max speed.

## Scoring System

### Score Trigger

```javascript
for (const pipe of pipes) {
  if (!pipe.active || pipe.scored) continue;
  if (ghosty.x >= pipe.x + pipe.width / 2) {
    pipe.scored = true;
    score++;
    onPipePassed(gameState);     // speed increase check
    AudioManager.playScoreChime();
    ScorePopupManager.spawn(pipe.x + pipe.width / 2, ghosty.y);
  }
}
```

- Score increments when Ghosty's center passes the pipe's horizontal midpoint.
- Each pipe can only be scored once (`pipe.scored = true`).
- Scoring triggers: score increment, speed check, chime, and "+1" popup.

### High Score Persistence

```javascript
function checkAndUpdateHigh(currentScore) {
  const stored = parseInt(localStorage.getItem('flappyKiroHighScore')) || 0;
  if (currentScore >= stored) {
    localStorage.setItem('flappyKiroHighScore', currentScore.toString());
    return true; // isNewHigh
  }
  return false;
}
```

- Only persists on game over (not during gameplay).
- Handles missing/corrupt localStorage gracefully (defaults to 0).
- `>=` means tying the high score counts as a new record.

## Screen Shake

Triggered on collision, runs during dying state:

```javascript
function shakeUpdate() {
  if (shake.framesRemaining <= 0) return;
  shake.framesRemaining--;
  shake.offsetX = (Math.random() * 2 - 1) * CONFIG.SHAKE_OFFSET_MAX; // [-3, +3]
  shake.offsetY = (Math.random() * 2 - 1) * CONFIG.SHAKE_OFFSET_MAX;
}

// Apply before all draws:
ctx.save();
ctx.translate(shake.offsetX, shake.offsetY);
// ... all draw calls ...
ctx.restore();
```

## Particle Trail

Emitted every frame during running state:

```javascript
function emitParticle(ghosty) {
  const p = particlePool.acquire();
  p.x = ghosty.x - 16; // trailing edge
  p.y = ghosty.y + (Math.random() - 0.5) * 8; // slight vertical spread
  p.alpha = 0.8;
  p.lifetime = 0;
}

function updateParticles(dt) {
  for (const p of particles) {
    if (!p.active) continue;
    p.lifetime += dt * 1000;
    p.alpha = 0.8 * (1 - p.lifetime / CONFIG.PARTICLE_LIFETIME);
    if (p.lifetime >= CONFIG.PARTICLE_LIFETIME) particlePool.release(p);
  }
}
```

## Animation Timing Reference

| Animation | Duration | Calculation |
|-----------|----------|-------------|
| Tumble rotation | 500ms | `rotation = (elapsed / 500) * 2π` |
| Invincibility flash | 100ms cycle | `visible = floor(elapsed / 100) % 2 === 0` |
| Score popup float | 500ms | `y -= 60 * dt; alpha = 1 - elapsed/500` |
| Particle fade | 300ms | `alpha = 0.8 * (1 - elapsed/300)` |
| Flap squish | 150ms | `scaleY = [0.85, 1.1, 1.0]` at 50ms intervals |
| Game over cooldown | 500ms | Input ignored until `now > gameOverTimestamp + 500` |
