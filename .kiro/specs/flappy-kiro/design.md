# Design Document: Flappy Kiro

## Overview

Flappy Kiro is a browser-based endless side-scroller implemented as a single-page HTML5 Canvas game using vanilla JavaScript. The player controls a ghost character ("Ghosty") that must navigate through gaps between green pipes scrolling from right to left. The game uses a fixed-size canvas (480×640), a classic game loop driven by `requestAnimationFrame`, and persists high scores via `localStorage`.

The architecture favors simplicity: a single HTML file loads one JavaScript module that contains the entire game. There are no build tools, bundlers, or frameworks — just static files served directly.

### Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| Single JS file | No build tools in project; keeps deployment as simple as opening index.html |
| Module pattern with clear state objects | Testability and separation of concerns without framework overhead |
| AABB collision detection | Simple, performant, and appropriate for rectangular obstacles |
| Delta-time physics | Ensures consistent gameplay across varying frame rates |
| localStorage for persistence | Only persistence need is a single integer (high score); no backend required |
| Web Audio API for score chime | Avoids needing an additional audio asset; oscillator generates chime programmatically |
| State machine with 'dying' sub-state | Cleanly separates tumble animation from frozen game-over, allowing animation without input |
| Render interpolation (lerp) | Provides sub-frame visual smoothness without coupling render rate to physics tick rate |
| Invincibility via timestamp comparison | Simple, frame-rate-independent; CollisionDetector checks one condition before expensive overlap tests |
| Particle array with lifetime | Lightweight; no object pooling needed for the small number of trail particles |

## Architecture

The game follows a straightforward game-loop architecture with clearly separated concerns:

```mermaid
graph TD
    A[index.html] --> B[game.js]
    B --> C[Game Loop]
    C --> D[Input Handler]
    C --> E[Physics Engine]
    C --> F[Collision Detector]
    C --> G[Renderer]
    C --> H[Score Manager]
    B --> I[Audio Manager]
    B --> J[Obstacle Generator]
    B --> K[Screen Shake]
    B --> L[Particle Emitter]
    B --> M[Score Popup Manager]
    H --> N[localStorage]
```

### Game States

```mermaid
stateDiagram-v2
    [*] --> Menu: Page loaded (first time)
    Menu --> Running: Player input
    Running --> Paused: Escape / P key
    Paused --> Running: Escape / P key
    Running --> Dying: Collision detected
    Dying --> GameOver: After 500ms tumble animation
    GameOver --> Running: Input after 500ms delay (restart)
```

The game operates in five discrete states:
1. **Menu** — Title screen showing "Flappy Kiro", high score, and "Press to Start". First load always enters this state.
2. **Running** — Physics, scrolling, collision detection, and scoring all active. On restart, Ghosty has 1000ms invincibility.
3. **Paused** — Game loop runs but skips update logic. Semi-transparent "Paused" overlay displayed. Enter/exit via Escape or P.
4. **Dying** — A 500ms sub-state after collision. Ghosty rotates (tumble animation). No input accepted. Screen shake active.
5. **GameOver** — Everything frozen, "Game Over" overlay with final score, high score, and optional "New High Score!" message. Input blocked for 500ms then awaiting restart.

## Components and Interfaces

### 1. GameEngine (Orchestrator)

The top-level controller that owns the game loop and coordinates all other components.

```javascript
const GameEngine = {
  init(canvas),          // Set up all components, load assets, enter Menu
  start(),               // Transition from Menu to Running
  update(deltaTime),     // Update physics, obstacles, collisions, scoring (skipped if paused)
  render(ctx),           // Draw all elements in correct z-order (with screen shake offset)
  gameOver(),            // Transition to Dying state, start tumble animation
  reset(),               // Return to Menu state
  pause(),               // Transition to Paused state
  resume(),              // Transition from Paused back to Running (dt reset to 0)
  getState(),            // Returns: 'menu' | 'running' | 'paused' | 'dying' | 'gameover'
};
```

### 2. InputHandler

Listens for spacebar, click, touch, Escape, and P key events on the canvas. Normalizes input into actions dispatched to the GameEngine.

