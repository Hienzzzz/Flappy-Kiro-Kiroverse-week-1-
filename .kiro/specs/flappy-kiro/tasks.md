# Implementation Plan: Flappy Kiro

## Overview

This plan implements a browser-based Flappy Bird-style game using HTML5 Canvas and vanilla JavaScript. The enhanced game features a ghost character navigating through pipe obstacles with progressive difficulty, momentum-conserving physics, a full state machine (Menu → Running → Paused → Dying → GameOver), rich audio/visual feedback (screen shake, particle trail, score popups, score chime, background music), and invincibility on restart. Implementation follows an incremental approach: project structure, then core mechanics, obstacles, collision, scoring, visual effects, state management, and final integration.

## Tasks

- [ ] 1. Set up project structure and testing infrastructure
  - [ ] 1.1 Create index.html with canvas element and script tags
    - Create the HTML file with a 480×640 canvas element
    - Link config.js and game.js scripts as modules
    - _Requirements: 1.1_

  - [ ] 1.2 Create config.js with all tunable game constants
    - Create config.js exporting a single CONFIG object containing all numeric parameters grouped by category: Canvas, Physics, Ghosty, Obstacles, Collision/Invincibility, Timing, Screen Shake, Particles, Score Popup, Audio, Object Pools
    - Physics values: GRAVITY=800, JUMP_VELOCITY=-300, TERMINAL_VELOCITY=500, MOMENTUM_FACTOR=0.8
    - Ghosty values: SPRITE_WIDTH=32, SPRITE_HEIGHT=32, HITBOX_RADIUS=12
    - Obstacle values: BASE_SPEED=120, MAX_SPEED=250, GAP_SIZE=140, PIPE_WIDTH=50, SPAWN_INTERVAL=350
    - Reference: game-config.json in spec folder for complete parameter list
    - All components will import from this file; no magic numbers in game logic
    - _Requirements: N/A (architecture)_

  - [ ] 1.3 Create game.js module skeleton with all component stubs
    - Import CONFIG from config.js
    - Define the module structure with GameEngine, InputHandler, PhysicsEngine, ObstacleGenerator, CollisionDetector, ScoreManager, AudioManager, Renderer, ScreenShake, ParticleEmitter, and ScorePopupManager as objects with stub methods
    - Derive canvas constants from CONFIG (WIDTH, HEIGHT, GROUND_HEIGHT, PLAYABLE_HEIGHT)
    - Define the game state object with initial values including state: 'menu', particles, scorePopups, screenShake, currentSpeed: CONFIG.BASE_SPEED, pipesPassedTotal, pipesPassedSinceLastIncrease, dyingTimestamp, musicEnabled: CONFIG.MUSIC_ENABLED_DEFAULT
    - _Requirements: 1.1, 1.6, 9.1_

  - [ ] 1.4 Set up Vitest and fast-check test infrastructure
    - Initialize package.json with vitest and fast-check as dev dependencies
    - Create vitest.config.js with jsdom environment
    - Create the tests/ directory structure (unit/, properties/, integration/)
    - _Requirements: N/A (testing infrastructure)_

