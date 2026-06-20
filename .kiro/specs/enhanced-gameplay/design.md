# Design Document: Enhanced Gameplay

## Overview

Enhanced Gameplay extends the existing Flappy Kiro game with four major additions: a multi-layer parallax background with gradient sky, a tiered parallax cloud system, an "Impossible Mode" gravity reversal mechanic triggered by red gates, and a laser mechanic for destroying pipe sections. These features add visual depth and strategic gameplay variety while maintaining the existing architecture of two source files (`config.js` and `game.js`) with plain object modules, object pooling, and delta-time physics.

### Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| Background layers as offset-tracked plain objects | Fits existing module pattern; no new classes or files needed |
| Parallax clouds in 3 tiers with separate rendering passes | Correct z-order requires drawing clouds at different points in the render pipeline |
| Gravity reversal as state flag on `gameState` | Minimal change to PhysicsEngine — just flip sign of gravity/jump when flag is active |
| Laser as single-projectile with cooldown | Simple state: one active laser or none; recharge timer prevents spamming |
| Pipe holes stored on pipe objects | Each pipe gains a `hole` property; CollisionDetector skips the hole region |
| All new constants in CONFIG | Consistent with existing pattern; single-file tuning for all new mechanics |
| Red gates stored on pipe objects | A pipe's gap can optionally contain a red gate; no separate pool needed |

## Architecture

The enhanced features integrate into the existing architecture by adding new modules alongside existing ones and extending the `Renderer` and `CollisionDetector`:

```mermaid
graph TD
    A[config.js] --> B[game.js]
    B --> C[Game Loop]
    C --> D[BackgroundRenderer]
    C --> E[ParallaxCloudManager]
    C --> F[GravityReversal]
    C --> G[LaserSystem]
    C --> H[PhysicsEngine - extended]
    C --> I[CollisionDetector - extended]
    C --> J[Renderer - extended]
    C --> K[ObstacleGenerator - extended]
    D --> L[3 Background Layers]
    E --> M[Cloud Pool - 3 tiers]
    F --> N[Red Gates on Pipes]
    G --> O[Laser Projectile + Pipe Holes]
```

### Updated Game States

The state machine remains unchanged (Menu → Running → Paused → Dying → GameOver). The new mechanics layer on top:

- **Gravity Reversal** is active/inactive as a sub-flag within the `running` state.
- **Laser** has its own charge state independent of game state.
- **Background layers and parallax clouds** scroll only during `running`, freeze in all other states.

### Rendering Order (Updated)

```mermaid
graph LR
    A[Sky Gradient] --> B[Far BG Layer]
    B --> C[Far Parallax Clouds]
    C --> D[Mid BG Layer]
    D --> E[Mid Parallax Clouds]
    E --> F[Near BG Layer]
    F --> G[Near Parallax Clouds]
    G --> H{Gravity Reversal Tint}
    H --> I[Pipe Pairs + Holes]
    I --> J[Red Gates]
    J --> K[Cloud Obstacles]
    K --> L[Laser Projectile]
    L --> M[Particles]
    M --> N[Ground Bar]
    N --> O[Ghosty]
    O --> P[Score Popups]
    P --> Q[Reversal Timer]
    Q --> R[Laser Recharge Timer]
    R --> S[Score Display]
    S --> T[Overlays]
```

## Components and Interfaces

### 1. BackgroundRenderer (New)

Manages the gradient sky and three parallax mountain/hill layers.

```javascript
const BackgroundRenderer = {
  layers: [
    { offsetX: 0, speedRatio: CONFIG.BG_LAYER_FAR_SPEED_RATIO, alpha: CONFIG.BG_LAYER_FAR_ALPHA, heightRatio: 0.4, color: '#2C3E50' },
    { offsetX: 0, speedRatio: CONFIG.BG_LAYER_MID_SPEED_RATIO, alpha: CONFIG.BG_LAYER_MID_ALPHA, heightRatio: 0.3, color: '#2C3E50' },
    { offsetX: 0, speedRatio: CONFIG.BG_LAYER_NEAR_SPEED_RATIO, alpha: CONFIG.BG_LAYER_NEAR_ALPHA, heightRatio: 0.2, color: '#2C3E50' },
  ],

  update(dt, currentSpeed, gameRunning),  // Scroll layers if running; freeze otherwise
  drawSkyGradient(ctx),                   // Linear gradient from light blue top to darker blue bottom
  drawLayer(ctx, layerIndex),             // Draw tiled silhouette shapes for one layer
  reset(),                                // Reset all layer offsets to 0
};
```