```javascript
const InputHandler = {
  init(canvas, onFlap, onPause),  // Attach event listeners
  enable(),              // Allow input processing
  disable(),             // Block input processing (used during 500ms cooldown and dying state)
  destroy(),             // Remove event listeners
};
```

### 3. PhysicsEngine

Manages Ghosty's vertical position and velocity using delta-time-based calculations. Supports momentum conservation and stores previous position for render interpolation.

```javascript
const PhysicsEngine = {
  GRAVITY: 980,          // pixels/sec² (downward acceleration)
  JUMP_VELOCITY: -320,   // pixels/sec (upward impulse, negative = up)
  TERMINAL_VELOCITY: 500,// pixels/sec (max downward speed)
  MOMENTUM_FACTOR: 0.8,  // Impulse multiplier when velocity is already negative

  applyGravity(ghosty, dt),  // Store prevY, update velocity and position
  applyJump(ghosty),         // If velocity < 0: set to JUMP_VELOCITY * 0.8; else: set to JUMP_VELOCITY
  reset(ghosty),             // Return ghosty to starting position with zero velocity
  lerp(prevY, currentY, alpha),  // Linear interpolation for render smoothing
};
```

### 4. ObstacleGenerator

Creates and manages Pipe_Pairs and Cloud_Obstacles. Supports progressive difficulty via speed scaling.

```javascript
const ObstacleGenerator = {
  BASE_SPEED: 150,           // pixels/sec (within 120-180 range)
  MAX_SPEED: 250,            // pixels/sec (progressive difficulty cap)
  SPEED_INCREMENT: 0.05,     // 5% of BASE_SPEED per threshold
  PIPES_PER_INCREMENT: 5,    // Pipes passed before speed increases
  GAP_SIZE: 140,             // pixels (within 120-160 range)
  SPAWN_INTERVAL_MIN: 200,   // pixels between pipe pairs
  SPAWN_INTERVAL_MAX: 300,   // pixels between pipe pairs
  CLOUD_CHANCE: 0.3,         // 30% chance of cloud in gap
  CLOUD_SPEED_MIN: 0.6,     // Minimum cloud speed multiplier
  CLOUD_SPEED_MAX: 1.4,     // Maximum cloud speed multiplier
  CLOUD_ALPHA_MIN: 0.4,     // Minimum cloud render opacity
  CLOUD_ALPHA_MAX: 0.7,     // Maximum cloud render opacity

  update(dt, gameState),     // Move pipes at currentSpeed; clouds at individual speeds; spawn/despawn
  reset(),                   // Clear all obstacles, reset speed to BASE_SPEED
  getPipes(),                // Returns array of active Pipe_Pair objects
  getClouds(),               // Returns array of active Cloud_Obstacle objects
  getCurrentSpeed(),         // Returns current scroll speed
  onPipePassed(gameState),   // Increment counter; if divisible by 5, increase speed
  _spawnCloud(pipePair),     // Create cloud with random speed and alpha
};
```

### 5. CollisionDetector

Performs AABB overlap checks each frame. Respects invincibility window.

```javascript
const CollisionDetector = {
  checkCollision(ghostyBox, pipes, clouds, canvasBounds, groundY, invincibleUntil, currentTime),
  // Returns: { collided: boolean, reason: 'pipe' | 'cloud' | 'ground' | 'ceiling' | null }
  // If currentTime < invincibleUntil, always returns { collided: false, reason: null }

  getAABB(entity),       // Returns: { x, y, width, height }
  overlaps(boxA, boxB),  // Returns: boolean
};
```

### 6. ScoreManager

Tracks current score, manages high score persistence.

```javascript
const ScoreManager = {
  init(),                    // Load high score from localStorage
  increment(),               // Add 1 to current score
  getCurrentScore(),         // Returns current score
  getHighScore(),            // Returns persisted high score
  checkAndUpdateHigh(),      // If current >= high, persist new high; returns isNewHigh boolean
  reset(),                   // Set current score to 0
};
```

### 7. AudioManager

Preloads and plays sound effects. Supports background music and score chime via Web Audio API.

```javascript
const AudioManager = {
  init(),                    // Preload jump.wav and game_over.wav; set up Web Audio context
  playJump(),                // Play jump sound
  playGameOver(),            // Play game over sound
  playScoreChime(),          // Play short chime (Web Audio API oscillator)
  playBackgroundMusic(),     // Start looping background music
  stopBackgroundMusic(),     // Stop background music
  toggleMusic(),             // Toggle background music on/off
  isMusicPlaying(),          // Returns boolean
};
```