- [ ] 2. Implement core game loop and state machine
  - [ ] 2.1 Implement GameEngine with full state machine (Menu, Running, Paused, Dying, GameOver)
    - Implement `init(canvas)` to set up canvas context, load ghosty.png, and enter Menu state
    - Implement the requestAnimationFrame loop with delta time calculation and 50ms cap
    - Implement state transitions: Menu → Running, Running → Paused, Paused → Running, Running → Dying, Dying → GameOver (after 500ms), GameOver → Running (restart with invincibility)
    - Implement `pause()`/`resume()` with dt reset to zero on resume
    - Implement document visibilitychange to auto-pause when tab loses focus
    - On restart: set ghosty.invincibleUntil = Date.now() + 1000
    - _Requirements: 1.1, 1.6, 8.1, 8.2, 8.3, 8.4, 8.5, 9.1, 9.2, 9.3, 9.4, 9.5, 4.7, 4.8_

  - [ ] 2.2 Implement InputHandler with spacebar, click, touch, Escape, and P key support
    - Attach keydown (spacebar, Escape, P), mousedown, and touchstart listeners to canvas
    - Normalize spacebar/click/touch into a "flap" callback; Escape/P into a "pause" callback
    - Implement enable/disable for the 500ms game-over cooldown and dying state
    - Prevent duplicate touch+click firing with event.preventDefault on touchstart
    - Handle key repeat by ignoring events where `event.repeat` is true
    - Ignore Escape/P when state is not 'running' or 'paused'
    - _Requirements: 2.1, 2.2, 2.5, 6.4, 6.5, 9.3, 9.5_

  - [ ] 2.3 Implement Renderer with correct z-order and all overlays
    - Implement drawBackground (solid light blue fill)
    - Implement drawPipes (green filled rectangles)
    - Implement drawClouds: set ctx.globalAlpha per cloud's alpha value, draw white rectangle, restore alpha
    - Implement drawParticles: draw small white circles with individual alpha
    - Implement drawGround (dark blue/grey bar, 50px height, full width)
    - Implement drawGhosty with rotation support (tumble animation) and invincibility flashing (toggle visibility every 100ms)
    - Implement drawScore (format: "Score: X | High: Y" at bottom of canvas)
    - Implement drawScorePopups (floating "+1" text with fade)
    - Implement drawMenu (title "Flappy Kiro", high score, "Press to Start")
    - Implement drawPaused (semi-transparent overlay with "Paused" text)
    - Implement drawGameOver (centered "Game Over", final score, high score, "New High Score!" if applicable, "Press to Restart")
    - Implement applyScreenShake (translate canvas by shake offset)
    - Enforce z-order: background → pipes → clouds → particles → ground → ghosty → popups → score → overlays
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 9.1, 9.4, 9.6, 9.7, 4.9, 10.4, 10.5, 10.6_

- [ ] 3. Implement physics with momentum conservation and interpolation
  - [ ] 3.1 Implement PhysicsEngine with gravity, momentum-conserving jump, and render interpolation
    - Implement `applyGravity(ghosty, dt)`: store prevY = ghosty.y, velocity += CONFIG.GRAVITY(800) × dt capped at CONFIG.TERMINAL_VELOCITY(500), update y position
    - Implement `applyJump(ghosty)`: if velocity < 0, set velocity to CONFIG.JUMP_VELOCITY(-300) × CONFIG.MOMENTUM_FACTOR(0.8); else set velocity to CONFIG.JUMP_VELOCITY(-300)
    - Implement `reset(ghosty)`: return to starting position (x=96, y centered in playable area) with zero velocity, prevY = y
    - Implement `lerp(prevY, currentY, alpha)`: return prevY + (currentY - prevY) × alpha for sub-frame smoothing
    - Constants from CONFIG: GRAVITY=800, JUMP_VELOCITY=-300, TERMINAL_VELOCITY=500, MOMENTUM_FACTOR=0.8
    - _Requirements: 2.1, 2.2, 2.3, 2.6, 2.7_

  - [ ]* 3.2 Write property tests for physics (Properties 1, 2, 13, 16)
    - **Property 1: Momentum-conserving jump impulse** — If velocity < 0: applyJump sets velocity to JUMP_VELOCITY × 0.8; if velocity ≥ 0: sets to JUMP_VELOCITY
    - **Property 2: Gravity respects terminal velocity** — For any velocity and positive dt, resulting velocity never exceeds TERMINAL_VELOCITY
    - **Property 13: Delta time capping** — For any positive elapsed time, effective dt equals min(elapsed, 50ms)
    - **Property 16: Momentum conservation factor** — For any negative velocity, impulse equals JUMP_VELOCITY × 0.8; for non-negative, equals JUMP_VELOCITY exactly
    - **Validates: Requirements 2.1, 2.3, 2.6, 8.2**

- [ ] 4. Implement AudioManager with Web Audio API score chime and music
  - [ ] 4.1 Implement AudioManager with preloading, chime, and background music
    - Implement `init()` to preload jump.wav and game_over.wav using Audio objects; create Web Audio API AudioContext
    - Implement `playJump()` and `playGameOver()` with autoplay policy error handling
    - Implement `playScoreChime()` using Web Audio API oscillator (short tone)
    - Implement `playBackgroundMusic()` and `stopBackgroundMusic()` for optional looping music
    - Implement `toggleMusic()` and `isMusicPlaying()`
    - If audio/Web Audio fails to load, methods become no-ops
    - _Requirements: 1.3, 2.4, 6.1, 10.1, 10.2, 10.3_