Each layer is drawn as a repeating silhouette pattern (procedural mountain/hill shapes using `ctx.beginPath()` with sinusoidal or triangular peaks). Layers tile seamlessly by drawing two segments side-by-side, shifting by `offsetX`.

### 2. ParallaxCloudManager (New)

Manages three tiers of decorative parallax clouds with object pooling.

```javascript
const parallaxCloudPool = createPool(() => ({
  x: 0, y: 0, width: 0, height: 0,
  speed: 0, alpha: 0, tier: 'far', active: false,
}), CONFIG.PARALLAX_CLOUD_POOL_SIZE);

const ParallaxCloudManager = {
  update(dt, currentSpeed, gameRunning),  // Move clouds, recycle off-screen, spawn replacements
  drawTier(ctx, tier),                    // Draw all clouds of a specific tier ('far', 'mid', 'near')
  getVisibleCount(),                      // Returns number of active parallax clouds
  populate(),                             // Pre-populate 3-6 clouds distributed across canvas
  reset(),                                // Release all clouds and re-populate
};
```

Clouds are white rounded rectangles (`ctx.roundRect` or manual arc corners with 10px radius). Each cloud's tier determines its speed range, alpha range, and size range per CONFIG.

### 3. GravityReversal (New)

Manages the gravity reversal state, red gate detection, and timer display.

```javascript
const GravityReversal = {
  active: false,
  remainingMs: 0,

  update(dt, ghosty, pipes),   // Check red gate crossing; tick timer; deactivate when expired
  activate(),                  // Set active=true, remainingMs=CONFIG.GRAVITY_REVERSAL_DURATION
  deactivate(ghosty),         // Set active=false; reverse velocity direction
  getRemainingSeconds(),      // Returns Math.ceil(remainingMs / 1000)
  isActive(),                 // Returns active flag
  drawTimer(ctx),             // Draw "⏱ Xs" in top-left corner
  reset(),                    // Deactivate and clear timer
};
```

Integration with PhysicsEngine:
- When active: gravity = `-CONFIG.GRAVITY_REVERSAL_ACCELERATION` (upward)
- When active: terminal velocity applies upward
- When active: jump impulse = `+CONFIG.GRAVITY_REVERSAL_JUMP_VELOCITY` (downward push)

### 4. LaserSystem (New)

Manages laser firing, projectile movement, pipe hole creation, and recharge timer.

```javascript
const LaserSystem = {
  projectile: { x: 0, y: 0, active: false },
  rechargeRemainingMs: 0,
  charged: true,

  fire(ghosty),                // Create projectile at ghosty position; start recharge
  update(dt, pipes),           // Move projectile; check pipe hits; tick recharge timer
  createHole(pipe, hitY),      // Add hole property to pipe at contact point
  isCharged(),                 // Returns charged flag
  getRechargeSeconds(),        // Returns Math.ceil(rechargeRemainingMs / 1000)
  drawProjectile(ctx),         // Draw green line (30×4 px)
  drawTimer(ctx),              // Draw "🔋 Xs" or "🔋 READY" in bottom-left corner
  reset(),                     // Remove projectile, set charged=true, clear holes on all pipes
};
```

### 5. PhysicsEngine (Extended)

The existing `applyGravity` and `applyJump` methods gain gravity-reversal awareness:

```javascript
const PhysicsEngine = {
  applyGravity(ghosty, dt, reversed) {
    ghosty.prevY = ghosty.y;
    if (reversed) {
      ghosty.velocity -= CONFIG.GRAVITY_REVERSAL_ACCELERATION * dt;
      ghosty.velocity = Math.max(ghosty.velocity, -CONFIG.GRAVITY_REVERSAL_TERMINAL_VELOCITY);
    } else {
      ghosty.velocity += CONFIG.GRAVITY * dt;
      ghosty.velocity = Math.min(ghosty.velocity, CONFIG.TERMINAL_VELOCITY);
    }
    ghosty.y += ghosty.velocity * dt;
  },

  applyJump(ghosty, reversed) {
    if (reversed) {
      ghosty.velocity = CONFIG.GRAVITY_REVERSAL_JUMP_VELOCITY; // positive = downward push
    } else {
      ghosty.velocity = ghosty.velocity < 0
        ? CONFIG.JUMP_VELOCITY * CONFIG.MOMENTUM_FACTOR
        : CONFIG.JUMP_VELOCITY;
    }
  },
  // ... existing methods unchanged
};
```

