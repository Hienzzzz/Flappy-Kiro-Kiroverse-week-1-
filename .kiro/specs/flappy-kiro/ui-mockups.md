# UI Mockups & Interface Design

## Screen Layouts

### Main Menu Screen

```
┌──────────────────────────────────────┐
│           (light blue sky)           │
│                                      │
│                                      │
│          ╔══════════════╗            │
│          ║  FLAPPY KIRO ║            │
│          ╚══════════════╝            │
│                                      │
│              👻 (ghosty)             │
│                                      │
│          High Score: 42              │
│                                      │
│        ▶ Press to Start              │
│                                      │
│                                      │
│                                      │
├──────────────────────────────────────┤
│▓▓▓▓▓▓▓▓▓▓▓ ground bar ▓▓▓▓▓▓▓▓▓▓▓▓│
└──────────────────────────────────────┘
         480 x 640 canvas
```

**Elements:**
| Element | Position | Style |
|---------|----------|-------|
| Title "FLAPPY KIRO" | Centered, y = 180px | White text, 36px bold font, slight shadow |
| Ghosty sprite | Centered, y = 280px | 32x32, idle animation, gentle float |
| High Score | Centered, y = 360px | White text, 18px font |
| "Press to Start" | Centered, y = 420px | White text, 16px font, pulsing opacity |
| Background | Full canvas | Solid light blue (#87CEEB) |
| Ground bar | Bottom 50px | Dark blue-grey (#2C3E50) |

---

### In-Game HUD

```
┌──────────────────────────────────────┐
│                                      │
│  ┌─┐        ┌─┐             ┌─┐     │
│  │ │  ░░░   │ │    👻       │ │     │
│  │ │        │ │   ·····     │ │     │
│  │ │        │ │             │ │     │
│  └─┘   ┌─┐ └─┘             └─┘     │
│         │ │                          │
│         │ │                    +1    │
│         │ │                          │
│  ┌─┐    └─┘    ┌─┐           ┌─┐   │
│  │ │            │ │           │ │   │
│  │ │            │ │           │ │   │
├──────────────────────────────────────┤
│▓▓▓▓▓▓ Score: 5 | High: 42 ▓▓▓▓▓▓▓▓│
└──────────────────────────────────────┘
```

**Elements:**
| Element | Position | Style |
|---------|----------|-------|
| Score display | Bottom bar, centered | White text, 16px font, format "Score: X \| High: Y" |
| Ghosty | x = 96px (20%), y = variable | 32x32 sprite, flap animation on input |
| Particle trail | Behind Ghosty | White dots, 3px radius, fading alpha |
| Pipes | Scrolling right-to-left | Green (#2ECC40) rectangles, 50px wide |
| Clouds | In pipe gaps | Semi-transparent white (alpha 0.4-0.7) |
| "+1" popup | Near scored pipe | White text, floats up, fades over 500ms |
| Ground bar | Bottom 50px | Dark blue-grey, full width |

---

### Pause Screen (Overlay)

```
┌──────────────────────────────────────┐
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░░  PAUSED  ░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░  Press Esc to Resume  ░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
├──────────────────────────────────────┤
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
└──────────────────────────────────────┘
```

**Elements:**
| Element | Position | Style |
|---------|----------|-------|
| Semi-transparent overlay | Full canvas | Black, alpha 0.5 |
| "PAUSED" | Centered, y = 280px | White text, 32px bold font |
| Resume instruction | Centered, y = 340px | White text, 14px font |
| Game state beneath | Frozen, visible through overlay | All game elements still rendered |

---

### Game Over Screen (Overlay)

```
┌──────────────────────────────────────┐
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░  GAME OVER  ░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░  Score: 12  ░░░░░░░░░░░░░░│
│░░░░░░░░░  Best: 42   ░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░  🎉 New High Score! 🎉  ░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░  Press to Restart  ░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
├──────────────────────────────────────┤
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
└──────────────────────────────────────┘
```

**Elements:**
| Element | Position | Style |
|---------|----------|-------|
| Semi-transparent overlay | Full canvas | Black, alpha 0.6 |
| "GAME OVER" | Centered, y = 220px | White text, 32px bold font |
| Final score | Centered, y = 290px | White text, 20px font |
| High score | Centered, y = 330px | White text, 20px font |
| "New High Score!" | Centered, y = 390px | Gold/yellow text (#FFD700), 18px font, only shown if new record |
| "Press to Restart" | Centered, y = 450px | White text, 14px font, pulsing opacity |
| Frozen game state | Beneath overlay | Ghosty at collision position (post-tumble) |

---

## Visual Style Guide

| Property | Value |
|----------|-------|
| Background color | #87CEEB (light blue sky) |
| Ground color | #2C3E50 (dark blue-grey) |
| Pipe color | #2ECC40 (green) |
| Cloud color | #FFFFFF at alpha 0.4-0.7 |
| Text color | #FFFFFF (white) |
| Highlight color | #FFD700 (gold, for new high score) |
| Overlay color | #000000 at alpha 0.5-0.6 |
| Font | System sans-serif (no custom fonts needed) |
| Score popup | White "+1", 14px, floats up 30px over 500ms |