### 8. Renderer

Draws all visual elements to the canvas in the correct z-order. Handles screen shake offset, invincibility flashing, and tumble rotation.

```javascript
const Renderer = {
  // Render order: background → pipes → clouds → particles → ground → ghosty → popups → score → overlays
  drawBackground(ctx, canvas),
  drawPipes(ctx, pipes),
  drawClouds(ctx, clouds),            // Uses ctx.globalAlpha per cloud; restores to 1.0
  drawParticles(ctx, particles),      // Draw particle trail with individual alpha
  drawGround(ctx, canvas, groundHeight),
  drawGhosty(ctx, ghosty, currentTime), // Handles rotation and invincibility flashing
  drawScore(ctx, score, highScore, canvas, groundHeight),
  drawScorePopups(ctx, scorePopups),  // Draw floating "+1" popups
  drawGameOver(ctx, canvas, score, highScore, isNewHighScore),
  drawMenu(ctx, canvas, highScore),   // Draw title screen
  drawPaused(ctx, canvas),            // Draw semi-transparent pause overlay
  applyScreenShake(ctx, screenShake), // Translate canvas by shake offset
};
```

### 9. ScreenShake

Manages screen shake effect triggered on collision.

```javascript
const ScreenShake = {
  framesRemaining: 0,    // Frames left in current shake (5-10)
  offsetX: 0,            // Current x offset in [-3, +3]
  offsetY: 0,            // Current y offset in [-3, +3]

  trigger(frames),       // Start shake with given frame count (5-10)
  update(),              // Decrement framesRemaining, generate new random offsets
  getOffset(),           // Returns { x: offsetX, y: offsetY }
  isActive(),            // Returns framesRemaining > 0
};
```

### 10. ParticleEmitter

Manages particle trail behind Ghosty during running state.

```javascript
const ParticleEmitter = {
  particles: [],

  emit(ghosty),          // Spawn new particle at Ghosty's trailing edge
  update(dt),            // Update particles: decrease lifetime, reduce alpha; remove expired (>300ms)
  getParticles(),        // Returns active particles array
  reset(),               // Clear all particles
};
```

### 11. ScorePopup Manager

Manages floating "+1" score popups.

```javascript
const ScorePopupManager = {
  popups: [],

  spawn(x, y),          // Create new popup at pipe position
  update(dt),           // Move up, fade out; remove expired (>500ms)
  getPopups(),          // Returns active popups array
  reset(),              // Clear all popups
};
```

## Data Models

### Ghosty State

```javascript
{
  x: number,          // Horizontal position (fixed at 20% of canvas width = 96px)
  y: number,          // Vertical position (center of sprite)
  prevY: number,      // Previous frame Y position (for render interpolation)
  width: number,      // Sprite width (from ghosty.png natural dimensions)
  height: number,     // Sprite height (from ghosty.png natural dimensions)
  velocity: number,   // Current vertical velocity in pixels/sec (negative = up)
  rotation: number,   // Current rotation angle in radians (used during tumble)
  invincibleUntil: number | null,  // Timestamp until which collisions are ignored
}
```

### Pipe_Pair

```javascript
{
  x: number,          // Horizontal position (left edge of pipe)
  gapY: number,       // Y-coordinate of the top of the gap
  gapHeight: number,  // Height of the gap (120-160px)
  width: number,      // Pipe width (40-60px, constant across all pipes)
  scored: boolean,    // Whether Ghosty has already passed this pair
  hasCloud: boolean,  // Whether this pair has a cloud obstacle in the gap
}
```

### Cloud_Obstacle

```javascript
{
  x: number,          // Horizontal position
  y: number,          // Vertical position within the pipe gap
  width: number,      // Cloud width
  height: number,     // Cloud height
  speed: number,      // Individual scroll speed (60%-140% of current pipe speed)
  alpha: number,      // Render opacity (between 0.4 and 0.7)
}
```

### Particle