### 6. CollisionDetector (Extended)

Extended to handle pipe holes and exclude red gates/parallax clouds:

```javascript
const CollisionDetector = {
  // Existing methods unchanged, plus:

  checkPipeWithHoles(circle, pipe) {
    // If pipe has a hole, split into segments above and below the hole
    // Only check collision against solid segments
    if (pipe.hole) {
      const holeTop = pipe.hole.y;
      const holeBottom = pipe.hole.y + pipe.hole.height;
      // Check top-pipe segment above hole, top-pipe segment below hole (if applicable)
      // Check bottom-pipe segment above hole, bottom-pipe segment below hole
      // Skip the hole region entirely
    }
  },

  // Red gates: NOT collidable (just a trigger zone)
  // Parallax clouds: NOT collidable (purely decorative)
};
```

### 7. ObstacleGenerator (Extended)

Extended to optionally spawn red gates within pipe gaps:

```javascript
const ObstacleGenerator = {
  // Existing methods, plus:

  spawnPipe(currentSpeed) {
    // ... existing pipe spawn logic ...
    pipe.redGate = Math.random() < CONFIG.RED_GATE_CHANCE;
    pipe.hole = null; // no hole initially
  },
};
```

### 8. Renderer (Extended)

The existing Renderer gains new draw methods and the render order is restructured:

```javascript
const Renderer = {
  // Existing methods remain...

  drawRedGates(ctx, pipes),         // Draw red rectangles in gaps of pipes with redGate=true
  drawGravityTint(ctx),             // Draw red-tinted overlay (alpha 0.05) when reversal active
  drawReversalTimer(ctx, seconds),  // Draw "⏱ Xs" top-left
  drawLaserTimer(ctx, charged, seconds),  // Draw "🔋 READY" or "🔋 Xs" bottom-left
  drawPipesWithHoles(ctx, pipes),   // Draw pipes with gaps where holes exist
};
```

## Data Models

### BackgroundLayer

```javascript
{
  offsetX: number,       // Current horizontal scroll offset (wraps at segment width)
  speedRatio: number,    // Fraction of pipe speed (0.1, 0.25, or 0.4)
  alpha: number,         // Render opacity (0.3, 0.5, or 0.7)
  heightRatio: number,   // Fraction of canvas height occupied (0.4, 0.3, or 0.2)
  color: string,         // Base silhouette color (dark shade)
}
```

### ParallaxCloud

```javascript
{
  x: number,             // Horizontal position
  y: number,             // Vertical position (10%-60% of canvas height)
  width: number,         // Cloud width (varies by tier: 60-80, 80-120, or 120-150)
  height: number,        // Cloud height (varies by tier: 20-30, 30-40, or 40-50)
  speed: number,         // Scroll speed (currentSpeed × tier speed ratio)
  alpha: number,         // Render opacity (varies by tier)
  tier: string,          // 'far' | 'mid' | 'near'
  active: boolean,       // Object pool active flag
}
```

### RedGate (stored as property on Pipe_Pair)

```javascript
// On a pipe object:
{
  // ... existing pipe properties ...
  redGate: boolean,      // Whether this pipe has a red gate in its gap
  redGatePassed: boolean, // Whether Ghosty has already triggered this gate
}
```

The red gate's geometry is derived from the pipe: `{ x: pipe.x, y: pipe.gapY, width: pipe.width, height: pipe.gapHeight }`.

### Laser Projectile

```javascript
{
  x: number,             // Horizontal position (left edge of projectile)
  y: number,             // Vertical position (center, matches ghosty.y at fire time)
  active: boolean,       // Whether projectile is currently in flight
}
```

Dimensions are from CONFIG: `LASER_WIDTH` (30px) × `LASER_HEIGHT` (4px). Speed: `CONFIG.LASER_SPEED` (600 px/s), travels left-to-right.

### PipeHole (stored as property on Pipe_Pair)

```javascript
// On a pipe object:
{
  // ... existing pipe properties ...
  hole: {
    y: number,           // Top edge of the hole (clamped within pipe bounds)
    height: number,      // Height of the hole (CONFIG.PIPE_HOLE_HEIGHT = 80px)
    onTop: boolean,      // Whether hole is in the top pipe segment
  } | null,              // null if no hole exists
}
```

### GravityReversalState

