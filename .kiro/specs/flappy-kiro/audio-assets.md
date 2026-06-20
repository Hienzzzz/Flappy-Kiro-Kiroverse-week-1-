# Audio Assets Specification

## Sound Effects

### Flap Sound (jump.wav)
| Property | Value |
|----------|-------|
| File | assets/jump.wav |
| Duration | 0.1 seconds |
| Character | Short whoosh — rising pitch, airy |
| Trigger | Every jump input (spacebar, click, tap) |
| Format | WAV, 44.1kHz, mono |
| Volume | 0.6 (relative to master) |
| Notes | Should feel light and responsive; no delay between input and playback |

### Score Sound (Web Audio API generated)
| Property | Value |
|----------|-------|
| Source | Programmatic — Web Audio API oscillator |
| Duration | 0.2 seconds |
| Character | Pleasant chime — two ascending tones (C5 → E5) |
| Trigger | Each time score increments (Ghosty passes a pipe pair) |
| Waveform | Sine wave |
| Envelope | Quick attack (5ms), short sustain, 150ms decay to zero |
| Volume | 0.4 (relative to master) |
| Notes | Generated at runtime; no external file needed |

### Collision Sound (game_over.wav)
| Property | Value |
|----------|-------|
| File | assets/game_over.wav |
| Duration | 0.3 seconds |
| Character | Soft thud — low-frequency impact with brief decay |
| Trigger | When collision is detected (entering dying state) |
| Format | WAV, 44.1kHz, mono |
| Volume | 0.8 (relative to master) |
| Notes | Plays once at start of dying state; not repeated on game over screen |

## Background Music (Optional)

| Property | Value |
|----------|-------|
| Source | External file or Web Audio API loop |
| Duration | Looping (seamless) |
| Character | Light chiptune/8-bit melody, upbeat tempo |
| Trigger | Starts on entering running state (if music enabled) |
| Volume | 0.2 (relative to master — lower than SFX) |
| Toggle | Player can enable/disable via UI or keyboard shortcut (M key) |
| Default | Off (CONFIG.MUSIC_ENABLED_DEFAULT = false) |

## Audio Manager Behavior

### Autoplay Policy Handling
- On first user interaction, create/resume AudioContext
- If `play()` promise rejects, catch silently and continue without sound
- Never block gameplay waiting for audio to load

### Preloading
- jump.wav and game_over.wav are preloaded via `new Audio(src)` on page load
- Web Audio oscillator nodes are created on-demand (no preloading needed)

### Concurrent Playback
- Flap sound: Reset `currentTime = 0` before each play to allow rapid re-triggering
- Score chime: Create new oscillator node per chime (auto-disconnects after decay)
- Collision sound: Single play, no overlap concern (game stops after collision)