- [ ] 5. Checkpoint
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 6. Implement obstacle generation with progressive difficulty
  - [ ] 6.1 Implement ObstacleGenerator with pipe spawning, cloud placement, and speed scaling
    - Implement pipe spawning at fixed interval of 350px off the right edge
    - Implement random gap positioning (140px gap, fully within playable area)
    - Implement cloud obstacle placement in ~30% of pipe gaps; assign each cloud a random speed (60%-140% of currentSpeed) and alpha (0.4-0.7)
    - Implement pipe scrolling at currentSpeed using delta time
    - Implement cloud scrolling using each cloud's individual speed
    - Implement off-screen pipe/cloud removal (x + width < 0)
    - Implement progressive difficulty: `onPipePassed()` increments counter; every 5 pipes, increase currentSpeed by 5% of BASE_SPEED, capped at MAX_SPEED (250 px/s)
    - Constants from CONFIG: BASE_SPEED=120, MAX_SPEED=250, SPEED_INCREMENT=0.05, PIPES_PER_INCREMENT=5, GAP_SIZE=140, PIPE_WIDTH=50, SPAWN_INTERVAL=350
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 7.4, 7.5_

  - [ ]* 6.2 Write property tests for obstacles (Properties 3, 4, 5, 6, 7, 14, 15, 17)
    - **Property 3: Pipe pair spacing invariant** — Consecutive pipe pairs are exactly 350px apart horizontally
    - **Property 4: Pipe scrolling is linear** — New x equals x − (currentSpeed × dt)
    - **Property 5: Generated gaps within playable bounds** — Gap height 120-160px, gapY ≥ 0, gapY + gapHeight ≤ PLAYABLE_HEIGHT
    - **Property 6: Off-screen pipes removed** — Pipes with x + width < 0 are removed after update
    - **Property 7: Cloud within gap bounds** — Cloud bounding box fully inside its pipe gap
    - **Property 14: Cloud speed within parallax range** — cloud.speed between currentSpeed × 0.6 and currentSpeed × 1.4
    - **Property 15: Cloud alpha within opacity range** — cloud.alpha between 0.4 and 0.7
    - **Property 17: Progressive speed bounds** — currentSpeed = min(BASE_SPEED + floor(pipesPassed / 5) × (BASE_SPEED × 0.05), MAX_SPEED)
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.5, 3.6, 3.7, 3.8, 7.5**

- [ ] 7. Implement collision detection with circular hitbox and invincibility
  - [ ] 7.1 Implement CollisionDetector with circle-vs-rectangle overlap and boundary checks
    - Implement `getCircle(ghosty)` returning { cx, cy, radius } where radius = min(width, height) / 2
    - Implement `getRect(entity)` returning { x, y, width, height } for pipes/clouds
    - Implement `circleRectOverlap(circle, rect)`: find closest point on rect to circle center using clamping, return true if squared distance ≤ radius²
    - Implement `checkCollision(ghostyCircle, pipes, clouds, canvasHeight, groundY, invincibleUntil, currentTime)` using circle-rect for pipes/clouds, and center ± radius for ground/ceiling
    - If currentTime < invincibleUntil, return { collided: false, reason: null } immediately
    - Return collision result with reason: 'pipe' | 'cloud' | 'ground' | 'ceiling' | null
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.8_

  - [ ]* 7.2 Write property tests for collision (Properties 8, 9, 18, 21)
    - **Property 8: Circle-rectangle overlap correctness** — circleRectOverlap returns true iff distance from circle center to closest point on rect ≤ radius
    - **Property 9: Boundary collision correctness** — Ground: cy + radius ≥ groundY; Ceiling: cy - radius ≤ 0
    - **Property 18: Invincibility duration** — If currentTime < invincibleUntil, checkCollision returns { collided: false, reason: null }
    - **Property 21: Circle-rect overlap algorithm** — Verify closest point clamping and squared distance comparison
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.8**