```javascript
{
  active: boolean,       // Whether gravity is currently reversed
  remainingMs: number,   // Milliseconds remaining in current reversal
}
```

### LaserState

```javascript
{
  projectile: { x: number, y: number, active: boolean },
  rechargeRemainingMs: number,  // Milliseconds until laser is ready (0 = charged)
  charged: boolean,             // Whether laser can be fired
}
```

### Updated Game State

```javascript
{
  // ... existing properties ...
  gravityReversal: { active: false, remainingMs: 0 },
  laser: { projectile: { x: 0, y: 0, active: false }, rechargeRemainingMs: 0, charged: true },
}
```

### New CONFIG Constants

```javascript
// Background Layers
BG_LAYER_FAR_SPEED_RATIO: 0.1,
BG_LAYER_MID_SPEED_RATIO: 0.25,
BG_LAYER_NEAR_SPEED_RATIO: 0.4,
BG_LAYER_FAR_ALPHA: 0.3,
BG_LAYER_MID_ALPHA: 0.5,
BG_LAYER_NEAR_ALPHA: 0.7,

// Parallax Clouds
PARALLAX_CLOUD_POOL_SIZE: 10,
PARALLAX_CLOUD_MIN_COUNT: 3,
PARALLAX_CLOUD_MAX_COUNT: 8,
PARALLAX_CLOUD_FAR_SPEED_MIN: 0.15,
PARALLAX_CLOUD_FAR_SPEED_MAX: 0.25,
PARALLAX_CLOUD_FAR_ALPHA_MIN: 0.2,
PARALLAX_CLOUD_FAR_ALPHA_MAX: 0.3,
PARALLAX_CLOUD_MID_SPEED_MIN: 0.4,
PARALLAX_CLOUD_MID_SPEED_MAX: 0.6,
PARALLAX_CLOUD_MID_ALPHA_MIN: 0.4,
PARALLAX_CLOUD_MID_ALPHA_MAX: 0.5,
PARALLAX_CLOUD_NEAR_SPEED_MIN: 0.8,
PARALLAX_CLOUD_NEAR_SPEED_MAX: 1.2,
PARALLAX_CLOUD_NEAR_ALPHA_MIN: 0.6,
PARALLAX_CLOUD_NEAR_ALPHA_MAX: 0.8,

// Gravity Reversal
RED_GATE_CHANCE: 0.1,
GRAVITY_REVERSAL_DURATION: 10000,
GRAVITY_REVERSAL_ACCELERATION: 800,
GRAVITY_REVERSAL_TERMINAL_VELOCITY: 500,
GRAVITY_REVERSAL_JUMP_VELOCITY: 300,
REVERSAL_TIMER_X: 10,
REVERSAL_TIMER_Y: 10,

// Laser
LASER_SPEED: 600,
LASER_WIDTH: 30,
LASER_HEIGHT: 4,
PIPE_HOLE_HEIGHT: 80,
LASER_RECHARGE_DURATION: 20000,
LASER_TIMER_X: 10,
LASER_TIMER_Y: 10,
```



## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Background layer scrolls only during running state at correct rate

*For any* game state, current pipe speed, and positive delta time dt, a background layer's offset SHALL change by `currentSpeed × layerSpeedRatio × dt` if the game is in the running state, and SHALL remain unchanged if the game is in any other state (menu, paused, dying, gameover).

**Validates: Requirements 1.3, 1.7**

### Property 2: Background layer offset wraps for seamless tiling

*For any* accumulated scroll distance, the background layer's effective offset SHALL always remain within `[0, segmentWidth)` where segmentWidth ≥ CANVAS_WIDTH, ensuring the modulo wrap produces seamless continuous rendering with no gaps.

**Validates: Requirements 1.5**

### Property 3: Parallax cloud properties within tier bounds

*For any* generated parallax cloud with tier T, the cloud's speed SHALL be within `[currentSpeed × T_SPEED_MIN, currentSpeed × T_SPEED_MAX]`, its alpha SHALL be within `[T_ALPHA_MIN, T_ALPHA_MAX]`, its width SHALL be within the tier's width range, and its height SHALL be within the tier's height range (where ranges are defined in CONFIG for far/mid/near tiers).

**Validates: Requirements 2.1, 2.4**

### Property 4: Parallax cloud count invariant during gameplay

*For any* sequence of update steps during the running state, the number of active parallax clouds SHALL remain between `PARALLAX_CLOUD_MIN_COUNT` (3) and `PARALLAX_CLOUD_MAX_COUNT` (8) inclusive.

