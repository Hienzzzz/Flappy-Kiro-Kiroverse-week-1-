# Visual Design & Audio-Visual Feedback — Flappy Kiro

## Color Palette

| Element | Color | Hex | Notes |
|---------|-------|-----|-------|
| Sky background | Light blue | #87CEEB | Solid fill, no gradient |
| Ground bar | Dark blue-grey | #2C3E50 | 50px height, full width |
| Pipes | Green | #2ECC40 | Filled rectangles, 50px wide |
| Clouds | White | #FFFFFF | Alpha 0.4–0.7 per cloud |
| Ghosty | Sprite | — | 32×32px from ghosty.png |
| Particles | White | #FFFFFF | 3px radius circles, fading alpha |
| Text (general) | White | #FFFFFF | System sans-serif |
| Text (high score) | Gold | #FFD700 | "New High Score!" only |
| Overlays | Black | #000000 | Alpha 0.5 (pause) or 0.6 (game over) |

## Render Order (Z-Index)

Draw back-to-front every frame, after applying screen shake translation:

```
1. Background (solid sky fill)
2. Pipes (batched green rects)
3. Clouds (batched semi-transparent rects)
4. Particles (batched white circles with alpha)
5. Ground bar (solid dark rect)
6. Ghosty (sprite with rotation/flash)
7. Score popups (floating "+1" text)
8. Score display (bottom HUD text)
9. Overlays (menu / pause / game over)
```

Never draw elements out of order. Each layer fully occludes or blends with layers behind it.

## Sprite Rendering

### Ghosty Sprite

```javascript
// Normal rendering (no rotation, no flash)
ctx.drawImage(ghostySprite, ghosty.x - 16, renderY - 16, 32, 32);

// With rotation (dying state tumble)
ctx.save();
ctx.translate(ghosty.x, renderY);
ctx.rotate(ghosty.rotation);
ctx.drawImage(ghostySprite, -16, -16, 32, 32);
ctx.restore();

// With invincibility flash
const elapsed = Date.now() - restartTimestamp;
const visible = Math.floor(elapsed / CONFIG.INVINCIBILITY_FLASH_INTERVAL) % 2 === 0;
if (visible) {
  ctx.drawImage(ghostySprite, ghosty.x - 16, renderY - 16, 32, 32);
}
```

### Sprite Fallback

If ghosty.png fails to load, render a colored circle as placeholder:

```javascript
if (!ghostySprite) {
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(ghosty.x, renderY, 12, 0, Math.PI * 2);
  ctx.fill();
}
```

## Animation Systems

### Flap Squish Animation

A brief Y-scale transform on jump input to convey effort:

```javascript
const FLAP_FRAMES = [
  { scaleY: 0.85, duration: 50 },  // squish down
  { scaleY: 1.15, duration: 50 },  // stretch up
  { scaleY: 1.0,  duration: 50 },  // return to normal
];

// Render with squish
ctx.save();
ctx.translate(ghosty.x, renderY);
ctx.scale(1.0, currentScaleY);
ctx.drawImage(ghostySprite, -16, -16, 32, 32);
ctx.restore();
```

- Total duration: 150ms.
- Only cosmetic — hitbox radius stays constant.
- Don't start a new squish if one is already playing (ignore rapid inputs).

### Tumble / Death Rotation

```javascript
const elapsed = Date.now() - dyingTimestamp;
const progress = Math.min(elapsed / CONFIG.TUMBLE_DURATION, 1.0);
ghosty.rotation = progress * Math.PI * 2; // full 360° over 500ms
```

- Linear rotation — no easing.
- Ghosty stays at collision position (no gravity during dying state).
- After 500ms (progress = 1.0), transition to game over state.

### Idle Bob (Menu State)

Subtle floating animation when Ghosty is on the menu screen:

```javascript
const bobAmplitude = 4; // pixels
const bobSpeed = 2;     // cycles per second
const offsetY = Math.sin(Date.now() / 1000 * bobSpeed * Math.PI * 2) * bobAmplitude;
// Apply offsetY to render position on menu screen only
```

## Particle Effects

### Trail Particles (Running State)

```javascript
// Emit one particle per frame
function emitTrailParticle(ghosty) {
  const p = particlePool.acquire();
  p.x = ghosty.x - 16;                          // trailing edge of sprite
  p.y = ghosty.y + (Math.random() - 0.5) * 8;  // ±4px vertical spread
  p.alpha = 0.8;
  p.lifetime = 0;
  p.active = true;
}
```

### Particle Rendering (Batched)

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

### Particle Lifecycle

```javascript
function updateParticles(dt) {
  const dtMs = dt * 1000;
  for (const p of particles) {
    if (!p.active) continue;
    p.lifetime += dtMs;
    p.alpha = 0.8 * (1 - p.lifetime / CONFIG.PARTICLE_LIFETIME);
    if (p.lifetime >= CONFIG.PARTICLE_LIFETIME) {
      particlePool.release(p); // recycle, don't delete
    }
  }
}
```

- Max 50 active particles (CONFIG.PARTICLE_MAX_COUNT).
- 300ms lifetime, linear alpha fade from 0.8 to 0.
- Particles don't move — they stay where spawned and fade in place (Ghosty moves away from them).

## Score Popups

### Spawn

```javascript
function spawnScorePopup(pipeX, ghostyY) {
  const popup = popupPool.acquire();
  popup.x = pipeX;
  popup.y = ghostyY - 20; // slightly above Ghosty
  popup.alpha = 1.0;
  popup.lifetime = 0;
  popup.active = true;
}
```

### Update

```javascript
function updatePopups(dt) {
  const dtMs = dt * 1000;
  for (const popup of popups) {
    if (!popup.active) continue;
    popup.lifetime += dtMs;
    popup.y += CONFIG.POPUP_VELOCITY_Y * dt; // float upward (-60 px/s)
    popup.alpha = 1 - popup.lifetime / CONFIG.POPUP_LIFETIME;
    if (popup.lifetime >= CONFIG.POPUP_LIFETIME) {
      popupPool.release(popup);
    }
  }
}
```

### Render

```javascript
function drawPopups(ctx, popups) {
  ctx.font = '14px sans-serif';
  ctx.textAlign = 'center';
  for (const popup of popups) {
    if (!popup.active) continue;
    ctx.globalAlpha = popup.alpha;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('+1', popup.x, popup.y);
  }
  ctx.globalAlpha = 1.0;
}
```

## Screen Shake

### Trigger

```javascript
function triggerScreenShake() {
  const frames = CONFIG.SHAKE_FRAMES_MIN +
    Math.floor(Math.random() * (CONFIG.SHAKE_FRAMES_MAX - CONFIG.SHAKE_FRAMES_MIN + 1));
  screenShake.framesRemaining = frames; // 5–10 frames
}
```

### Update (Once Per Frame)

```javascript
function updateScreenShake() {
  if (screenShake.framesRemaining <= 0) {
    screenShake.offsetX = 0;
    screenShake.offsetY = 0;
    return;
  }
  screenShake.framesRemaining--;
  screenShake.offsetX = (Math.random() * 2 - 1) * CONFIG.SHAKE_OFFSET_MAX;
  screenShake.offsetY = (Math.random() * 2 - 1) * CONFIG.SHAKE_OFFSET_MAX;
}
```

### Apply to Canvas

```javascript
// At the START of render, before any draw calls:
ctx.save();
ctx.translate(screenShake.offsetX, screenShake.offsetY);

// ... all draw calls here ...

ctx.restore();
```

- Offset range: ±3 pixels in both axes.
- Duration: 5–10 frames (83–167ms at 60 FPS).
- Only active during dying state (triggered on collision).