```javascript
{
  x: number,          // Horizontal position
  y: number,          // Vertical position
  alpha: number,      // Current opacity (starts at 1, fades to 0)
  lifetime: number,   // Elapsed time since spawn (ms)
  maxLifetime: 300,   // Maximum lifetime before removal (ms)
}
```

### ScorePopup

```javascript
{
  x: number,          // Horizontal position
  y: number,          // Vertical position (moves upward over time)
  text: string,       // Display text ("+1")
  alpha: number,      // Current opacity (starts at 1, fades to 0)
  lifetime: number,   // Elapsed time since spawn (ms)
  maxLifetime: 500,   // Maximum lifetime before removal (ms)
  velocityY: number,  // Upward float speed (negative value)
}
```

### ScreenShake

```javascript
{
  framesRemaining: number,  // Frames left (0 = inactive, 5-10 when active)
  offsetX: number,          // Current X offset in pixels [-3, +3]
  offsetY: number,          // Current Y offset in pixels [-3, +3]
}
```

### Game State

```javascript
{
  state: 'menu' | 'running' | 'paused' | 'dying' | 'gameover',
  ghosty: GhostyState,
  pipes: PipePair[],
  clouds: CloudObstacle[],
  particles: Particle[],
  scorePopups: ScorePopup[],
  screenShake: ScreenShake,
  score: number,
  highScore: number,
  currentSpeed: number,               // Current pipe scroll speed (BASE_SPEED to MAX_SPEED)
  pipesPassedTotal: number,           // Total pipes passed this session
  pipesPassedSinceLastIncrease: number, // Counter reset every 5 pipes
  gameOverTimestamp: number | null,   // Used for 500ms input cooldown
  dyingTimestamp: number | null,      // Used for 500ms tumble animation timing
  musicEnabled: boolean,              // Background music toggle state
}
```

### Canvas Constants

```javascript
{
  WIDTH: 480,
  HEIGHT: 640,
  GROUND_HEIGHT: 50,       // Between 40-60px as required
  PLAYABLE_HEIGHT: 590,    // HEIGHT - GROUND_HEIGHT
}
```

## Correctness Properties

### Property 1: Momentum-conserving jump impulse

*For any* current vertical velocity of Ghosty, applying a jump impulse SHALL set the velocity to JUMP_VELOCITY × 0.8 if the current velocity is negative (ascending), or to exactly JUMP_VELOCITY if the current velocity is zero or positive (at rest or descending).

**Validates: Requirements 2.1, 2.6**

### Property 2: Gravity respects terminal velocity

*For any* current vertical velocity and any positive delta time, after applying gravitational acceleration, Ghosty's resulting velocity SHALL never exceed TERMINAL_VELOCITY.

**Validates: Requirements 2.3**

### Property 3: Pipe pair spacing invariant

*For any* sequence of generated Pipe_Pairs, the horizontal distance between consecutive Pipe_Pairs SHALL be between 200 and 300 pixels (inclusive).

**Validates: Requirements 3.1**

### Property 4: Pipe scrolling is linear

*For any* Pipe_Pair at position x and any positive delta time dt, after one update the pipe's new x-position SHALL equal x − (currentSpeed × dt).

**Validates: Requirements 3.2**

### Property 5: Generated gaps stay within playable bounds

*For any* generated Pipe_Pair, the gap height SHALL be between 120 and 160 pixels, gapY SHALL be ≥ 0, and gapY + gapHeight SHALL be ≤ PLAYABLE_HEIGHT.

**Validates: Requirements 3.3**

### Property 6: Off-screen pipes are removed

*For any* Pipe_Pair whose x + width < 0, after the next update that pipe SHALL no longer exist in the active pipes collection.

**Validates: Requirements 3.5**

### Property 7: Cloud obstacles stay within their pipe gap

*For any* Cloud_Obstacle, its bounding box SHALL be fully contained within the gap region of its associated Pipe_Pair.

**Validates: Requirements 3.6**

### Property 8: AABB overlap detection correctness

*For any* two axis-aligned bounding boxes A and B, `overlaps` SHALL return true if and only if A's x-range intersects B's x-range AND A's y-range intersects B's y-range.

**Validates: Requirements 4.1, 4.2**

### Property 9: Boundary collision detection correctness

*For any* Ghosty position, boundary collision SHALL be detected if and only if ghosty.y < 0 (ceiling) OR ghosty.y + height ≥ groundY (ground).

