# Game Coding Standards — Flappy Kiro

## Project Structure

```
index.html          — Single HTML entry point with canvas element
config.js           — All tunable constants (CONFIG object)
game.js             — All game logic, imports CONFIG
assets/             — Static assets (sprites, audio)
tests/              — Vitest + fast-check test suites
```

- Two source modules only: `config.js` and `game.js`. No build tools, no bundlers.
- All numeric parameters come from `CONFIG` — never hard-code magic numbers in logic.
- Use ES module syntax (`export`/`import`) for both files.

## Naming Conventions

### Variables and Functions
- **camelCase** for variables, functions, and object properties: `applyGravity`, `currentSpeed`, `pipePool`
- **UPPER_SNAKE_CASE** for constants from CONFIG: `CONFIG.GRAVITY`, `CONFIG.BASE_SPEED`
- **PascalCase** for component/module objects: `GameEngine`, `PhysicsEngine`, `CollisionDetector`

### Game Entities
- Suffix data objects with their type: `GhostyState`, `PipePair`, `CloudObstacle`
- Boolean properties use `is`/`has` prefix: `pipe.hasCloud`, `isActive`, `isNewHighScore`
- Timestamp properties use `Until`/`At` suffix: `invincibleUntil`, `gameOverTimestamp`

### Files
- kebab-case for all filenames: `game-config.json`, `config.js`
- Test files mirror source structure: `physics.test.js`, `physics.prop.test.js`

## Module Pattern

Components are plain objects with methods — no classes, no `this` binding issues:

```javascript
const PhysicsEngine = {
  applyGravity(ghosty, dt) {
    ghosty.prevY = ghosty.y;
    ghosty.velocity = Math.min(
      ghosty.velocity + CONFIG.GRAVITY * dt,
      CONFIG.TERMINAL_VELOCITY
    );
    ghosty.y += ghosty.velocity * dt;
  },

  applyJump(ghosty) {
    ghosty.velocity = ghosty.velocity < 0
      ? CONFIG.JUMP_VELOCITY * CONFIG.MOMENTUM_FACTOR
      : CONFIG.JUMP_VELOCITY;
  },
};
```

- Each component is a frozen object literal (use `Object.freeze` in production if desired).
- No `new`, no `class`, no prototype chains. Functions are pure where possible.
- Components receive state as arguments — they don't own state internally.

## Game Loop Structure

```javascript
let lastTime = 0;

function gameLoop(timestamp) {
  const rawDt = (timestamp - lastTime) / 1000;
  const dt = Math.min(rawDt, CONFIG.DELTA_TIME_CAP / 1000);
  lastTime = timestamp;

  if (gameState.state === 'running') {
    processInput();
    updatePhysics(dt);
    updateObstacles(dt);
    detectCollisions();
    updateEffects(dt);
  }

  render(ctx, dt);
  requestAnimationFrame(gameLoop);
}
```

### Rules
- Always cap delta time to prevent spiral of death after tab-away.
- Update order is fixed: **input → physics → obstacles → collisions → effects → render**.
- The loop always runs (for pause overlay rendering) — only `update` is gated by state.
- Use `document.visibilitychange` to pause; reset `lastTime` on resume.

## State Machine

```javascript
// Valid states
const STATES = ['menu', 'running', 'paused', 'dying', 'gameover'];

// Transitions are explicit functions, never direct assignment
function transitionTo(newState) {
  if (!STATES.includes(newState)) throw new Error(`Invalid state: ${newState}`);
  gameState.state = newState;
}
```

- State transitions happen through a single controlled function.
- Never mutate `gameState.state` directly from component code.
- Each state has clearly defined behavior (what updates, what renders, what input is accepted).

## Canvas API Patterns

### Context Setup
```javascript
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CONFIG.CANVAS_WIDTH;
canvas.height = CONFIG.CANVAS_HEIGHT;
```

