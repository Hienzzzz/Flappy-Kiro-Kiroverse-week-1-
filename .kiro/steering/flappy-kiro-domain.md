# Flappy Kiro Domain — State, Sessions & Difficulty

## Game State Machine

### States and Allowed Transitions

```
menu     → running        (on player input)
running  → paused         (on Escape/P)
running  → dying          (on collision)
paused   → running        (on Escape/P, dt reset to 0)
dying    → gameover       (after 500ms tumble)
gameover → running        (on input after 500ms cooldown, with invincibility)
```

### State Behavior Matrix

| State | Physics | Scrolling | Collision | Input | Rendering |
|-------|---------|-----------|-----------|-------|-----------|
| menu | ❌ | ❌ | ❌ | flap → start | Menu overlay + idle bob |
| running | ✅ | ✅ | ✅ | flap, pause | Full game + HUD |
| paused | ❌ | ❌ | ❌ | unpause only | Frozen game + pause overlay |
| dying | ❌ | ❌ | ❌ | ❌ (blocked) | Tumble rotation + shake |
| gameover | ❌ | ❌ | ❌ | flap → restart (after 500ms) | Frozen + game over overlay |

### Transition Implementation

```javascript
function transitionTo(newState) {
  const prevState = gameState.state;
  gameState.state = newState;

  switch (newState) {
    case 'running':
      if (prevState === 'gameover') {
        resetGameState();
        gameState.ghosty.invincibleUntil = Date.now() + CONFIG.INVINCIBILITY_DURATION;
      }
      if (prevState === 'paused') {
        lastTime = performance.now(); // reset dt to avoid time jump
      }
      break;
    case 'dying':
      gameState.dyingTimestamp = Date.now();
      triggerScreenShake();
      break;
    case 'gameover':
      gameState.gameOverTimestamp = Date.now();
      AudioManager.playGameOver();
      ScoreManager.checkAndUpdateHigh();
      break;
  }
}
```

## Ghosty Behavior Patterns

### Ghosty Lifecycle by State

| State | Position | Velocity | Visual |
|-------|----------|----------|--------|
| menu | Fixed center, idle bob | 0 | Normal sprite + bob offset |
| running | Physics-driven | Gravity + jumps | Normal / flap squish / invincibility flash |
| dying | Frozen at collision | 0 | Tumble rotation (0 → 2π over 500ms) |
| gameover | Frozen at final rotation | 0 | Full rotation, static |
| restart | Reset to start position | 0 | Flashing (invincibility) |

### Starting Position

```javascript
const GHOSTY_START = {
  x: CONFIG.CANVAS_WIDTH * 0.2,  // 96px from left
  y: (CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT) / 2, // centered in playable area
  velocity: 0,
  prevY: (CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT) / 2,
  rotation: 0,
  invincibleUntil: null,
};
```

### Collision Response

When collision is detected during running state:

1. `transitionTo('dying')` — state change
2. Ghosty position FREEZES — no more physics updates
3. Ghosty rotation begins (tumble animation)
4. Screen shake triggers (5–10 frames)
5. After 500ms → `transitionTo('gameover')`
6. Game over sound plays
7. High score check + persist
8. Game over overlay renders

No "bounce" or "push back" — Ghosty simply stops and rotates in place.

## Score Persistence

### localStorage Key

```javascript
const HIGH_SCORE_KEY = 'flappyKiroHighScore';
```

### Read Pattern

```javascript
function loadHighScore() {
  try {
    const stored = localStorage.getItem(HIGH_SCORE_KEY);
    const parsed = parseInt(stored, 10);
    return Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
  } catch {
    return 0; // private browsing or quota error
  }
}
```

### Write Pattern

```javascript
function saveHighScore(score) {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, score.toString());
  } catch {
    // silently ignore — localStorage may be unavailable
  }
}
```

### When to Persist

- **On game over ONLY** — never during gameplay.
- Check: `if (currentScore >= highScore)` → save and set `isNewHighScore = true`.
- The `>=` comparison means tying the high score counts as a new record.

### Display Rules

| State | Score Display |
|-------|--------------|
| menu | "High Score: X" (center of screen) |
| running | "Score: X \| High: Y" (bottom HUD) |
| gameover | "Score: X" + "Best: Y" + optional "New High Score!" |

## Difficulty Progression

### Speed Scaling Formula

```javascript
currentSpeed = Math.min(
  CONFIG.BASE_SPEED + Math.floor(pipesPassedTotal / CONFIG.PIPES_PER_INCREMENT) * (CONFIG.BASE_SPEED * CONFIG.SPEED_INCREMENT),
  CONFIG.MAX_SPEED
);
```

### Progression Table

| Pipes Passed | Speed (px/s) | Increase |
|---|---|---|
| 0–4 | 120 | base |
| 5–9 | 126 | +5% |
| 10–14 | 132 | +5% |
| 15–19 | 138 | +5% |
| 20–24 | 144 | +5% |
| ... | ... | ... |
| 105–109 | 250 | cap reached |
| 110+ | 250 | no further increase |

### What Scales

- **Pipe scroll speed**: increases as above.
- **Cloud scroll speed**: individual speed = currentSpeed × random(0.6, 1.4) — automatically scales with difficulty.
- **Gap size**: FIXED at 140px — does NOT decrease with difficulty.
- **Pipe spacing**: FIXED at 350px — does NOT decrease with difficulty.
- **Gravity/jump**: FIXED — physics never change.