**Validates: Requirements 4.3, 4.4**

### Property 10: Score increments exactly once per pipe pair

*For any* Pipe_Pair that has not been scored and where Ghosty's center crosses the pipe's midpoint, score SHALL increment by 1 and scored SHALL become true. Already-scored pipes cause no change.

**Validates: Requirements 5.1**

### Property 11: Score display format

*For any* non-negative integers score and highScore, the formatted string SHALL equal `"Score: ${score} | High: ${highScore}"`.

**Validates: Requirements 5.2**

### Property 12: High score update logic

*For any* current score and stored high score, if current ≥ stored then stored becomes current; otherwise stored remains unchanged.

**Validates: Requirements 5.3**

### Property 13: Delta time capping

*For any* positive elapsed time, the effective delta time SHALL equal `min(elapsed, 50)` milliseconds.

**Validates: Requirements 8.2**

### Property 14: Cloud speed within parallax range

*For any* generated Cloud_Obstacle, cloud.speed SHALL be between currentSpeed × 0.6 and currentSpeed × 1.4.

**Validates: Requirements 3.7**

### Property 15: Cloud alpha within opacity range

*For any* generated Cloud_Obstacle, cloud.alpha SHALL be between 0.4 and 0.7 (inclusive).

**Validates: Requirements 7.5**

### Property 16: Momentum conservation factor

*For any* Ghosty state where velocity < 0, the applied impulse SHALL equal JUMP_VELOCITY × 0.8. Where velocity ≥ 0, the applied impulse SHALL equal JUMP_VELOCITY exactly.

**Validates: Requirements 2.6**

### Property 17: Progressive speed bounds

*For any* number of pipes passed, currentSpeed SHALL be ≥ BASE_SPEED and ≤ MAX_SPEED (250). Specifically: currentSpeed = min(BASE_SPEED + floor(pipesPassed / 5) × (BASE_SPEED × 0.05), MAX_SPEED).

**Validates: Requirements 3.8**

### Property 18: Invincibility duration

*For any* game state where currentTime < invincibleUntil, the CollisionDetector SHALL return { collided: false, reason: null } regardless of geometric overlap.

**Validates: Requirements 4.8**

### Property 19: Screen shake offset bounds

*For any* active ScreenShake state (framesRemaining > 0), after update(), offsetX and offsetY SHALL each be between -3 and +3 (inclusive).

**Validates: Requirements 10.4**

### Property 20: Particle lifetime removal

*For any* Particle with elapsed lifetime > 300ms, it SHALL be removed from the active collection on the next update. No active particle SHALL have lifetime > 300ms after an update.

**Validates: Requirements 10.5**

## Error Handling

### Asset Loading Failures

| Scenario | Handling |
|----------|----------|
| ghosty.png fails to load | Render a fallback colored rectangle at sprite dimensions; log warning |
| Sound files fail to load | Game continues without audio; methods become no-ops; log warning |
| Web Audio API unavailable | Score chime and background music disabled; game continues silently |

### localStorage Errors

| Scenario | Handling |
|----------|----------|
| localStorage unavailable (private browsing) | High score defaults to 0; save attempts silently ignored |
| Stored value is non-numeric or corrupted | Parse returns NaN → treat as 0 |
| localStorage quota exceeded | Save fails silently; current session score displays correctly |

### Runtime Errors

| Scenario | Handling |
|----------|----------|
| requestAnimationFrame unavailable | Fall back to setTimeout with 16ms interval |
| Audio play() rejected (autoplay policy) | Catch promise rejection silently; game continues without sound |
| Canvas context unavailable | Display error message in page body; do not start game loop |
| Web Audio oscillator creation fails | Score chime becomes no-op; log warning |

### Input Edge Cases

| Scenario | Handling |
|----------|----------|
| Rapid repeated input (key held down) | Only process keydown, ignore repeat; one jump per keydown |
| Input during 500ms cooldown | Ignored per Requirement 6.5 |
| Input during dying state | Ignored; no transitions until tumble completes |
| Pause during non-running states | Ignored; Escape/P only works in 'running' and 'paused' |
| Touch and click on same tap | event.preventDefault() on touchstart to avoid duplicates |