**Validates: Requirements 2.2**

### Property 5: Parallax clouds excluded from collision detection

*For any* ghosty position that geometrically overlaps a parallax cloud's bounding box, the collision detector SHALL NOT report a collision caused by the parallax cloud.

**Validates: Requirements 2.7**

### Property 6: Red gates are non-collidable trigger zones

*For any* ghosty position within the red gate zone (the full gap area of a pipe with redGate=true), the collision detector SHALL NOT report a collision from the red gate.

**Validates: Requirements 3.1**

### Property 7: Red gate crossing activates gravity reversal

*For any* pipe with redGate=true and redGatePassed=false, when ghosty.x crosses `pipe.x + pipe.width / 2`, gravity reversal SHALL activate with remainingMs equal to `GRAVITY_REVERSAL_DURATION` (10000ms).

**Validates: Requirements 3.3**

### Property 8: Inverted gravity during reversal

*For any* initial velocity and positive delta time dt while gravity reversal is active, Ghosty's velocity SHALL decrease by `GRAVITY_REVERSAL_ACCELERATION × dt` (i.e., accelerate upward) and SHALL be clamped at no less than `-GRAVITY_REVERSAL_TERMINAL_VELOCITY` (-500 px/s).

**Validates: Requirements 3.4**

### Property 9: Reversed jump impulse during gravity reversal

*For any* Ghosty velocity state while gravity reversal is active, applying a jump SHALL set velocity to exactly `+GRAVITY_REVERSAL_JUMP_VELOCITY` (+300 px/s, downward push), regardless of current velocity.

**Validates: Requirements 3.5**

### Property 10: Velocity direction reverses on reversal expiration

*For any* Ghosty velocity at the moment gravity reversal expires, the resulting velocity SHALL have the same magnitude but opposite sign (direction reversed).

**Validates: Requirements 3.8**

### Property 11: Re-triggering reversal resets duration

*For any* remaining time value while gravity reversal is already active, passing through another red gate SHALL reset remainingMs to exactly `GRAVITY_REVERSAL_DURATION` (10000ms).

**Validates: Requirements 3.9**

### Property 12: Laser fires only when charged

*For any* laser state where charged=false (recharging), attempting to fire SHALL NOT create a projectile (projectile.active remains false and no state changes occur).

**Validates: Requirements 4.5**

### Property 13: Pipe hole created at correct position with clamping

*For any* laser contact at vertical position hitY on a pipe with top edge pipeTopEdge and bottom edge pipeBottomEdge, the hole SHALL be created with height `PIPE_HOLE_HEIGHT` (80px), centered at hitY, clamped so that `hole.y >= pipeTopEdge` and `hole.y + hole.height <= pipeBottomEdge`.

**Validates: Requirements 4.2**

### Property 14: Pipe hole region excluded from collision

*For any* ghosty position that falls within a pipe hole's region (hole.y to hole.y + hole.height on the pipe), the collision detector SHALL NOT report a pipe collision for that region.

**Validates: Requirements 4.3**

### Property 15: Laser projectile removed when off-screen

*For any* laser projectile with `x > CANVAS_WIDTH`, after the next update the projectile SHALL have `active=false`.

**Validates: Requirements 4.14**

### Property 16: Pre-populate produces valid cloud count

*For any* call to populate() (on first run or after reset), the resulting active parallax cloud count SHALL be between 3 and 6 inclusive, with clouds distributed at random horizontal positions across the full canvas width.

**Validates: Requirements 2.8**

## Error Handling

### New Mechanic Edge Cases

| Scenario | Handling |
|----------|----------|
| Gravity reversal expires while Ghosty is at ceiling | Velocity reverses to downward; normal gravity resumes pulling down. No immediate collision since boundary check uses same rules. |
| Laser fired when no pipes are ahead | Projectile travels to right edge of canvas and is removed (4.14). No error. |
| Laser hits pipe at extreme top/bottom edge | Hole clamped to pipe bounds. If remaining pipe segment is < 1px, entire pipe segment is effectively removed. |
| Multiple red gates in sequence | Each gate resets the 10s timer (3.9). No stacking or conflict. |
| Game resets during active gravity reversal | Reset clears reversal state, restores normal physics (3.12). |
| Game resets during laser recharge | Reset sets charged=true, clears all holes and projectile (4.12). |
| Laser key held down (repeat events) | Ignored — only process events where `e.repeat === false` (same pattern as jump). |
| Parallax cloud pool exhausted | Pool grows by one (existing `createPool` pattern). Performance impact minimal since max 8 visible. |
| Background layer drawn with 0 speed (game paused) | Layers simply don't update offset. No division or error. |