- [ ] 8. Implement scoring system
  - [ ] 8.1 Implement ScoreManager with localStorage persistence
    - Implement `init()` to load high score from localStorage (default to 0 if missing or NaN)
    - Implement `increment()` to add 1 to current score
    - Implement `checkAndUpdateHigh()` to persist new high score if current ≥ stored; return isNewHigh boolean
    - Implement `reset()` to set current score to 0
    - Handle localStorage errors silently (private browsing, quota exceeded)
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

  - [ ]* 8.2 Write property tests for scoring (Properties 10, 11, 12)
    - **Property 10: Score increments exactly once per pipe pair** — Unscored pipe crossed → score +1, scored flag true; already scored pipe → no change
    - **Property 11: Score display format** — For any score and highScore, output equals "Score: ${score} | High: ${highScore}"
    - **Property 12: High score update logic** — If current ≥ stored, stored becomes current; otherwise unchanged
    - **Validates: Requirements 5.1, 5.2, 5.3**

- [ ] 9. Checkpoint
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 10. Implement visual effects (ScreenShake, ParticleEmitter, ScorePopupManager)
  - [ ] 10.1 Implement ScreenShake component
    - Implement `trigger(frames)` to start shake with 5-10 frame count
    - Implement `update()` to decrement framesRemaining and generate new random offsets in [-3, +3] range
    - Implement `getOffset()` returning { x: offsetX, y: offsetY }
    - Implement `isActive()` returning framesRemaining > 0
    - _Requirements: 10.4_

  - [ ] 10.2 Implement ParticleEmitter component
    - Implement `emit(ghosty)` to spawn new particle at Ghosty's trailing edge (white dot, alpha=1)
    - Implement `update(dt)` to increase lifetime, reduce alpha proportionally, remove particles with lifetime > 300ms
    - Implement `getParticles()` and `reset()`
    - Cap max active particles at 50
    - _Requirements: 10.5_

  - [ ] 10.3 Implement ScorePopupManager component
    - Implement `spawn(x, y)` to create "+1" popup at pipe position with alpha=1
    - Implement `update(dt)` to move popup upward, reduce alpha, remove after 500ms lifetime
    - Implement `getPopups()` and `reset()`
    - _Requirements: 10.6_

  - [ ]* 10.4 Write property tests for visual effects (Properties 19, 20)
    - **Property 19: Screen shake offset bounds** — For any active shake, offsetX and offsetY each between -3 and +3 inclusive
    - **Property 20: Particle lifetime removal** — After update, no active particle has lifetime > 300ms
    - **Validates: Requirements 10.4, 10.5**

- [ ] 11. Implement object pooling and rendering optimizations
  - [ ] 11.1 Implement ObjectPool utility
    - Create a generic ObjectPool with `create(factory, initialSize)`, `acquire()`, `release(obj)`, and `releaseAll(activeList)` methods
    - Pre-allocate pools for Pipe_Pairs (initial size: 10), Cloud_Obstacles (initial size: 5), and Particles (initial size: CONFIG.PARTICLE_MAX_COUNT)
    - Update ObstacleGenerator to acquire/release from pipe and cloud pools instead of push/splice
    - Update ParticleEmitter to acquire/release from particle pool instead of creating new objects
    - _Requirements: 8.6_

  - [ ] 11.2 Implement batched rendering in Renderer
    - Batch all pipe draw calls into a single pass (set fillStyle once, draw all rects)
    - Batch all cloud draw calls (set globalAlpha per cloud, but minimize save/restore by grouping)
    - Batch all particle draw calls (single beginPath, multiple arc calls, single fill)
    - Batch all score popup draw calls into a single pass
    - _Requirements: 8.7_

  - [ ]* 11.3 Write property tests for object pool (Property 22)
    - **Property 22: Object pool conservation** — For any sequence of acquire/release, total objects (active + pooled) stays constant (or grows by 1 on pool exhaustion)
    - **Validates: Requirements 8.6**

- [ ] 12. Implement dying state with tumble animation
  - [ ] 12.1 Implement tumble/spin animation and dying-to-game-over transition
    - On collision: set state to 'dying', record dyingTimestamp, trigger ScreenShake (5-10 frames)
    - During dying state: rotate Ghosty sprite from 0 to 2π over 500ms
    - After 500ms: transition to 'gameover' state, record gameOverTimestamp, play game_over.wav
    - Disable all input during dying state
    - _Requirements: 4.7, 6.1, 6.2, 10.4_

  - [ ] 12.2 Implement invincibility flashing on restart
    - On restart (GameOver → Running): set invincibleUntil = Date.now() + 1000
    - During invincibility period: toggle Ghosty visibility every 100ms (flash effect)
    - After invincibility expires: render Ghosty normally
    - _Requirements: 4.8, 4.9_