### Batched Drawing
```javascript
// GOOD — batch same-type draws, minimize state changes
function drawPipes(ctx, pipes) {
  ctx.fillStyle = '#2ECC40';
  for (const pipe of pipes) {
    if (!pipe.active) continue;
    ctx.fillRect(pipe.x, 0, pipe.width, pipe.gapY);
    ctx.fillRect(pipe.x, pipe.gapY + pipe.gapHeight, pipe.width, CONFIG.CANVAS_HEIGHT);
  }
}

// BAD — state changes inside loop
function drawPipesBad(ctx, pipes) {
  for (const pipe of pipes) {
    ctx.fillStyle = '#2ECC40'; // redundant state change every iteration
    ctx.fillRect(/*...*/);
  }
}
```

### Alpha and Transforms
```javascript
// Save/restore only when needed (transforms, alpha)
function drawClouds(ctx, clouds) {
  for (const cloud of clouds) {
    if (!cloud.active) continue;
    ctx.globalAlpha = cloud.alpha;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cloud.x, cloud.y, cloud.width, cloud.height);
  }
  ctx.globalAlpha = 1.0; // restore once after loop
}

// For rotation (tumble animation)
function drawGhostyRotated(ctx, ghosty) {
  ctx.save();
  ctx.translate(ghosty.x, ghosty.y);
  ctx.rotate(ghosty.rotation);
  ctx.drawImage(sprite, -16, -16, 32, 32);
  ctx.restore();
}
```

### Particles — Single Path Batch
```javascript
function drawParticles(ctx, particles) {
  ctx.fillStyle = '#FFFFFF';
  for (const p of particles) {
    if (!p.active) continue;
    ctx.globalAlpha = p.alpha;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;
}
```

## Collision Detection

### Circle vs Rectangle (Ghosty vs Pipe/Cloud)
```javascript
function circleRectOverlap(circle, rect) {
  // Find closest point on rectangle to circle center
  const closestX = Math.max(rect.x, Math.min(circle.cx, rect.x + rect.width));
  const closestY = Math.max(rect.y, Math.min(circle.cy, rect.y + rect.height));

  // Check squared distance (avoid sqrt for performance)
  const dx = circle.cx - closestX;
  const dy = circle.cy - closestY;
  return (dx * dx + dy * dy) <= (circle.radius * circle.radius);
}
```

### Boundary Checks
```javascript
function checkBoundaries(ghosty, groundY) {
  if (ghosty.y + ghosty.radius >= groundY) return 'ground';
  if (ghosty.y - ghosty.radius <= 0) return 'ceiling';
  return null;
}
```

### Early-out Pattern
```javascript
function checkCollision(ghosty, pipes, clouds, groundY, invincibleUntil, now) {
  // Fast path: invincibility
  if (now < invincibleUntil) return { collided: false, reason: null };

  // Boundary check first (cheapest)
  const boundary = checkBoundaries(ghosty, groundY);
  if (boundary) return { collided: true, reason: boundary };

  // Then obstacles (only check nearby pipes)
  const circle = { cx: ghosty.x, cy: ghosty.y, radius: CONFIG.HITBOX_RADIUS };
  for (const pipe of pipes) {
    if (!pipe.active) continue;
    if (pipe.x > ghosty.x + 50 || pipe.x + pipe.width < ghosty.x - 50) continue; // skip distant
    // ... full check
  }
}
```

## Object Pooling

```javascript
function createPool(factory, size) {
  const pool = [];
  for (let i = 0; i < size; i++) {
    const obj = factory();
    obj.active = false;
    pool.push(obj);
  }

  return {
    acquire() {
      for (const obj of pool) {
        if (!obj.active) { obj.active = true; return obj; }
      }
      // Pool exhausted — grow by one
      const obj = factory();
      obj.active = true;
      pool.push(obj);
      return obj;
    },
    release(obj) {
      obj.active = false;
    },
  };
}
```

### Rules
- Every pooled object has an `active` boolean.
- Iteration always checks `if (!obj.active) continue`.
- Never use `splice` or `filter` to remove — just set `active = false`.
- Pre-allocate pools at init time: pipes (10), clouds (5), particles (50).

## Memory Management

- **No allocations in the game loop**: Don't create objects/arrays per frame.
- **Reuse vectors**: Instead of `return { x, y }`, write into a pre-allocated result object.
- **Pool all frequently-created entities**: pipes, clouds, particles, score popups.
- **Avoid closures in hot paths**: Prefer module-level functions over arrow functions created per-frame.
- **String concatenation**: Cache score display string; only rebuild when score changes.