### Reset on Game Over

```javascript
function resetDifficulty(gameState) {
  gameState.currentSpeed = CONFIG.BASE_SPEED;
  gameState.pipesPassedTotal = 0;
  gameState.pipesPassedSinceLastIncrease = 0;
}
```

## Obstacle Generation Rules

### Pipe Pair Lifecycle

```
acquire from pool → position off-screen right → scroll left → score when passed → release to pool when off-screen left
```

### Spawn Trigger

```javascript
// Spawn when distance from last pipe ≥ SPAWN_INTERVAL
if (rightmostPipeX <= CONFIG.CANVAS_WIDTH) {
  const newPipe = pipePool.acquire();
  newPipe.x = rightmostPipeX + CONFIG.SPAWN_INTERVAL; // 350px gap
  newPipe.gapY = randomGapY();
  newPipe.gapHeight = CONFIG.GAP_SIZE;
  newPipe.width = CONFIG.PIPE_WIDTH;
  newPipe.scored = false;
  newPipe.hasCloud = Math.random() < CONFIG.CLOUD_CHANCE;
  newPipe.active = true;
}
```

### Gap Y Randomization

```javascript
function randomGapY() {
  const margin = 60; // minimum distance from top/bottom
  const minY = margin;
  const maxY = CONFIG.CANVAS_HEIGHT - CONFIG.GROUND_HEIGHT - CONFIG.GAP_SIZE - margin;
  return minY + Math.random() * (maxY - minY);
}
```

- Gap is always at least 60px from top edge.
- Gap is always at least 60px from ground bar.
- This prevents impossible-to-reach or trivially-easy gaps.

### Pipe Removal

```javascript
if (pipe.x + pipe.width < 0) {
  pipePool.release(pipe);
  // associated cloud (if any) also released
}
```

### Cloud Rules

- 30% chance per pipe pair.
- Cloud positioned randomly WITHIN the gap area.
- Cloud scrolls at its own speed (parallax effect).
- Cloud has its own alpha (depth perception).
- Cloud collision is circle-vs-rect, same as pipes.

## Game Session Management

### Full Session Flow

```
1. Page load → load high score from localStorage
2. Enter 'menu' state → display title, high score, "Press to Start"
3. Player input → 'running' state → game begins
4. Gameplay loop (scoring, obstacles, physics)
5. Collision → 'dying' → tumble 500ms → 'gameover'
6. Persist high score if beaten
7. Display game over overlay (score, best, "New High Score!" if applicable)
8. Player input (after 500ms) → 'running' with invincibility → back to step 4
```

### Reset Procedure (on restart)

```javascript
function resetGameState() {
  // Ghosty
  Object.assign(gameState.ghosty, GHOSTY_START);

  // Obstacles
  pipePool.releaseAll();
  cloudPool.releaseAll();

  // Effects
  particlePool.releaseAll();
  popupPool.releaseAll();
  screenShake.framesRemaining = 0;
  screenShake.offsetX = 0;
  screenShake.offsetY = 0;

  // Score
  gameState.score = 0;

  // Difficulty
  resetDifficulty(gameState);

  // Timestamps
  gameState.dyingTimestamp = null;
  gameState.gameOverTimestamp = null;
}
```

### What is NOT reset:
- High score (persisted across sessions).
- Music toggle state.
- Audio context.
- Canvas/sprite references.

## Pause Behavior

### Enter Pause

```javascript
// Only from 'running' state
if (gameState.state === 'running' && (key === 'Escape' || key === 'p')) {
  transitionTo('paused');
}
```

### During Pause

- Game loop KEEPS RUNNING (for rendering the pause overlay).
- Update phase is SKIPPED (no physics, no scrolling, no collision).
- All entity positions frozen in place.
- Semi-transparent overlay + "Paused" text rendered.

### Resume

```javascript
if (gameState.state === 'paused' && (key === 'Escape' || key === 'p')) {
  lastTime = performance.now(); // prevent dt jump
  transitionTo('running');
}
```

### Auto-Pause (Tab Visibility)

```javascript
document.addEventListener('visibilitychange', () => {
  if (document.hidden && gameState.state === 'running') {
    transitionTo('paused');
  }
});
```

- Losing focus auto-pauses.
- Regaining focus does NOT auto-resume — player must press Escape/P.

## Invincibility After Restart

### Purpose
Gives the player 1 second to orient themselves after restart. Without this, the first pipe could be immediately in collision range.

### Implementation

```javascript
// On restart:
gameState.ghosty.invincibleUntil = Date.now() + CONFIG.INVINCIBILITY_DURATION; // 1000ms

// In collision check:
if (Date.now() < gameState.ghosty.invincibleUntil) {
  return { collided: false, reason: null }; // skip ALL checks
}
```

### Visual Feedback
- Ghosty flashes: visible every other 100ms interval.
- Flash is purely cosmetic — hitbox doesn't exist during invincibility anyway.
- Flash stops instantly when invincibility expires.

## Game Over Cooldown

### Purpose
Prevents accidental restart from the same input that caused game over (e.g., player was mashing spacebar).

### Implementation

```javascript
// On game over input:
const elapsed = Date.now() - gameState.gameOverTimestamp;
if (elapsed < CONFIG.GAME_OVER_COOLDOWN) {
  return; // ignore input during cooldown
}
// Otherwise: restart
transitionTo('running');
```

- 500ms window where all input is ignored.
- After 500ms, any flap input triggers restart.