### Input Edge Cases

| Scenario | Handling |
|----------|----------|
| L key pressed during menu/paused/dying/gameover | Ignored — laser only fires during running state. |
| L key and space pressed same frame | Both processed independently — Ghosty jumps AND laser fires (if charged). |
| Jump during gravity reversal near ground | Downward impulse moves Ghosty toward ground; collision detection handles ground hit normally. |

## Testing Strategy

### Unit Tests (Example-Based)

- **BackgroundRenderer**: Gradient colors correct; 3 layers initialized; reset sets offsets to 0
- **ParallaxCloudManager**: Populate creates 3-6 clouds; clouds draw with rounded corners; tier assignment correct
- **GravityReversal**: Activation sets correct state; timer displays correct format "⏱ Xs"; reset clears state
- **LaserSystem**: Fire creates projectile at ghosty position; recharge starts at 20s; "🔋 READY" displayed when charged
- **Renderer integration**: Full render order verified with mock ctx; red tint drawn only during reversal
- **State transitions**: Reset clears all new state (reversal, laser, holes, background offsets)

**Framework**: Vitest + jsdom

### Property-Based Tests

**Library**: fast-check (minimum 100 iterations per property)

| # | Property | Key Generators |
|---|----------|---------------|
| 1 | Background scroll rate | `fc.float({min:60, max:250})` for speed, `fc.float({min:0.001, max:0.05})` for dt, `fc.constantFrom('menu','running','paused','dying','gameover')` for state |
| 2 | Background offset wraps | `fc.float({min:0, max:100000})` for accumulated distance |
| 3 | Cloud tier bounds | `fc.constantFrom('far','mid','near')` for tier, `fc.float({min:60, max:250})` for speed |
| 4 | Cloud count invariant | `fc.array(fc.float({min:0.001, max:0.1}))` for dt sequence |
| 5 | Parallax cloud no-collision | `fc.record({cx, cy, radius})` for ghosty overlapping cloud |
| 6 | Red gate no-collision | `fc.record({cx, cy, radius})` for ghosty within gate zone |
| 7 | Red gate crossing activates | `fc.float()` for ghosty.x positions crossing midpoint |
| 8 | Inverted gravity | `fc.float({min:-500, max:500})` for velocity, `fc.float({min:0.001, max:0.05})` for dt |
| 9 | Reversed jump | `fc.float({min:-500, max:500})` for velocity |
| 10 | Velocity reversal on expiry | `fc.float({min:-500, max:500})` for velocity at expiration |
| 11 | Re-trigger resets timer | `fc.float({min:0, max:10000})` for current remainingMs |
| 12 | Laser charge guard | `fc.float({min:0.001, max:20000})` for rechargeRemaining |
| 13 | Pipe hole clamping | `fc.float()` for hitY, `fc.float()` for pipe top/bottom edges |
| 14 | Hole excludes collision | `fc.record({cx, cy, radius})` for ghosty within hole |
| 15 | Laser off-screen removal | `fc.float({min:CONFIG.CANVAS_WIDTH+1, max:1000})` for projectile.x |
| 16 | Populate cloud count | Random seed for populate() |

### Integration Tests

- Full gameplay loop with gravity reversal: trigger red gate → verify inverted physics for 10s → verify restore
- Laser + pipe interaction: fire laser → hit pipe → verify hole created → verify Ghosty passes through hole
- Background + cloud rendering during full state cycle: menu → running → pause → resume → die → game over → restart
- Progressive difficulty with new mechanics: speed scaling still works with reversal/laser active
- Reset clears all enhanced state: reversal, laser, holes, background offsets, parallax clouds

### Test File Structure (New Files)

```
tests/
├── properties/
│   ├── background.prop.test.js      (Properties 1-2)
│   ├── parallax-clouds.prop.test.js (Properties 3-5, 16)
│   ├── gravity-reversal.prop.test.js (Properties 6-11)
│   └── laser.prop.test.js           (Properties 12-15)
├── unit/
│   ├── background.test.js
│   ├── parallax-clouds.test.js
│   ├── gravity-reversal.test.js
│   └── laser.test.js
└── integration/
    └── enhanced-gameplay.test.js
```