## Audio Integration

### Sound Playback Pattern

```javascript
function playSound(audio) {
  if (!audio) return;
  audio.currentTime = 0; // allow rapid re-trigger
  audio.play().catch(() => {}); // silently handle autoplay block
}
```

### Score Chime (Web Audio API)

```javascript
function playScoreChime(audioCtx) {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);

  osc.type = 'sine';
  osc.frequency.setValueAtTime(523, audioCtx.currentTime);      // C5
  osc.frequency.setValueAtTime(659, audioCtx.currentTime + 0.1); // E5
  gain.gain.setValueAtTime(0.4, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.2);

  osc.start(audioCtx.currentTime);
  osc.stop(audioCtx.currentTime + 0.2);
}
```

### Audio-Visual Sync Table

| Event | Sound | Visual Effect |
|-------|-------|---------------|
| Jump input | jump.wav (0.1s whoosh) | Flap squish animation (150ms) |
| Score increment | Web Audio chime (0.2s) | "+1" popup + score HUD update |
| Collision | game_over.wav (0.3s thud) | Screen shake + tumble rotation |
| Restart | — | Invincibility flash (1000ms) |
| New high score | — | Gold "New High Score!" text |

### Audio Context Lifecycle

```javascript
// Create on first user interaction (not on page load)
let audioCtx = null;
function ensureAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}
```

## Canvas Drawing Optimization

### Minimize State Changes

```javascript
// GOOD: set fillStyle once for all pipes
ctx.fillStyle = '#2ECC40';
for (const pipe of pipes) { /* draw all */ }

// BAD: set fillStyle per pipe
for (const pipe of pipes) {
  ctx.fillStyle = '#2ECC40'; // redundant
}
```

### Minimize save/restore

- Only use `ctx.save()`/`ctx.restore()` for transforms (rotation, screen shake) and when you need to reset complex state.
- For alpha changes, just set `ctx.globalAlpha = 1.0` after the batch — no save/restore needed.

### Font Rendering

```javascript
// Set font once at render start, not per text draw
ctx.font = '16px sans-serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
// Draw all text elements...
```

### Avoid Per-Frame Allocations

```javascript
// GOOD: reuse string only when score changes
let cachedScoreText = '';
let lastScore = -1;
function getScoreText(score, highScore) {
  if (score !== lastScore) {
    cachedScoreText = `Score: ${score} | High: ${highScore}`;
    lastScore = score;
  }
  return cachedScoreText;
}
```

## UI Overlay Patterns

### Semi-Transparent Overlay

```javascript
function drawOverlay(ctx, alpha) {
  ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
  ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);
}
```

### Centered Text

```javascript
function drawCenteredText(ctx, text, y, font, color) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(text, CONFIG.CANVAS_WIDTH / 2, y);
}
```

### Pulsing Prompt ("Press to Start")

```javascript
const pulseAlpha = 0.5 + 0.5 * Math.sin(Date.now() / 500 * Math.PI);
ctx.globalAlpha = pulseAlpha;
drawCenteredText(ctx, 'Press to Start', 420, '16px sans-serif', '#FFFFFF');
ctx.globalAlpha = 1.0;
```

- 1-second full pulse cycle (500ms parameter in sin).
- Alpha oscillates between 0 and 1.
- Only applied to prompt text, not to the whole screen.

## Background Parallax (Clouds)

Clouds scroll at different speeds than pipes to simulate depth:

```javascript
// Each cloud has its own speed: currentSpeed × random(0.6, 1.4)
// Slower clouds = further away (parallax)
// Faster clouds = closer (or wind-pushed)
cloud.x -= cloud.speed * dt;
```

- Cloud alpha correlates with perceived depth: lower alpha = further away.
- No background layers in this project — the parallax effect comes entirely from cloud speed variation.
- Future enhancement: could add a second sky-only cloud layer at 30% pipe speed for deeper parallax.