### Particle/Popup Edge Cases

| Scenario | Handling |
|----------|----------|
| Large number of particles | Cap max active particles at 50; oldest removed first |
| Score popup spawned off-screen | Created but naturally clipped by canvas bounds |

## Testing Strategy

### Unit Tests (Example-Based)

- **Initialization**: Canvas dimensions, ghosty starting position, initial state ('menu'), score display
- **State transitions**: Menu → Running → Paused → Running → Dying → GameOver → Running cycle
- **Audio triggers**: Jump on flap, game over on collision, score chime on increment, music toggle
- **Render order**: background → pipes → clouds → particles → ground → ghosty → popups → score → overlays
- **Tumble animation**: Rotation progresses from 0 to 2π over 500ms during dying state
- **Invincibility flashing**: Visibility toggles every 100ms
- **Pause behavior**: Game state unchanged during paused; dt reset on resume
- **Menu display**: Title, high score, "Press to Start"
- **Score popup**: "+1" at pipe position, floats up, fades over 500ms
- **Screen shake**: Offset values bounded, correct frame count
- **Particle trail**: Particles spawn, fade, and are removed after 300ms
- **Edge cases**: Empty localStorage, invalid values, input during cooldown/dying

**Framework**: Vitest + jsdom

### Property-Based Tests

**Library**: fast-check (100+ iterations per property)

| # | Property | Key Generators |
|---|----------|---------------|
| 1 | Momentum-conserving jump | `fc.float({min: -500, max: 500})` for velocity |
| 2 | Gravity respects terminal velocity | `fc.float()` for velocity, `fc.float({min: 0.001, max: 0.05})` for dt |
| 3 | Pipe pair spacing | `fc.array(fc.nat())` for spawn sequence |
| 4 | Pipe scrolling is linear | `fc.float()` for x, `fc.float({min: 0.001, max: 0.05})` for dt |
| 5 | Gaps within bounds | `fc.float({min: 0, max: 1})` for random seed |
| 6 | Off-screen pipes removed | `fc.float({max: -1})` for pipe x |
| 7 | Cloud within gap | Generated pipe pairs with clouds |
| 8 | AABB overlap | Two `fc.record({x, y, width, height})` |
| 9 | Boundary collision | `fc.float()` for ghosty.y |
| 10 | Score increments once | `fc.boolean()` for scored, `fc.float()` for positions |
| 11 | Score display format | `fc.nat()` for score and highScore |
| 12 | High score update | `fc.nat()` for both values |
| 13 | Delta time capping | `fc.float({min: 0.001, max: 0.2})` for elapsed |
| 14 | Cloud speed range | Generated clouds, verify within parallax range |
| 15 | Cloud alpha range | Generated clouds, verify [0.4, 0.7] |
| 16 | Momentum conservation | `fc.float({min: -500, max: 500})` for velocity |
| 17 | Progressive speed bounds | `fc.nat({max: 1000})` for pipes passed |
| 18 | Invincibility duration | `fc.float()` for timestamps; overlapping boxes |
| 19 | Screen shake bounds | `fc.nat({max: 20})` for framesRemaining |
| 20 | Particle lifetime removal | `fc.float({min: 0, max: 600})` for lifetime |

### Integration Tests

- Full game loop: menu → start → frames → collision → dying → game over → restart
- localStorage round-trip
- Visibility API pause/resume
- Progressive difficulty: 5+ pipes → speed increased
- Invincibility on restart: no collision for 1000ms
- Pause/resume cycle
- Screen shake on collision: correct frame count

### Test File Structure

```
tests/
├── unit/
│   ├── physics.test.js
│   ├── collision.test.js
│   ├── scoring.test.js
│   ├── obstacles.test.js
│   ├── renderer.test.js
│   ├── screen-shake.test.js
│   ├── particles.test.js
│   ├── score-popup.test.js
│   ├── audio.test.js
│   └── state-machine.test.js
├── properties/
│   ├── physics.prop.test.js
│   ├── collision.prop.test.js
│   ├── scoring.prop.test.js
│   ├── obstacles.prop.test.js
│   ├── screen-shake.prop.test.js
│   └── particles.prop.test.js
└── integration/
    └── game-loop.test.js
```
