# Ghosty Sprite Specifications

## Sprite Dimensions

| Property | Value |
|----------|-------|
| Width | 32px |
| Height | 32px |
| Format | PNG with transparency |
| Source file | assets/ghosty.png |

## Hitbox

| Property | Value |
|----------|-------|
| Shape | Circle |
| Radius | 12px |
| Center | (sprite_x + 16, sprite_y + 16) |
| Coverage | Smaller than visual bounds for forgiving gameplay feel |

The hitbox circle (12px radius) is intentionally smaller than the sprite's visual bounds (16px half-width). This gives the player a slight forgiveness zone at the edges of the ghost — collisions only register when a pipe/cloud genuinely overlaps the ghost's core body.

## Animation States

### Idle State
- **When**: Pre-start, menu, paused
- **Description**: Ghosty hovers in place with no movement
- **Frames**: 1 (static sprite)
- **Sprite region**: Row 0, frame 0 of spritesheet (or full ghosty.png if single image)

### Flap State
- **When**: Player triggers jump input
- **Description**: Ghosty squishes slightly vertically to convey effort, then returns to idle
- **Frames**: 3 (squish down → squish up → return to idle)
- **Frame duration**: 50ms per frame (150ms total animation)
- **Sprite regions**: Row 0, frames 1-3 (if spritesheet available)
- **Fallback**: If only single sprite available, apply a subtle Y-scale transform (1.0 → 0.85 → 1.1 → 1.0) over 150ms

### Death State
- **When**: Collision detected, entering dying state
- **Description**: Ghosty rotates (tumbles) from 0 to 2π radians over 500ms
- **Frames**: Continuous rotation (not frame-based)
- **Duration**: 500ms (CONFIG.TUMBLE_DURATION)
- **Implementation**: Apply `ctx.rotate(angle)` where angle = (elapsed / 500) × 2π

## Invincibility Flash

- **When**: First 1000ms after restart
- **Effect**: Toggle visibility every 100ms (CONFIG.INVINCIBILITY_FLASH_INTERVAL)
- **Implementation**: Skip drawGhosty call on odd 100ms intervals: `Math.floor(elapsed / 100) % 2 === 0`

## Particle Trail

- **Emit position**: Trailing edge of sprite (x - 16, y) — left center of Ghosty
- **Particle size**: 3px radius white circles
- **Particle alpha**: Starts at 0.8, fades to 0 over 300ms
- **Spawn rate**: 1 particle per frame during running state