- [ ] 13. Checkpoint
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 14. Wire all components together and implement full game flow
  - [ ] 14.1 Integrate all components in GameEngine update/render cycle
    - Wire InputHandler flap callback to PhysicsEngine.applyJump, AudioManager.playJump, and state transition (Menu → Running on first input)
    - Wire InputHandler pause callback to GameEngine.pause/resume
    - Wire GameEngine.update to call: PhysicsEngine.applyGravity, ObstacleGenerator.update, CollisionDetector.checkCollision, ParticleEmitter.emit + update, ScorePopupManager.update, ScreenShake.update
    - Wire scoring trigger: when ghosty center crosses pipe midpoint → ScoreManager.increment, AudioManager.playScoreChime, ScorePopupManager.spawn, ObstacleGenerator.onPipePassed
    - Wire GameEngine.render to call Renderer methods with applyScreenShake, in correct z-order
    - Use PhysicsEngine.lerp for Ghosty render position
    - _Requirements: 8.3, 2.1, 2.2, 2.4, 2.7, 5.1, 10.1, 10.5, 10.6_

  - [ ] 14.2 Implement game over flow with enhanced overlay
    - On collision → dying → gameover: display "Game Over", final score, high score, "New High Score!" if applicable, "Press to Restart"
    - Record gameOverTimestamp; disable input for 500ms after entering gameover
    - On restart input after cooldown: reset ghosty, clear pipes/clouds/particles/popups, reset score, reset speed, set invincibility, enter running state
    - Update high score on game over via ScoreManager.checkAndUpdateHigh
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 5.3, 9.6, 9.7_

  - [ ] 14.3 Implement error handling and fallbacks
    - Add fallback colored rectangle if ghosty.png fails to load
    - Add setTimeout fallback if requestAnimationFrame is unavailable
    - Add error handling for canvas context unavailable (display message in page body)
    - Ensure audio/Web Audio failures are caught and silenced
    - _Requirements: 1.1, 1.3, 8.1_

  - [ ]* 14.4 Write integration tests for full game loop
    - Test menu → start → frames → collision → dying (500ms) → game over → restart cycle
    - Test localStorage round-trip (save and retrieve high score)
    - Test visibility API pause/resume with dt reset
    - Test progressive difficulty: pass 5+ pipes → speed increases
    - Test invincibility on restart: no collision for 1000ms
    - Test pause/resume cycle (Escape/P)
    - Test screen shake triggers on collision with correct frame count
    - Test particle trail spawns during running state and cleans up
    - Test object pool: no new allocations during steady-state gameplay
    - _Requirements: 8.4, 8.5, 8.6, 8.7, 5.4, 3.8, 4.8, 9.3, 9.5, 10.4, 10.5_

- [ ] 15. Final checkpoint
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document (Properties 1-22)
- Unit tests validate specific examples and edge cases
- The game uses vanilla JavaScript with no build tools — config.js + game.js + index.html
- Vitest + fast-check are dev-only dependencies for testing; the game itself has zero runtime dependencies
- State machine: Menu → Running → Paused/Dying → GameOver → Running
- Progressive difficulty: speed increases 5% of BASE_SPEED every 5 pipes, capped at 250px/s
- Collision: Circular hitbox for Ghosty, rectangular bounds for pipes/clouds
- Performance: Object pooling for pipes/clouds/particles; batched draw calls; 60 FPS target
- Invincibility: 1000ms after restart with 100ms flash toggle
- Tumble animation: 500ms rotation during dying state before game over screen

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.4"] },
    { "id": 1, "tasks": ["1.3"] },
    { "id": 2, "tasks": ["2.1", "2.2", "2.3", "4.1"] },
    { "id": 3, "tasks": ["3.1", "6.1", "8.1"] },
    { "id": 4, "tasks": ["3.2", "6.2", "7.1", "8.2"] },
    { "id": 5, "tasks": ["7.2", "10.1", "10.2", "10.3"] },
    { "id": 6, "tasks": ["10.4", "11.1", "11.2"] },
    { "id": 7, "tasks": ["11.3", "12.1", "12.2"] },
    { "id": 8, "tasks": ["14.1"] },
    { "id": 9, "tasks": ["14.2", "14.3"] },
    { "id": 10, "tasks": ["14.4"] }
  ]
}
```