```javascript
// GOOD — pre-allocated result object
const collisionResult = { collided: false, reason: null };
function checkCollision(/*...*/) {
  collisionResult.collided = false;
  collisionResult.reason = null;
  // ... mutate and return collisionResult
  return collisionResult;
}

// BAD — new object every frame
function checkCollision(/*...*/) {
  return { collided: false, reason: null }; // GC pressure
}
```

## Animation and Timing

### Delta-Time Movement
```javascript
// Always multiply velocity/speed by dt
ghosty.y += ghosty.velocity * dt;
pipe.x -= currentSpeed * dt;
```

### Fixed Timestep for Physics (if needed)
```javascript
const PHYSICS_STEP = 1 / 120; // 120 Hz fixed step
let accumulator = 0;

function update(dt) {
  accumulator += dt;
  while (accumulator >= PHYSICS_STEP) {
    physicsTick(PHYSICS_STEP);
    accumulator -= PHYSICS_STEP;
  }
  const alpha = accumulator / PHYSICS_STEP;
  renderPosition = PhysicsEngine.lerp(ghosty.prevY, ghosty.y, alpha);
}
```

### Timed Effects
```javascript
// Use elapsed time, not frame counting (frame-rate-independent)
const elapsed = now - dyingTimestamp;
ghosty.rotation = (elapsed / CONFIG.TUMBLE_DURATION) * Math.PI * 2;

// Invincibility flash
const visible = Math.floor(elapsed / CONFIG.INVINCIBILITY_FLASH_INTERVAL) % 2 === 0;
```

## Event Handling

```javascript
// Attach once at init, gate by state
function handleInput(e) {
  if (e.repeat) return; // ignore held keys

  if (e.type === 'keydown' && (e.key === 'Escape' || e.key === 'p')) {
    if (gameState.state === 'running') pause();
    else if (gameState.state === 'paused') resume();
    return;
  }

  if (e.type === 'keydown' && e.key === ' ' || e.type === 'mousedown' || e.type === 'touchstart') {
    if (e.type === 'touchstart') e.preventDefault(); // prevent duplicate click
    onFlap();
  }
}
```

- Attach listeners to canvas (not document) for scoped input.
- Use `{ passive: false }` for touchstart to allow `preventDefault`.
- Never add/remove listeners during gameplay — use state checks instead.

## Error Handling

```javascript
// Audio: always catch, never block
function playSound(audio) {
  if (!audio) return;
  audio.currentTime = 0;
  audio.play().catch(() => {}); // silently fail on autoplay block
}

// Asset loading: fallback, don't crash
function loadSprite(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      console.warn(`Failed to load ${src}, using fallback`);
      resolve(null); // renderer draws colored rect if null
    };
    img.src = src;
  });
}
```

## Testing Patterns

### Property-Based Tests
```javascript
import { describe, it } from 'vitest';
import fc from 'fast-check';

describe('Property 1: Momentum-conserving jump', () => {
  it('applies reduced impulse when ascending', () => {
    fc.assert(fc.property(
      fc.float({ min: -500, max: -0.01 }), // negative velocity = ascending
      (velocity) => {
        const ghosty = { velocity };
        PhysicsEngine.applyJump(ghosty);
        return ghosty.velocity === CONFIG.JUMP_VELOCITY * CONFIG.MOMENTUM_FACTOR;
      }
    ), { numRuns: 200 });
  });
});
```

### Unit Tests
```javascript
describe('ScoreManager', () => {
  it('increments score by 1', () => {
    ScoreManager.reset();
    ScoreManager.increment();
    expect(ScoreManager.getCurrentScore()).toBe(1);
  });
});
```

## Performance Budget

| Metric | Target |
|--------|--------|
| Frame time | < 16.67ms (60 FPS) |
| Update phase | < 4ms |
| Render phase | < 8ms |
| GC pauses per minute | 0 (via pooling) |
| Active objects | < 100 at any time |
| Draw calls per frame | < 50 |
